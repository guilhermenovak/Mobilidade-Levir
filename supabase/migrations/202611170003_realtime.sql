begin;
-- Cada usuário escuta somente o próprio canal. O evento não contém coordenadas nem contatos.
create policy mobilidade_receive on realtime.messages for select to authenticated
using (extension='broadcast' and topic='mobilidade:user:'||(select auth.uid())::text
  and (select realtime.topic())=topic);
-- Continua protegendo nosso namespace mesmo se outras políticas permissivas forem adicionadas.
create policy mobilidade_channel_scope on realtime.messages as restrictive for select to authenticated
using (topic not like 'mobilidade:%' or
  (extension='broadcast' and topic='mobilidade:user:'||(select auth.uid())::text and (select realtime.topic())=topic));
create policy mobilidade_server_writes on realtime.messages as restrictive for insert to authenticated
with check (topic not like 'mobilidade:%');

create function private.notify_user(p_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_user_id is null then return; end if;
  perform realtime.send(jsonb_build_object('kind','state_changed'),'state_changed','mobilidade:user:'||p_user_id::text,true);
exception when others then
  -- A indisponibilidade de um canal não pode desfazer uma corrida nem uma atualização de GPS.
  raise warning 'Não foi possível publicar uma atualização Realtime (SQLSTATE %).',sqlstate;
end;
$$;
create function private.broadcast_ride() returns trigger
language plpgsql security definer set search_path='' as $$
declare receiver uuid; previous public.rides;
begin
  if tg_op='UPDATE' then previous:=old; end if;
  for receiver in
    select distinct u.id from public.users u where u.role='admin' or u.id=new.passenger_id or u.id=new.driver_id
      or private.can_receive(u,new)
      or (tg_op='UPDATE' and (u.id=previous.driver_id or private.can_receive(u,previous)))
  loop perform private.notify_user(receiver); end loop;
  return new;
end;
$$;
create trigger rides_live after insert or update on public.rides for each row execute function private.broadcast_ride();

create function private.broadcast_user() returns trigger
language plpgsql security definer set search_path='' as $$
declare receiver uuid;
begin
  for receiver in
    select distinct u.id from public.users u where u.id=new.id or u.role='admin'
      or exists(select 1 from public.rides r where r.driver_id=new.id and r.passenger_id=u.id and r.status not in ('COMPLETED','CANCELLED'))
  loop perform private.notify_user(receiver); end loop;
  return new;
end;
$$;
create trigger users_live after insert or update on public.users for each row execute function private.broadcast_user();

create function private.broadcast_operation() returns trigger
language plpgsql security definer set search_path='' as $$
declare receiver uuid; owner_id uuid;
begin
  owner_id:=nullif(to_jsonb(new)->>'driver_id','')::uuid;
  for receiver in select id from public.users where role='admin' or id=owner_id
  loop perform private.notify_user(receiver); end loop;
  return new;
end;
$$;
create trigger vehicles_live after insert or update on public.vehicles for each row execute function private.broadcast_operation();
create trigger rentals_live after insert or update on public.rentals for each row execute function private.broadcast_operation();
create trigger wallet_live after insert on public.wallet_transactions for each row execute function private.broadcast_operation();

create function public.realtime_status() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform private.require_actor();
  return jsonb_build_object('enabled',true);
end;
$$;
revoke all on function private.notify_user(uuid),private.broadcast_ride(),private.broadcast_user(),private.broadcast_operation() from public,anon,authenticated;
revoke all on function public.realtime_status() from public,anon;
grant execute on function public.realtime_status() to authenticated;
commit;
