import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {createDocumentClient,inspectDocument,documentLimit} from '../packages/client/documents.mjs';
import {camelize} from '../packages/client/transport.mjs';

test('arquivos documentais validam tamanho e assinatura, sem confiar na extensão',()=>{
  assert.equal(inspectDocument(new TextEncoder().encode('%PDF-1.7 test').buffer),'application/pdf');
  assert.equal(inspectDocument(new Uint8Array([255,216,255,0]).buffer),'image/jpeg');
  assert.equal(inspectDocument(new Uint8Array([137,80,78,71,13,10,26,10]).buffer),'image/png');
  for(const data of [new ArrayBuffer(0),new ArrayBuffer(documentLimit+1),new TextEncoder().encode('<html>fake.pdf').buffer]) assert.throws(()=>inspectDocument(data));
});
test('upload reserva caminho do servidor, envia ArrayBuffer sem sobrescrita e confirma depois',async()=>{
  const calls=[];const doc={id:'doc',object_path:'driver/random.pdf'};
  const client=createDocumentClient({rpc:async(name,args)=>{calls.push([name,args]);return {data:doc};},storage:{from:bucket=>({upload:async(path,body,options)=>{calls.push(['upload',bucket,path,body,options]);return {};},createSignedUrl:async(path,seconds)=>{assert.equal(seconds,120);return {data:{signedUrl:'https://example.test/private'}};}})}});
  const bytes=new TextEncoder().encode('%PDF-file').buffer;
  await client.upload('CNH',bytes);
  assert.deepEqual(calls.map(call=>call[0]),['reserve_driver_document','upload','submit_driver_document']);
  assert.equal(calls[1][2],'driver/random.pdf');assert.equal(calls[1][3],bytes);assert.equal(calls[1][4].upsert,false);
  assert.equal(await client.url('driver/random.pdf'),'https://example.test/private');
});
test('falha de upload limpa estágio; falha de confirmação preserva arquivo para recuperação',async()=>{
  for(const uploadFailed of [true,false]) {
    const calls=[];
    const client=createDocumentClient({rpc:async name=>{calls.push(name);return name==='submit_driver_document'?{error:{message:'network'}}:{data:{id:'id',object_path:'d/f.pdf'}};},storage:{from:()=>({upload:async()=>({error:uploadFailed?{}:null}),remove:async()=>{calls.push('remove');return {};}})}});
    await assert.rejects(client.upload('CNH',new TextEncoder().encode('%PDF-file').buffer));
    assert.equal(calls.includes('remove'),uploadFailed);assert.equal(calls.includes('cancel_driver_document'),uploadFailed);
  }
});
test('troca de conta durante a seleção impede enviar o arquivo ao cadastro errado',async()=>{
  let reserved=false;
  const client=createDocumentClient({auth:{getSession:async()=>({data:{session:{user:{id:'other'}}}})},rpc:async()=>{reserved=true;return {};},storage:{from:()=>({})}});
  await assert.rejects(client.upload('CNH',new TextEncoder().encode('%PDF-file').buffer,'driver'),/sessão mudou/);
  assert.equal(reserved,false);
});

test('PostgreSQL: documentos privados, versão imutável, análise e aprovação condicionada',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;
    create table auth.users(id uuid primary key,email text,phone text,raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,unique(bucket_id,name));
    alter table storage.objects enable row level security;
    grant usage on schema auth,public,storage to authenticated,anon;
    grant execute on function auth.uid() to authenticated,anon;
    grant select,insert,update,delete on storage.objects to authenticated,anon;`);
  await db.exec(readFileSync(new URL('../supabase/migrations/202611170001_core.sql',import.meta.url),'utf8'));
  const ids={driver:'10000000-0000-4000-8000-000000000001',other:'10000000-0000-4000-8000-000000000002',admin:'10000000-0000-4000-8000-000000000003',passenger:'10000000-0000-4000-8000-000000000004'};
  for(const [role,id] of Object.entries(ids))await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',[id,role+'@test.local',{name:role,role:['driver','other'].includes(role)?'driver':'passenger'}]);
  await db.query("update public.users set role='admin' where id=$1",[ids.admin]);
  await db.query('update public.users set approved=true,online=true,lat=-23.55,lng=-46.63 where id=$1',[ids.driver]);
  await db.exec(readFileSync(new URL('../supabase/migrations/202611170005_documents.sql',import.meta.url),'utf8'));
  assert.equal((await db.query('select approved from public.users where id=$1',[ids.driver])).rows[0].approved,true);
  assert.equal((await db.query('select public from storage.buckets')).rows[0].public,false);
  // Existing permissive policies must not open this bucket.
  await db.exec('create policy unrelated_broad on storage.objects for all to authenticated,anon using(true) with check(true);');
  async function actor(role) {await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[role]||'']);await db.exec(`set role ${role==='anon'?'anon':'authenticated'}`);}
  async function rpc(name,args=[]) {return camelize((await db.query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) value`,args)).rows[0].value);}
  async function put(doc,size=doc.byteSize,mime=doc.mimeType) {await db.query('insert into storage.objects(bucket_id,name,metadata) values($1,$2,$3)',['driver-documents',doc.objectPath,{size,mimetype:mime}]);}
  await actor('anon');await assert.rejects(rpc('list_driver_documents'),/permission denied/);
  await actor('passenger');await assert.rejects(rpc('reserve_driver_document',['CNH','application/pdf',10]),/motorista/);
  await actor('admin');await assert.rejects(rpc('approve_driver',[ids.other,true]),/CNH e o CRLV/);
  await actor('driver');
  await assert.rejects(rpc('reserve_driver_document',['CNH','text/html',10]),/PDF/);
  await assert.rejects(rpc('reserve_driver_document',['CRLV','application/pdf',documentLimit+1]),/PDF/);
  const cnh=await rpc('reserve_driver_document',['CNH','application/pdf',10]);
  await assert.rejects(rpc('submit_driver_document',[cnh.id]),/ausente/);
  await assert.rejects(rpc('reserve_driver_document',['CNH','application/pdf',10]),/incompleto/);
  await assert.rejects(put({...cnh,objectPath:ids.other+'/arbitrary.pdf'}),/row-level security/);
  await put(cnh);await rpc('submit_driver_document',[cnh.id]);
  assert.equal((await db.query('select approved,online from public.users where id=$1',[ids.driver])).rows[0].approved,false);
  assert.equal((await db.query('update storage.objects set metadata=$1 where name=$2 returning id',[{size:1},cnh.objectPath])).rows.length,0);
  assert.equal((await db.query('delete from storage.objects where name=$1 returning id',[cnh.objectPath])).rows.length,0);
  await assert.rejects(rpc('review_driver_document',[cnh.id,'APPROVED','']),/administrador/);
  await assert.rejects(db.query("update public.driver_documents set status='APPROVED' where id=$1",[cnh.id]),/permission denied/);
  await actor('other');assert.equal((await rpc('list_driver_documents')).length,0);
  await assert.rejects(rpc('list_driver_documents',[ids.driver]),/autorizado/);
  assert.equal((await db.query("select * from storage.objects where bucket_id='driver-documents'")).rows.length,0);
  await actor('anon');assert.equal((await db.query("select * from storage.objects where bucket_id='driver-documents'")).rows.length,0);
  await actor('admin');assert.equal((await rpc('list_driver_documents',[ids.driver])).length,1);
  await assert.rejects(rpc('review_driver_document',[cnh.id,'REJECTED','']),/motivo/);
  await rpc('review_driver_document',[cnh.id,'REJECTED','Imagem ilegível']);
  await actor('driver');const replacement=await rpc('reserve_driver_document',['CNH','image/jpeg',4]);await put(replacement);await rpc('submit_driver_document',[replacement.id]);
  const crlv=await rpc('reserve_driver_document',['CRLV','application/pdf',10]);await put(crlv,9);await assert.rejects(rpc('submit_driver_document',[crlv.id]),/incompatível/);
  await db.query('delete from storage.objects where name=$1',[crlv.objectPath]);await put(crlv);await rpc('submit_driver_document',[crlv.id]);
  await actor('admin');
  await assert.rejects(rpc('review_driver_document',[cnh.id,'APPROVED','']),/alterado/);
  await rpc('review_driver_document',[replacement.id,'APPROVED','']);
  await assert.rejects(rpc('approve_driver',[ids.driver,true]),/CNH e o CRLV/);
  await rpc('review_driver_document',[crlv.id,'APPROVED','']);await rpc('approve_driver',[ids.driver,true]);
  const history=await rpc('list_driver_documents',[ids.driver]);assert.equal(history.filter(d=>d.isCurrent).length,2);assert.equal(history.find(d=>d.id===cnh.id).reason,'Imagem ilegível');
  assert.equal(history.find(d=>d.id===crlv.id).reviewedBy,ids.admin);
  await actor('driver');const abandoned=await rpc('reserve_driver_document',['CNH','application/pdf',10]);await put(abandoned);
  await assert.rejects(rpc('cancel_driver_document',[abandoned.id]),/Remova/);
  await db.query('delete from storage.objects where name=$1',[abandoned.objectPath]);await rpc('cancel_driver_document',[abandoned.id]);
  assert.equal((await rpc('list_driver_documents')).some(d=>d.id===abandoned.id),false);
  const staged=await rpc('reserve_driver_document',['CNH','application/pdf',10]);await put(staged);
  await db.exec('reset role');
  await db.query("insert into public.rides(passenger_id,driver_id,origin,destination,distance_km,duration_min,fare_cents,status) values($1,$2,'{}','{}',1,3,1200,'ACCEPTED')",[ids.passenger,ids.driver]);
  await actor('driver');
  await assert.rejects(rpc('submit_driver_document',[staged.id]),/Finalize sua corrida/);
  await assert.rejects(rpc('reserve_driver_document',['CRLV','application/pdf',10]),/Finalize sua corrida/);
  assert.equal((await rpc('list_driver_documents')).filter(d=>d.isCurrent&&d.status==='APPROVED').length,2);
});
