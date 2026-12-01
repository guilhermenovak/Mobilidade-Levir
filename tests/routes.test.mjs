import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { decodePolyline, quoteExpired, routesRequest } from '../packages/client/routes.mjs';
import { createTransport, camelize } from '../packages/client/transport.mjs';

test('polyline decodifica percurso e rejeita conteúdo inválido ou excessivo', () => {
  assert.deepEqual(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@'), [
    {lat:38.5,lng:-120.2}, {lat:40.7,lng:-120.95}, {lat:43.252,lng:-126.453},
  ]);
  for (const value of [null, '', '_', '!', 'x'.repeat(30001), '_p~iF']) assert.deepEqual(decodePolyline(value), []);
});
test('cotação expira no limite e requisição Google usa carro sem trânsito', () => {
  assert.equal(quoteExpired({quoteId:'q',expiresAt:'2026-11-17T12:00:00Z'}, Date.parse('2026-11-17T12:00:00Z')), true);
  assert.equal(quoteExpired({quoteId:'q',expiresAt:'inválida'}), true);
  assert.equal(quoteExpired({quoteId:'q',expiresAt:'2026-11-17T12:00:01Z'}, Date.parse('2026-11-17T12:00:00Z')), false);
  assert.equal(routesRequest({lat:0,lng:0},{lat:1,lng:1}).routingPreference,'TRAFFIC_UNAWARE');
  assert.throws(() => routesRequest({lat:999,lng:0},{lat:1,lng:1}), /inválidas/);
});
test('adaptador envia identificador da cotação e ignora preço e distância do cliente', async () => {
  const calls=[];
  const api=createTransport({rpc:async (name,args)=>{calls.push({name,args});return {data:{},error:null};}});
  await api('/rides','POST',{origin:{lat:1},destination:{lat:2},quoteId:'trusted',fareCents:1,distanceKm:0.1});
  assert.deepEqual(calls[0],{name:'request_ride',args:{p_origin:{lat:1},p_destination:{lat:2},p_quote_id:'trusted'}});
  await api('/rides/id/route');
  assert.deepEqual(calls[1],{name:'ride_route',args:{p_ride_id:'id'}});
});

test('rotas no PostgreSQL: HTTP, cotação vinculada, autorização e preço preservado', async t => {
  const db=new PGlite(); t.after(()=>db.close());
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema extensions;
    create table auth.users(id uuid primary key,email text,phone text,raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,public to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;
    create type extensions.http_header as (field varchar,value varchar);
    create type extensions.http_request as (method varchar,uri varchar,headers extensions.http_header[],content_type varchar,content varchar);
    create type extensions.http_response as (status integer,content_type varchar,headers extensions.http_header[],content varchar);
    create table extensions.calls(request extensions.http_request);
    create function extensions.http(request extensions.http_request) returns extensions.http_response language plpgsql as $$
    begin
      insert into extensions.calls values(request);
      return (coalesce(nullif(current_setting('test.http_status',true),''),'200')::integer,'application/json',null,
        current_setting('test.http_body',true))::extensions.http_response;
    end;$$;`);
  const root=new URL('../supabase/migrations/',import.meta.url);
  await db.exec(readFileSync(new URL('202611170001_core.sql',root),'utf8'));
  // Somente a extensão nativa HTTP é substituída. Executamos a migração e o adaptador SQL reais.
  await db.exec(readFileSync(new URL('202611170002_routes.sql',root),'utf8').replace('create extension if not exists http with schema extensions;',''));
  const protectedTables=(await db.query("select relname,relrowsecurity from pg_class where relnamespace='private'::regnamespace and relname in ('routing_config','route_quotes')")).rows;
  assert.equal(protectedTables.length,2);
  assert.ok(protectedTables.every(table=>table.relrowsecurity));
  const ids={passenger:'10000000-0000-4000-8000-000000000001',other:'10000000-0000-4000-8000-000000000002',driver:'10000000-0000-4000-8000-000000000003'};
  for (const [role,id] of Object.entries(ids)) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',[id,role+'@test.local',{name:role,role:role==='driver'?'driver':'passenger'}]);
  const origin={lat:-23.5505,lng:-46.6333,label:'Sé'},destination={lat:-23.5614,lng:-46.6559,label:'MASP'};
  const polyline='_p~iF~ps|U_ulLnnqC_mqNvxq`@';
  const fixture={routes:[{distanceMeters:3453,duration:'463.1s',polyline:{encodedPolyline:polyline}}]};
  async function actor(role) {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[role]||'']);
    await db.exec('set role '+(role==='anon'?'anon':'authenticated'));
  }
  async function http(body=fixture,status=200) {
    await db.query("select set_config('test.http_body',$1,false),set_config('test.http_status',$2,false)",[JSON.stringify(body),String(status)]);
  }
  async function rpc(name,args=[]) {return camelize((await db.query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) value`,args)).rows[0].value);}
  await http();
  await actor('anon'); await assert.rejects(rpc('quote_ride',[origin,destination]),/permission denied/);
  await actor('driver'); await assert.rejects(rpc('quote_ride',[origin,destination]),/Somente passageiros/);
  await actor('passenger');
  await assert.rejects(rpc('quote_ride',[origin,destination]),/aguardando ativação/);
  await db.exec('reset role'); await db.exec("insert into private.routing_config values(true,'fake-google-test-key')");
  await actor('passenger');
  await assert.rejects(db.query('select * from private.routing_config'),/permission denied/);
  await assert.rejects(db.query('select * from private.route_quotes'),/permission denied/);
  await assert.rejects(db.query('select private.google_route($1,$2)',[origin,destination]),/permission denied/);
  await assert.rejects(rpc('quote_ride',[origin,origin]),/diferente/);
  const q=await rpc('quote_ride',[origin,destination]);
  assert.equal(q.fareCents,1363); assert.equal(q.distanceKm,3.45); assert.equal(q.durationMin,8);
  assert.equal(q.routeProvider,'google'); assert.equal(q.encodedPolyline,polyline);
  assert.equal((await rpc('quote_ride',[origin,destination])).quoteId,q.quoteId);
  await db.exec('reset role');
  const calls=(await db.query('select to_jsonb(request) value from extensions.calls')).rows.map(row=>row.value);
  assert.equal(calls.length,1); assert.equal(calls[0].uri,'https://routes.googleapis.com/directions/v2:computeRoutes');
  assert.deepEqual(JSON.parse(calls[0].content),routesRequest(origin,destination));
  assert.equal(calls[0].headers.find(h=>h.field==='X-Goog-Api-Key').value,'fake-google-test-key');
  await actor('other'); await assert.rejects(rpc('request_ride',[origin,destination,q.quoteId]),/indisponível/);
  await actor('passenger');
  await assert.rejects(rpc('request_ride',[origin,destination]),/Atualize/);
  await assert.rejects(rpc('request_ride',[origin,{...destination,label:'Alterado'},q.quoteId]),/endereços mudaram/);
  await http({routes:[{...fixture.routes[0],distanceMeters:9999}]});
  const ride=await rpc('request_ride',[origin,destination,q.quoteId]);
  assert.equal(ride.fareCents,1363); assert.equal(ride.quoteId,q.quoteId);
  assert.equal((await rpc('ride_route',[ride.id])).encodedPolyline,polyline);
  await actor('other'); await assert.rejects(rpc('ride_route',[ride.id]),/Acesso negado/);
  await actor('passenger');
  await rpc('transition_ride',[ride.id,'CANCELLED']);
  assert.equal((await rpc('ride_route',[ride.id])).encodedPolyline,null);
  await assert.rejects(rpc('request_ride',[origin,destination,q.quoteId]),/indisponível/);
  const fresh={...origin,label:'Outra origem'};
  const next=await rpc('quote_ride',[fresh,destination]);
  await db.exec('reset role'); await db.query("update private.route_quotes set expires_at=now()-interval '1 second' where id=$1",[next.quoteId]);
  await actor('passenger'); await assert.rejects(rpc('request_ride',[fresh,destination,next.quoteId]),/expirada/);
  for (const [body,status,message] of [[{},200,/Não há rota/],[{},429,/Cota/],[{},403,/não autorizou/],[{},500,/Não foi possível/],[{routes:[{distanceMeters:1,duration:'1s',polyline:{encodedPolyline:polyline}}]},200,/fora dos limites/],[{routes:[{distanceMeters:3453,duration:'abc',polyline:{encodedPolyline:polyline}}]},200,/rota inválida/]]) {
    await http(body,status); await assert.rejects(rpc('quote_ride',[{...origin,label:'Sem cache'},destination]),message);
  }
  await http({routes:[{...fixture.routes[0],distanceMeters:1000,duration:'30s'}]});
  const minimum=await rpc('quote_ride',[{...origin,label:'Mínimo'},destination]);
  assert.equal(minimum.fareCents,1200); assert.equal(minimum.durationMin,1);
  await db.exec('reset role');
  await db.query(`insert into private.route_quotes(passenger_id,origin,destination,distance_meters,duration_seconds,fare_cents,encoded_polyline)
    select $1,$2,$3,1000,60,1200,$4 from generate_series(1,30)`,[ids.passenger,origin,destination,polyline]);
  await actor('passenger');
  await assert.rejects(rpc('quote_ride',[{...origin,label:'Limite'},destination]),/por hora/);
});
