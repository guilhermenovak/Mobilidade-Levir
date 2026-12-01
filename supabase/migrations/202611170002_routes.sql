begin;
create extension if not exists http with schema extensions;

-- Configuração somente pelo SQL Editor/servidor; nunca pela API pública.
create table private.routing_config (
  singleton boolean primary key default true check(singleton),
  api_key text not null check(length(api_key)>10)
);
create table private.route_quotes (
  id uuid primary key default gen_random_uuid(),
  passenger_id uuid not null references public.users(id) on delete cascade,
  origin jsonb not null, destination jsonb not null,
  distance_meters integer not null check(distance_meters between 100 and 1000000),
  duration_seconds integer not null check(duration_seconds between 1 and 172800),
  fare_cents integer not null check(fare_cents >= 1200),
  encoded_polyline text not null check(length(encoded_polyline) between 2 and 30000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '5 minutes',
  consumed_at timestamptz
);
create index route_quotes_owner_time on private.route_quotes(passenger_id,created_at);
create index route_quotes_created on private.route_quotes(created_at);
-- Sem políticas para clientes: somente funções do servidor acessam estas tabelas.
alter table private.routing_config enable row level security;
alter table private.route_quotes enable row level security;
revoke all on private.routing_config,private.route_quotes from public,anon,authenticated;
alter table public.rides add column quote_id uuid;
alter table public.rides add column route_provider text;
alter table public.rides alter column distance_km type numeric(10,2);

create function private.google_route(p_origin jsonb,p_destination jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare api_key text; response extensions.http_response; payload jsonb;
begin
  select c.api_key into api_key from private.routing_config c where singleton;
  if api_key is null then raise exception 'Rotas aguardando ativação no Supabase.' using errcode='22023'; end if;
  perform set_config('http.curlopt_timeout_ms','7000',true);
  perform set_config('http.curlopt_connecttimeout_ms','2500',true);
  begin
    select * into response from extensions.http((
      'POST','https://routes.googleapis.com/directions/v2:computeRoutes',
      array[('X-Goog-Api-Key',api_key)::extensions.http_header,
        ('X-Goog-FieldMask','routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline')::extensions.http_header],
      'application/json',jsonb_build_object(
        'origin',jsonb_build_object('location',jsonb_build_object('latLng',jsonb_build_object('latitude',p_origin->'lat','longitude',p_origin->'lng'))),
        'destination',jsonb_build_object('location',jsonb_build_object('latLng',jsonb_build_object('latitude',p_destination->'lat','longitude',p_destination->'lng'))),
        'travelMode','DRIVE','routingPreference','TRAFFIC_UNAWARE','computeAlternativeRoutes',false,
        'polylineQuality','OVERVIEW','polylineEncoding','ENCODED_POLYLINE','languageCode','pt-BR','units','METRIC')::text
    )::extensions.http_request);
  exception when others then
    raise exception 'O serviço de rotas demorou ou está indisponível. Tente novamente.' using errcode='22023';
  end;
  if response.status=429 then raise exception 'Cota de rotas de teste atingida. Tente novamente após a renovação da cota.' using errcode='22023'; end if;
  if response.status in (401,403) then raise exception 'Google não autorizou as rotas. Confira a chave e o acesso ao Compute Routes.' using errcode='22023'; end if;
  if response.status<>200 then raise exception 'Não foi possível calcular a rota. Tente novamente.' using errcode='22023'; end if;
  begin payload:=response.content::jsonb;
  exception when others then raise exception 'Resposta inválida do serviço de rotas.' using errcode='22023'; end;
  return payload->'routes'->0;
end;
$$;

create or replace function public.quote_ride(p_origin jsonb,p_destination jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor public.users; route jsonb; q private.route_quotes; meters integer; seconds integer;
begin
  select * into actor from public.users where id=(select auth.uid()) for update;
  if actor.id is null or actor.role<>'passenger' then raise exception 'Somente passageiros podem cotar corridas.' using errcode='42501'; end if;
  perform private.validate_point(p_origin); perform private.validate_point(p_destination);
  if private.distance_km((p_origin->>'lat')::double precision,(p_origin->>'lng')::double precision,(p_destination->>'lat')::double precision,(p_destination->>'lng')::double precision)<0.1 then
    raise exception 'Selecione um destino diferente da origem.' using errcode='22023'; end if;
  -- Serialização por passageiro impede consultas duplicadas concorrentes.
  delete from private.route_quotes where created_at<now()-interval '1 day';
  select * into q from private.route_quotes where passenger_id=actor.id and origin=p_origin and destination=p_destination and consumed_at is null and expires_at>now() order by created_at desc limit 1;
  if q.id is null then
    if (select count(*) from private.route_quotes where passenger_id=actor.id and created_at>now()-interval '1 hour')>=30 then
      raise exception 'Limite de cotações por hora atingido. Aguarde para tentar novamente.' using errcode='22023'; end if;
    route:=private.google_route(p_origin,p_destination);
    if route is null then raise exception 'Não há rota de carro entre os locais selecionados.' using errcode='22023'; end if;
    if coalesce(route->>'distanceMeters','') !~ '^[0-9]{1,7}$' or coalesce(route->>'duration','') !~ '^[0-9]{1,6}(\.[0-9]{1,9})?s$'
      or length(coalesce(route->'polyline'->>'encodedPolyline','')) not between 2 and 30000 then
      raise exception 'O serviço retornou uma rota inválida.' using errcode='22023'; end if;
    meters:=(route->>'distanceMeters')::integer;
    seconds:=ceil(replace(route->>'duration','s','')::numeric)::integer;
    if meters not between 100 and 1000000 or seconds not between 1 and 172800 then
      raise exception 'O trajeto está fora dos limites de atendimento.' using errcode='22023'; end if;
    insert into private.route_quotes(passenger_id,origin,destination,distance_meters,duration_seconds,fare_cents,encoded_polyline)
    values(actor.id,p_origin,p_destination,meters,seconds,greatest(1200,round(500+meters::numeric*250/1000)::integer),route->'polyline'->>'encodedPolyline') returning * into q;
  end if;
  return jsonb_build_object('quote_id',q.id,'expires_at',q.expires_at,'distance_km',round(q.distance_meters::numeric/1000,2),
    'duration_min',ceil(q.duration_seconds::numeric/60)::integer,'fare_cents',q.fare_cents,'encoded_polyline',q.encoded_polyline,
    'route_provider','google','traffic_aware',false,'simulated',true);
end;
$$;

-- Clientes antigos não podem contornar a cotação viária.
create or replace function public.request_ride(p_origin jsonb,p_destination jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform private.require_actor();
  raise exception 'Atualize o aplicativo e calcule uma cotação antes de solicitar.' using errcode='22023';
end;
$$;
create function public.request_ride(p_origin jsonb,p_destination jsonb,p_quote_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.users; q private.route_quotes; ride public.rides;
begin
  select * into actor from public.users where id=(select auth.uid()) for update;
  if actor.id is null or actor.role<>'passenger' then raise exception 'Somente passageiros podem solicitar corridas.' using errcode='42501'; end if;
  if exists(select 1 from public.rides where passenger_id=actor.id and status not in ('COMPLETED','CANCELLED')) then raise exception 'Você já tem uma corrida ativa.' using errcode='23505'; end if;
  select * into q from private.route_quotes where id=p_quote_id and passenger_id=actor.id for update;
  if q.id is null or q.consumed_at is not null or q.expires_at<=now() then raise exception 'Cotação expirada ou indisponível. Recalcule o trajeto.' using errcode='22023'; end if;
  if q.origin is distinct from p_origin or q.destination is distinct from p_destination then raise exception 'Os endereços mudaram. Recalcule o trajeto.' using errcode='22023'; end if;
  insert into public.rides(passenger_id,origin,destination,distance_km,duration_min,fare_cents,quote_id,route_provider,history)
  values(actor.id,q.origin,q.destination,round(q.distance_meters::numeric/1000,2),ceil(q.duration_seconds::numeric/60)::integer,q.fare_cents,q.id,'google',jsonb_build_array(jsonb_build_object('status','SEARCHING','at',now()))) returning * into ride;
  update private.route_quotes set consumed_at=now() where id=q.id;
  return to_jsonb(ride);
end;
$$;

-- A geometria só é exposta a participantes/administrador e apenas em corridas ativas.
create function public.ride_route(p_ride_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor public.users; ride public.rides; encoded text;
begin
  actor:=private.require_actor();
  select * into ride from public.rides where id=p_ride_id;
  if ride.id is null or (actor.role<>'admin' and ride.passenger_id is distinct from actor.id and ride.driver_id is distinct from actor.id) then raise exception 'Acesso negado à rota.' using errcode='42501'; end if;
  if ride.status in ('COMPLETED','CANCELLED') then return jsonb_build_object('encoded_polyline',null); end if;
  select encoded_polyline into encoded from private.route_quotes where id=ride.quote_id and created_at>now()-interval '1 day';
  return jsonb_build_object('encoded_polyline',encoded);
end;
$$;
revoke all on function private.google_route(jsonb,jsonb) from public,anon,authenticated;
revoke all on function public.request_ride(jsonb,jsonb,uuid),public.ride_route(uuid) from public,anon;
grant execute on function public.request_ride(jsonb,jsonb,uuid),public.ride_route(uuid) to authenticated;
commit;
