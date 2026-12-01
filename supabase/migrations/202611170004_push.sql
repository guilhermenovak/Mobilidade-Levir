begin;
create extension if not exists pg_net with schema extensions;
create table private.push_config (
  singleton boolean primary key default true check(singleton),
  project_id uuid not null,
  enabled boolean not null default false,
  access_token text
);
create table private.push_devices (
  token text primary key check(token ~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,200}\]$'),
  user_id uuid not null references public.users(id) on delete cascade,
  project_id uuid not null, platform text not null check(platform in ('android','ios')),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '30 days'
);
create table private.push_jobs (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides(id) on delete cascade,
  device_token text not null references private.push_devices(token) on delete cascade,
  status text not null default 'queued' check(status in ('queued','sending','ticket','receipt_wait','confirmed','failed','expired')),
  attempts integer not null default 0, request_id bigint, ticket_id text,
  created_at timestamptz not null default now(), sent_at timestamptz, ticket_at timestamptz,
  expires_at timestamptz not null default now()+interval '2 minutes',
  retry_at timestamptz not null default now(), last_error text,
  unique(ride_id,device_token)
);
create index push_devices_owner on private.push_devices(user_id) where active;
create index push_jobs_pending on private.push_jobs(status,retry_at);
alter table private.push_config enable row level security;
alter table private.push_devices enable row level security;
alter table private.push_jobs enable row level security;
revoke all on private.push_config,private.push_devices,private.push_jobs from public,anon,authenticated;

create function private.push_headers() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('Content-Type','application/json') ||
    case when access_token is not null then jsonb_build_object('Authorization','Bearer '||access_token) else '{}'::jsonb end
  from private.push_config where singleton;
$$;
create function private.send_push_job(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare job private.push_jobs; device private.push_devices; actor public.users; ride public.rides; new_request_id bigint;
begin
  select * into job from private.push_jobs where id=p_id for update;
  if job.id is null or job.status<>'queued' then return; end if;
  select * into device from private.push_devices where token=job.device_token;
  select * into actor from public.users where id=device.user_id;
  select * into ride from public.rides where id=job.ride_id;
  if job.expires_at<=now() or not coalesce(device.active and device.expires_at>now() and private.can_receive(actor,ride),false)
    or not exists(select 1 from private.push_config where singleton and enabled and project_id=device.project_id) then
    update private.push_jobs set status='expired' where id=job.id; return;
  end if;
  new_request_id:=net.http_post(url:='https://exp.host/--/api/v2/push/send',headers:=private.push_headers(),
    body:=jsonb_build_object('to',device.token,'title','Nova corrida disponível','body','Há uma solicitação próxima. Abra o aplicativo para consultar.',
      'data',jsonb_build_object('type','ride_offer','rideId',ride.id),'sound','default','priority','high',
      'channelId','mobilidade-corridas','ttl',45,'collapseId',ride.id::text,'tag',ride.id::text),timeout_milliseconds:=5000);
  update private.push_jobs set status='sending',request_id=new_request_id,sent_at=now(),attempts=attempts+1 where id=job.id;
end;
$$;
create function private.enqueue_push(p_ride_id uuid,p_driver_id uuid default null) returns void
language plpgsql security definer set search_path='' as $$
declare receiver record; job_id uuid; ride public.rides;
begin
  if not exists(select 1 from private.push_config where singleton and enabled) then return; end if;
  select * into ride from public.rides where id=p_ride_id;
  if ride.id is null or ride.status<>'SEARCHING' then return; end if;
  for receiver in
    select d.token from private.push_devices d join public.users u on u.id=d.user_id
    where d.active and d.expires_at>now() and (p_driver_id is null or u.id=p_driver_id) and private.can_receive(u,ride)
  loop
    job_id:=null;
    insert into private.push_jobs(ride_id,device_token) values(ride.id,receiver.token)
      on conflict(ride_id,device_token) do nothing returning id into job_id;
    if job_id is not null then perform private.send_push_job(job_id); end if;
  end loop;
exception when others then
  raise warning 'Não foi possível enfileirar push (SQLSTATE %).',sqlstate;
end;
$$;
create function private.push_ride_trigger() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status='SEARCHING' then perform private.enqueue_push(new.id); end if;
  return new;
end;
$$;
create trigger rides_push after insert on public.rides for each row execute function private.push_ride_trigger();
create function private.push_driver_trigger() returns trigger
language plpgsql security definer set search_path='' as $$
declare ride_id uuid;
begin
  if new.role='driver' and new.approved and new.online then
    for ride_id in select id from public.rides where status='SEARCHING' order by created_at desc limit 100
    loop perform private.enqueue_push(ride_id,new.id); end loop;
  end if;
  return new;
end;
$$;
create trigger drivers_push after update of online,approved,lat,lng on public.users for each row execute function private.push_driver_trigger();

create function public.register_push_device(p_token text,p_platform text,p_project_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.users; ride_id uuid;
begin
  actor:=private.require_actor();
  if actor.role<>'driver' or not actor.approved then raise exception 'A aprovação como motorista é necessária para ativar os avisos.' using errcode='42501'; end if;
  if p_token is null or p_token !~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,200}\]$' or p_platform is null or p_platform not in ('android','ios') then
    raise exception 'Aparelho de notificação inválido.' using errcode='22023'; end if;
  if not exists(select 1 from private.push_config where singleton and enabled and project_id=p_project_id) then
    raise exception 'As notificações neste aparelho ainda aguardam ativação.' using errcode='22023'; end if;
  insert into private.push_devices(token,user_id,platform,project_id) values(p_token,actor.id,p_platform,p_project_id)
  on conflict(token) do update set user_id=excluded.user_id,platform=excluded.platform,project_id=excluded.project_id,active=true,updated_at=now(),expires_at=now()+interval '30 days';
  for ride_id in select id from public.rides where status='SEARCHING' order by created_at desc limit 100
  loop perform private.enqueue_push(ride_id,actor.id); end loop;
  return jsonb_build_object('registered',true);
end;
$$;
create function public.revoke_push_device(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.users;
begin
  actor:=private.require_actor();
  update private.push_devices set active=false where user_id=actor.id and token=p_token;
  return jsonb_build_object('revoked',true);
end;
$$;

-- Recibos confirmam aceite pelo FCM/APNs, não leitura ou exibição no aparelho.
create function private.process_push_jobs() returns void
language plpgsql security definer set search_path='' as $$
declare job private.push_jobs; response net._http_response; payload jsonb; item jsonb; error_code text; req_id bigint;
begin
  for job in select * from private.push_jobs where status in ('sending','receipt_wait') order by created_at limit 100 for update skip locked
  loop
    select * into response from net._http_response where id=job.request_id;
    if response.id is null and job.sent_at>now()-interval '30 seconds' then continue; end if;
    payload:=null;
    begin payload:=response.content::jsonb; exception when others then payload:=null; end;
    if job.status='sending' then
      item:=payload->'data';
      if jsonb_typeof(item)='array' then item:=item->0; end if;
      if response.status_code=200 and item->>'status'='ok' and length(coalesce(item->>'id','')) between 1 and 200 then
        update private.push_jobs set status='ticket',ticket_id=item->>'id',ticket_at=now(),last_error=null where id=job.id;
      else
        error_code:=left(coalesce(item->'details'->>'error','PushRequestFailed'),80);
        if error_code='DeviceNotRegistered' then update private.push_devices set active=false where token=job.device_token; end if;
        update private.push_jobs set status=case when (response.id is null or response.timed_out or response.status_code>=500 or response.status_code=429)
          and attempts<3 and expires_at>now() then 'queued' else 'failed' end,
          retry_at=now()+interval '10 seconds',last_error=error_code where id=job.id;
      end if;
    else
      item:=payload->'data'->job.ticket_id;
      if response.status_code=200 and item->>'status'='ok' then
        update private.push_jobs set status='confirmed',last_error=null where id=job.id;
      elsif response.status_code=200 and item->>'status'='error' then
        error_code:=left(coalesce(item->'details'->>'error','PushReceiptFailed'),80);
        if error_code='DeviceNotRegistered' then update private.push_devices set active=false where token=job.device_token; end if;
        update private.push_jobs set status='failed',last_error=error_code where id=job.id;
      else
        update private.push_jobs set status=case when created_at<now()-interval '23 hours' then 'failed' else 'ticket' end,
          retry_at=now()+interval '1 minute',last_error='ReceiptUnavailable' where id=job.id;
      end if;
    end if;
  end loop;
  update private.push_jobs set status='expired' where status='queued' and expires_at<=now();
  for job in select * from private.push_jobs where status='queued' and retry_at<=now() order by created_at limit 50 for update skip locked
  loop perform private.send_push_job(job.id); end loop;
  for job in select * from private.push_jobs where status='ticket' and ticket_at<now()-interval '15 minutes' and retry_at<=now() order by created_at limit 50 for update skip locked
  loop
    req_id:=net.http_post(url:='https://exp.host/--/api/v2/push/getReceipts',headers:=private.push_headers(),
      body:=jsonb_build_object('ids',jsonb_build_array(job.ticket_id)),timeout_milliseconds:=5000);
    update private.push_jobs set status='receipt_wait',request_id=req_id,sent_at=now() where id=job.id;
  end loop;
  delete from private.push_jobs where created_at<now()-interval '7 days';
  update private.push_devices set active=false where active and expires_at<=now();
end;
$$;
create or replace function public.realtime_status() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform private.require_actor();
  return jsonb_build_object('enabled',true,'push_configured',exists(select 1 from private.push_config where singleton and enabled));
end;
$$;
revoke all on function private.push_headers(),private.send_push_job(uuid),private.enqueue_push(uuid,uuid),private.push_ride_trigger(),private.push_driver_trigger(),private.process_push_jobs() from public,anon,authenticated;
revoke all on function public.register_push_device(text,text,uuid),public.revoke_push_device(text) from public,anon;
grant execute on function public.register_push_device(text,text,uuid),public.revoke_push_device(text) to authenticated;
commit;
