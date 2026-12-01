begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('driver-documents','driver-documents',false,5242880,array['application/pdf','image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create table public.driver_documents (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.users(id),
  kind text not null check(kind in ('CNH','CRLV')),
  object_path text not null unique,
  mime_type text not null check(mime_type in ('application/pdf','image/jpeg','image/png')),
  byte_size integer not null check(byte_size between 1 and 5242880),
  status text not null default 'UPLOADING' check(status in ('UPLOADING','PENDING','APPROVED','REJECTED','CANCELLED')),
  is_current boolean not null default false,
  reason text not null default '',
  reviewed_by uuid references public.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  check(not is_current or status in ('PENDING','APPROVED','REJECTED'))
);
create unique index driver_documents_current on public.driver_documents(driver_id,kind) where is_current;
create unique index driver_documents_upload on public.driver_documents(driver_id,kind) where status='UPLOADING';
alter table public.driver_documents enable row level security;
revoke all on public.driver_documents from public,anon,authenticated;
grant select on public.driver_documents to authenticated;
create policy driver_documents_read on public.driver_documents for select to authenticated
using(driver_id=(select auth.uid()) or (select private.is_admin()));

create function private.document_access(p_path text,p_action text) returns boolean
language plpgsql security definer set search_path='' as $$
declare d public.driver_documents;
begin
  if p_action in ('insert','delete') then
    -- Serialize Storage writes with submit/review so a concurrent cleanup cannot delete a finalized file.
    select * into d from public.driver_documents where object_path=p_path for update;
  else select * into d from public.driver_documents where object_path=p_path; end if;
  if d.id is null then return false; end if;
  if p_action='read' then return d.status<>'CANCELLED' and (d.driver_id=(select auth.uid()) or private.is_admin()); end if;
  return p_action in ('insert','delete') and d.driver_id=(select auth.uid()) and d.status='UPLOADING'
    and exists(select 1 from public.users u where u.id=d.driver_id and u.role='driver');
end;
$$;
revoke all on function private.document_access(text,text) from public,anon;
grant execute on function private.document_access(text,text) to authenticated;
create policy mobilidade_documents_select on storage.objects for select to authenticated using(bucket_id='driver-documents' and private.document_access(name,'read'));
create policy mobilidade_documents_insert on storage.objects for insert to authenticated with check(bucket_id='driver-documents' and private.document_access(name,'insert'));
create policy mobilidade_documents_delete on storage.objects for delete to authenticated using(bucket_id='driver-documents' and private.document_access(name,'delete'));
-- Protect this bucket even if another integration adds a broad permissive policy.
create policy mobilidade_documents_select_scope on storage.objects as restrictive for select to authenticated using(bucket_id<>'driver-documents' or private.document_access(name,'read'));
create policy mobilidade_documents_insert_scope on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'driver-documents' or private.document_access(name,'insert'));
create policy mobilidade_documents_delete_scope on storage.objects as restrictive for delete to authenticated using(bucket_id<>'driver-documents' or private.document_access(name,'delete'));
create policy mobilidade_documents_no_update on storage.objects as restrictive for update to authenticated using(bucket_id<>'driver-documents') with check(bucket_id<>'driver-documents');
create policy mobilidade_documents_no_anon on storage.objects as restrictive for all to anon using(bucket_id<>'driver-documents') with check(bucket_id<>'driver-documents');

create function public.list_driver_documents(p_driver_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor public.users; target uuid;
begin
  actor:=private.require_actor();target:=coalesce(p_driver_id,actor.id);
  if actor.role<>'admin' and (actor.role<>'driver' or target<>actor.id) then raise exception 'Acesso não autorizado aos documentos.' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(d) order by d.is_current desc,d.created_at desc) from public.driver_documents d where d.driver_id=target and d.status<>'CANCELLED'),'[]');
end; $$;
create function public.reserve_driver_document(p_kind text,p_mime_type text,p_byte_size integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.users; doc public.driver_documents; doc_id uuid:=gen_random_uuid(); extension text;
begin
  actor:=private.require_actor();
  if actor.role<>'driver' then raise exception 'Envio exclusivo do motorista.' using errcode='42501'; end if;
  perform 1 from public.users where id=actor.id for update;
  if p_kind is null or p_kind not in ('CNH','CRLV') or p_mime_type is null or p_mime_type not in ('application/pdf','image/jpeg','image/png') or p_byte_size is null or p_byte_size not between 1 and 5242880 then raise exception 'Envie PDF, JPG ou PNG de até 5 MB.' using errcode='22023'; end if;
  if exists(select 1 from public.rides where driver_id=actor.id and status not in ('COMPLETED','CANCELLED')) then raise exception 'Finalize sua corrida antes de enviar documentos.' using errcode='23505'; end if;
  if exists(select 1 from public.driver_documents where driver_id=actor.id and kind=p_kind and status='UPLOADING') then raise exception 'Cancele o envio incompleto deste documento antes de tentar novamente.' using errcode='23505'; end if;
  extension:=case p_mime_type when 'application/pdf' then 'pdf' when 'image/jpeg' then 'jpg' else 'png' end;
  insert into public.driver_documents(id,driver_id,kind,object_path,mime_type,byte_size)
    values(doc_id,actor.id,p_kind,actor.id::text||'/'||doc_id::text||'.'||extension,p_mime_type,p_byte_size) returning * into doc;
  return to_jsonb(doc);
end; $$;
create function public.submit_driver_document(p_document_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.users; doc public.driver_documents; object_meta jsonb;
begin
  actor:=private.require_actor();
  if actor.role<>'driver' then raise exception 'Envio exclusivo do motorista.' using errcode='42501'; end if;
  perform 1 from public.users where id=actor.id for update;
  select * into doc from public.driver_documents where id=p_document_id and driver_id=actor.id for update;
  if doc.id is null then raise exception 'Documento não encontrado.' using errcode='42501'; end if;
  if doc.status<>'UPLOADING' then return to_jsonb(doc); end if;
  if exists(select 1 from public.rides where driver_id=actor.id and status not in ('COMPLETED','CANCELLED')) then raise exception 'Finalize sua corrida antes de enviar documentos.' using errcode='23505'; end if;
  select metadata into object_meta from storage.objects where bucket_id='driver-documents' and name=doc.object_path for update;
  if object_meta is null or (object_meta->>'size')::bigint is distinct from doc.byte_size::bigint or object_meta->>'mimetype' is distinct from doc.mime_type then raise exception 'Arquivo ausente ou incompatível. Cancele o envio e tente novamente.' using errcode='22023'; end if;
  update public.driver_documents set is_current=false where driver_id=actor.id and kind=doc.kind and is_current;
  update public.driver_documents set status='PENDING',is_current=true,submitted_at=now() where id=doc.id returning * into doc;
  update public.users set approved=false,online=false where id=actor.id;
  return to_jsonb(doc);
end; $$;
create function public.cancel_driver_document(p_document_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare doc public.driver_documents;
begin
  select * into doc from public.driver_documents where id=p_document_id and driver_id=(select auth.uid()) for update;
  if doc.id is null or doc.status<>'UPLOADING' then raise exception 'Envio não disponível para cancelamento.' using errcode='42501'; end if;
  if exists(select 1 from storage.objects where bucket_id='driver-documents' and name=doc.object_path) then raise exception 'Remova o arquivo incompleto antes de cancelar.' using errcode='23505'; end if;
  update public.driver_documents set status='CANCELLED' where id=doc.id;
  return jsonb_build_object('ok',true);
end; $$;
create function public.review_driver_document(p_document_id uuid,p_status text,p_reason text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare doc public.driver_documents; target uuid;
begin
  if not private.is_admin() then raise exception 'Acesso exclusivo do administrador.' using errcode='42501'; end if;
  select driver_id into target from public.driver_documents where id=p_document_id;
  perform 1 from public.users where id=target for update;
  select * into doc from public.driver_documents where id=p_document_id for update;
  if doc.id is null or not doc.is_current or doc.status<>'PENDING' then raise exception 'Documento alterado ou já analisado. Atualize a lista.' using errcode='23505'; end if;
  if p_status is null or p_status not in ('APPROVED','REJECTED') or length(coalesce(p_reason,''))>500 or (p_status='REJECTED' and length(trim(coalesce(p_reason,'')))<3) then raise exception 'Informe o resultado e um motivo de recusa de 3 a 500 caracteres.' using errcode='22023'; end if;
  update public.driver_documents set status=p_status,reason=case when p_status='REJECTED' then trim(p_reason) else '' end,reviewed_by=(select auth.uid()),reviewed_at=now() where id=doc.id returning * into doc;
  return to_jsonb(doc);
end; $$;
create or replace function public.approve_driver(p_driver_id uuid,p_approved boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare driver public.users;
begin
  if not private.is_admin() then raise exception 'Acesso exclusivo do administrador.' using errcode='42501'; end if;
  select * into driver from public.users where id=p_driver_id and role='driver' for update;
  if driver.id is null or p_approved is null then raise exception 'Motorista ou aprovação inválidos.' using errcode='22023'; end if;
  if exists(select 1 from public.rides where driver_id=driver.id and status not in ('COMPLETED','CANCELLED')) then raise exception 'Motorista com corrida ativa.' using errcode='23505'; end if;
  if p_approved and (select count(*) from public.driver_documents where driver_id=driver.id and is_current and status='APPROVED')<>2 then raise exception 'Aprove a CNH e o CRLV atuais antes de liberar o motorista.' using errcode='23505'; end if;
  update public.users set approved=p_approved,online=online and p_approved where id=driver.id returning * into driver;
  return to_jsonb(driver);
end; $$;
revoke all on function public.list_driver_documents(uuid),public.reserve_driver_document(text,text,integer),public.submit_driver_document(uuid),public.cancel_driver_document(uuid),public.review_driver_document(uuid,text,text) from public,anon;
grant execute on function public.list_driver_documents(uuid),public.reserve_driver_document(text,text,integer),public.submit_driver_document(uuid),public.cancel_driver_document(uuid),public.review_driver_document(uuid,text,text) to authenticated;
commit;
