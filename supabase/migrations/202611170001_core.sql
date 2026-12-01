begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  email text,
  phone text not null default '' check (phone = '' or phone ~ '^[0-9]{10,15}$'),
  role text not null default 'passenger' check (role in ('passenger','driver','admin')),
  approved boolean not null default false,
  online boolean not null default false,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  location_updated_at timestamptz,
  created_at timestamptz not null default now(),
  check ((lat is null) = (lng is null)),
  check (not online or (role = 'driver' and approved and lat is not null and lng is not null))
);
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  plate text not null unique check (plate ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  model text not null check (length(trim(model)) between 1 and 80),
  year integer not null check (year between 1990 and 2100),
  platform_owned boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.rentals (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.users(id),
  vehicle_id uuid not null references public.vehicles(id),
  daily_cents integer not null check (daily_cents between 1 and 100000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index one_active_rental_per_driver on public.rentals(driver_id) where active;
create unique index one_active_rental_per_vehicle on public.rentals(vehicle_id) where active;
create table public.rides (
  id uuid primary key default gen_random_uuid(),
  passenger_id uuid not null references public.users(id),
  driver_id uuid references public.users(id),
  origin jsonb not null,
  destination jsonb not null,
  distance_km numeric(10,1) not null check (distance_km > 0),
  duration_min integer not null check (duration_min > 0),
  fare_cents integer not null check (fare_cents >= 0),
  status text not null default 'SEARCHING' check (status in ('SEARCHING','ACCEPTED','ARRIVED','IN_PROGRESS','COMPLETED','CANCELLED')),
  payment_status text not null default 'NOT_CHARGED' check (payment_status in ('NOT_CHARGED','SIMULATED')),
  simulated boolean not null default true,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check (driver_id is null or driver_id <> passenger_id),
  check (status in ('SEARCHING','CANCELLED') or driver_id is not null)
);
create unique index one_active_ride_per_passenger on public.rides(passenger_id) where status not in ('COMPLETED','CANCELLED');
create unique index one_active_ride_per_driver on public.rides(driver_id) where driver_id is not null and status not in ('COMPLETED','CANCELLED');
create index rides_status_created on public.rides(status,created_at desc);
create table public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null unique references public.rides(id),
  driver_id uuid not null references public.users(id),
  gross_cents integer not null check (gross_cents >= 0),
  commission_cents integer not null check (commission_cents >= 0),
  rental_cents integer not null check (rental_cents >= 0),
  net_cents integer not null check (net_cents >= 0),
  day date not null,
  simulated boolean not null default true,
  created_at timestamptz not null default now(),
  check (gross_cents = commission_cents + rental_cents + net_cents)
);
create index wallet_driver_day on public.wallet_transactions(driver_id,day);

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_role text;
begin
  v_role := case when new.raw_user_meta_data->>'role' = 'driver' then 'driver' else 'passenger' end;
  insert into public.users(id,name,email,role,approved)
  values(new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''),'Novo usuário'),80),new.email,v_role,v_role='passenger');
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();
create function private.sync_auth_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.users set email=new.email where id=new.id;
  return new;
end;
$$;
create trigger on_auth_email_changed after update of email on auth.users for each row execute function private.sync_auth_email();

-- Projetos que já possuem contas também recebem perfis sem privilégios administrativos.
insert into public.users(id,name,email,role,approved)
select id,left(coalesce(nullif(trim(raw_user_meta_data->>'name'),''),'Novo usuário'),80),email,
  case when raw_user_meta_data->>'role'='driver' then 'driver' else 'passenger' end,
  coalesce(raw_user_meta_data->>'role','')<>'driver'
from auth.users on conflict(id) do nothing;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.users where id=(select auth.uid()) and role='admin');
$$;
create function private.require_actor() returns public.users
language plpgsql stable security definer set search_path = '' as $$
declare actor public.users;
begin
  select * into actor from public.users where id=(select auth.uid());
  if actor.id is null then raise exception 'Entre novamente para continuar.' using errcode='42501'; end if;
  return actor;
end;
$$;
create function private.distance_km(a_lat double precision,a_lng double precision,b_lat double precision,b_lng double precision) returns double precision
language sql immutable set search_path = '' as $$
 select 6371*2*asin(sqrt(least(1.0,power(sin(radians(b_lat-a_lat)/2),2)+cos(radians(a_lat))*cos(radians(b_lat))*power(sin(radians(b_lng-a_lng)/2),2))));
$$;
create function private.validate_point(point jsonb, needs_label boolean default true) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(point) is distinct from 'object'
    or jsonb_typeof(point->'lat') is distinct from 'number'
    or jsonb_typeof(point->'lng') is distinct from 'number' then
    raise exception 'Coordenadas inválidas.' using errcode='22023';
  end if;
  if not ((point->>'lat')::double precision between -90 and 90 and (point->>'lng')::double precision between -180 and 180) then
    raise exception 'Coordenadas inválidas.' using errcode='22023';
  end if;
  if needs_label and (jsonb_typeof(point->'label') is distinct from 'string' or length(trim(coalesce(point->>'label',''))) not between 1 and 160) then
    raise exception 'Endereço inválido.' using errcode='22023';
  end if;
end;
$$;
create function private.can_receive(actor public.users, ride public.rides) returns boolean
language sql stable security definer set search_path = '' as $$
 select actor.role='driver' and actor.approved and actor.online and actor.lat is not null
 and ride.status='SEARCHING'
 and not exists(select 1 from public.rides where driver_id=actor.id and status not in ('COMPLETED','CANCELLED'))
 and private.distance_km(actor.lat,actor.lng,(ride.origin->>'lat')::double precision,(ride.origin->>'lng')::double precision)<=15;
$$;

alter table public.users enable row level security;
alter table public.vehicles enable row level security;
alter table public.rentals enable row level security;
alter table public.rides enable row level security;
alter table public.wallet_transactions enable row level security;
create policy users_read on public.users for select to authenticated using (id=(select auth.uid()) or (select private.is_admin()));
create policy vehicles_read on public.vehicles for select to authenticated using ((select private.is_admin()) or exists(select 1 from public.rentals where vehicle_id=vehicles.id and driver_id=(select auth.uid()) and active));
create policy rentals_read on public.rentals for select to authenticated using (driver_id=(select auth.uid()) or (select private.is_admin()));
create policy rides_read on public.rides for select to authenticated using (passenger_id=(select auth.uid()) or driver_id=(select auth.uid()) or (select private.is_admin()));
create policy wallet_read on public.wallet_transactions for select to authenticated using (driver_id=(select auth.uid()) or (select private.is_admin()));
-- Nenhuma escrita direta, inclusive para administradores: mutações apenas por RPC validada.
revoke all on public.users, public.vehicles, public.rentals, public.rides, public.wallet_transactions from anon, authenticated;
grant select on public.users, public.vehicles, public.rentals, public.rides, public.wallet_transactions to authenticated;

create function public.get_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor public.users; result jsonb;
begin
  actor := private.require_actor();
  with visible_rides as (
    select r.* from public.rides r where actor.role='admin' or r.passenger_id=actor.id or r.driver_id=actor.id or private.can_receive(actor,r)
  ), visible_users as (
    select case when actor.role='admin' or u.id=actor.id then to_jsonb(u)
      else jsonb_build_object('id',u.id,'name',u.name,'role',u.role,'phone',u.phone,
        'lat',case when exists(select 1 from visible_rides vr where vr.status not in ('COMPLETED','CANCELLED') and vr.driver_id=u.id) then u.lat end,
        'lng',case when exists(select 1 from visible_rides vr where vr.status not in ('COMPLETED','CANCELLED') and vr.driver_id=u.id) then u.lng end) end as value
    from public.users u where actor.role='admin' or u.id=actor.id
      or exists(select 1 from visible_rides r where r.driver_id is not null and (r.driver_id=u.id or r.passenger_id=u.id))
  )
  select jsonb_build_object(
    'user',to_jsonb(actor), 'users',coalesce((select jsonb_agg(value) from visible_users),'[]'::jsonb),
    'rides',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from visible_rides r),'[]'::jsonb),
    'vehicles',coalesce((select jsonb_agg(to_jsonb(v)) from public.vehicles v where actor.role='admin' or exists(select 1 from public.rentals l where l.active and l.vehicle_id=v.id and (l.driver_id=actor.id or exists(select 1 from visible_rides r where r.driver_id=l.driver_id)))),'[]'::jsonb),
    'rentals',coalesce((select jsonb_agg(to_jsonb(l)) from public.rentals l where actor.role='admin' or l.driver_id=actor.id),'[]'::jsonb),
    'transactions',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.wallet_transactions t where actor.role='admin' or t.driver_id=actor.id),'[]'::jsonb),
    'mode','supabase'
  ) into result;
  return result;
end;
$$;
create function public.update_profile(p_name text,p_phone text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.users;
begin
  actor:=private.require_actor();
  if length(trim(coalesce(p_name,''))) not between 1 and 80 or not (coalesce(p_phone,'')='' or p_phone ~ '^[0-9]{10,15}$') then
    raise exception 'Nome ou telefone inválido.' using errcode='22023';
  end if;
  update public.users set name=trim(p_name),phone=coalesce(p_phone,'') where id=actor.id returning * into actor;
  return to_jsonb(actor);
end;
$$;
create function public.set_driver_availability(p_online boolean,p_lat double precision default null,p_lng double precision default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.users;
begin
  select * into actor from public.users where id=(select auth.uid()) for update;
  if actor.id is null or actor.role<>'driver' or not actor.approved then raise exception 'Motorista não aprovado.' using errcode='42501'; end if;
  if p_online is null then raise exception 'Disponibilidade inválida.' using errcode='22023'; end if;
  if p_online then perform private.validate_point(jsonb_build_object('lat',p_lat,'lng',p_lng),false); end if;
  update public.users set online=p_online,lat=case when p_online then p_lat else lat end,lng=case when p_online then p_lng else lng end,location_updated_at=case when p_online then now() else location_updated_at end where id=actor.id returning * into actor;
  return to_jsonb(actor);
end;
$$;
create function public.update_driver_location(p_lat double precision,p_lng double precision) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.users;
begin
  select * into actor from public.users where id=(select auth.uid()) for update;
  if actor.id is null or actor.role<>'driver' or not actor.approved then raise exception 'Motorista não autorizado.' using errcode='42501'; end if;
  perform private.validate_point(jsonb_build_object('lat',p_lat,'lng',p_lng),false);
  update public.users set lat=p_lat,lng=p_lng,location_updated_at=now() where id=actor.id;
  return jsonb_build_object('ok',true);
end;
$$;
create function public.quote_ride(p_origin jsonb,p_destination jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare km double precision;
begin
  perform private.require_actor();
  perform private.validate_point(p_origin,false); perform private.validate_point(p_destination,false);
  km:=greatest(0.5,private.distance_km((p_origin->>'lat')::double precision,(p_origin->>'lng')::double precision,(p_destination->>'lat')::double precision,(p_destination->>'lng')::double precision)*1.35);
  return jsonb_build_object('distance_km',round((km*10)::numeric)/10,'duration_min',greatest(3,ceil(km*3)::integer),'fare_cents',greatest(1200,round((500+km*250)::numeric)::integer),'simulated',true);
end;
$$;
create function public.request_ride(p_origin jsonb,p_destination jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.users; ride public.rides; q jsonb;
begin
  select * into actor from public.users where id=(select auth.uid()) for update;
  if actor.id is null or actor.role<>'passenger' then raise exception 'Somente passageiros podem solicitar corridas.' using errcode='42501'; end if;
  if exists(select 1 from public.rides where passenger_id=actor.id and status not in ('COMPLETED','CANCELLED')) then raise exception 'Você já tem uma corrida ativa.' using errcode='23505'; end if;
  perform private.validate_point(p_origin); perform private.validate_point(p_destination);
  if private.distance_km((p_origin->>'lat')::double precision,(p_origin->>'lng')::double precision,(p_destination->>'lat')::double precision,(p_destination->>'lng')::double precision)<0.1 then raise exception 'Selecione um destino diferente da origem.' using errcode='22023'; end if;
  q:=public.quote_ride(p_origin,p_destination);
  insert into public.rides(passenger_id,origin,destination,distance_km,duration_min,fare_cents,history)
  values(actor.id,jsonb_build_object('label',trim(p_origin->>'label'),'lat',p_origin->'lat','lng',p_origin->'lng'),jsonb_build_object('label',trim(p_destination->>'label'),'lat',p_destination->'lat','lng',p_destination->'lng'),(q->>'distance_km')::numeric,(q->>'duration_min')::integer,(q->>'fare_cents')::integer,jsonb_build_array(jsonb_build_object('status','SEARCHING','at',now()))) returning * into ride;
  return to_jsonb(ride);
end;
$$;
create function public.accept_ride(p_ride_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.users; ride public.rides;
begin
  select * into actor from public.users where id=(select auth.uid()) for update;
  if actor.id is null or actor.role<>'driver' or not actor.approved then raise exception 'Motorista não autorizado.' using errcode='42501'; end if;
  select * into ride from public.rides where id=p_ride_id for update;
  if ride.id is null or not private.can_receive(actor,ride) then raise exception 'Corrida indisponível.' using errcode='23505'; end if;
  update public.rides set driver_id=actor.id,status='ACCEPTED',history=history||jsonb_build_array(jsonb_build_object('status','ACCEPTED','at',now())) where id=ride.id returning * into ride;
  return to_jsonb(ride);
end;
$$;
create function public.transition_ride(p_ride_id uuid,p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.users; ride public.rides; commission integer; rental integer:=0; daily integer; deducted integer; accounting_day date:=(now() at time zone 'UTC')::date;
begin
  select * into actor from public.users where id=(select auth.uid()) for update;
  if actor.id is null then raise exception 'Entre novamente para continuar.' using errcode='42501'; end if;
  select * into ride from public.rides where id=p_ride_id for update;
  if ride.id is null then raise exception 'Corrida não encontrada.' using errcode='22023'; end if;
  if p_status='CANCELLED' then
    if actor.role<>'admin' and actor.id<>ride.passenger_id and actor.id is distinct from ride.driver_id then raise exception 'Acesso negado.' using errcode='42501'; end if;
    if ride.status not in ('SEARCHING','ACCEPTED','ARRIVED') then raise exception 'Corrida não pode mais ser cancelada.' using errcode='23505'; end if;
  else
    if actor.role<>'driver' or actor.id is distinct from ride.driver_id then raise exception 'Acesso negado.' using errcode='42501'; end if;
    if p_status is null or p_status is distinct from (case ride.status when 'ACCEPTED' then 'ARRIVED' when 'ARRIVED' then 'IN_PROGRESS' when 'IN_PROGRESS' then 'COMPLETED' end) then raise exception 'Transição de corrida inválida.' using errcode='23505'; end if;
    if p_status='COMPLETED' then
      commission:=round(ride.fare_cents*0.2)::integer;
      select daily_cents into daily from public.rentals where driver_id=actor.id and active;
      select coalesce(sum(rental_cents),0) into deducted from public.wallet_transactions where driver_id=actor.id and day=accounting_day;
      rental:=least(ride.fare_cents-commission,greatest(0,coalesce(daily,0)-deducted));
      insert into public.wallet_transactions(ride_id,driver_id,gross_cents,commission_cents,rental_cents,net_cents,day)
      values(ride.id,actor.id,ride.fare_cents,commission,rental,ride.fare_cents-commission-rental,accounting_day);
    end if;
  end if;
  update public.rides set status=p_status,history=history||jsonb_build_array(jsonb_build_object('status',p_status,'at',now())),payment_status=case when p_status='COMPLETED' then 'SIMULATED' else payment_status end,completed_at=case when p_status='COMPLETED' then now() else completed_at end where id=ride.id returning * into ride;
  return to_jsonb(ride);
end;
$$;
create function public.approve_driver(p_driver_id uuid,p_approved boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare driver public.users;
begin
  if not private.is_admin() then raise exception 'Acesso exclusivo do administrador.' using errcode='42501'; end if;
  select * into driver from public.users where id=p_driver_id and role='driver' for update;
  if driver.id is null or p_approved is null then raise exception 'Motorista ou aprovação inválidos.' using errcode='22023'; end if;
  if exists(select 1 from public.rides where driver_id=driver.id and status not in ('COMPLETED','CANCELLED')) then raise exception 'Motorista com corrida ativa.' using errcode='23505'; end if;
  update public.users set approved=p_approved,online=online and p_approved where id=driver.id returning * into driver;
  return to_jsonb(driver);
end;
$$;
create function public.create_vehicle(p_plate text,p_model text,p_year integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare vehicle public.vehicles;
begin
  if not private.is_admin() then raise exception 'Acesso exclusivo do administrador.' using errcode='42501'; end if;
  if p_year is null or p_year>extract(year from now())::integer+1 then raise exception 'Ano inválido.' using errcode='22023'; end if;
  insert into public.vehicles(plate,model,year) values(upper(regexp_replace(p_plate,'[^A-Za-z0-9]','','g')),trim(p_model),p_year) returning * into vehicle;
  return to_jsonb(vehicle);
end;
$$;
create function public.create_rental(p_driver_id uuid,p_vehicle_id uuid,p_daily_cents integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare driver public.users; vehicle public.vehicles; rental public.rentals;
begin
  if not private.is_admin() then raise exception 'Acesso exclusivo do administrador.' using errcode='42501'; end if;
  select * into driver from public.users where id=p_driver_id and role='driver' and approved for update;
  select * into vehicle from public.vehicles where id=p_vehicle_id and active for update;
  if driver.id is null or vehicle.id is null then raise exception 'Motorista ou veículo inválido.' using errcode='22023'; end if;
  insert into public.rentals(driver_id,vehicle_id,daily_cents) values(driver.id,vehicle.id,p_daily_cents) returning * into rental;
  return to_jsonb(rental);
end;
$$;
create function public.end_rental(p_rental_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare rental public.rentals;
begin
  if not private.is_admin() then raise exception 'Acesso exclusivo do administrador.' using errcode='42501'; end if;
  select * into rental from public.rentals where id=p_rental_id;
  if rental.id is null then raise exception 'Locação não encontrada.' using errcode='22023'; end if;
  perform 1 from public.users where id=rental.driver_id for update;
  if exists(select 1 from public.rides where driver_id=rental.driver_id and status not in ('COMPLETED','CANCELLED')) then raise exception 'Motorista com corrida ativa.' using errcode='23505'; end if;
  update public.rentals set active=false,ended_at=now() where id=rental.id returning * into rental;
  return to_jsonb(rental);
end;
$$;

-- Funções SECURITY DEFINER com search_path vazio e execução explicitamente limitada.
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin() to authenticated;
revoke all on function public.get_state(), public.update_profile(text,text), public.set_driver_availability(boolean,double precision,double precision), public.update_driver_location(double precision,double precision), public.quote_ride(jsonb,jsonb), public.request_ride(jsonb,jsonb), public.accept_ride(uuid), public.transition_ride(uuid,text), public.approve_driver(uuid,boolean), public.create_vehicle(text,text,integer), public.create_rental(uuid,uuid,integer), public.end_rental(uuid) from public, anon;
grant execute on function public.get_state(), public.update_profile(text,text), public.set_driver_availability(boolean,double precision,double precision), public.update_driver_location(double precision,double precision), public.quote_ride(jsonb,jsonb), public.request_ride(jsonb,jsonb), public.accept_ride(uuid), public.transition_ride(uuid,text), public.approve_driver(uuid,boolean), public.create_vehicle(text,text,integer), public.create_rental(uuid,uuid,integer), public.end_rental(uuid) to authenticated;

commit;
