-- Executar como postgres no SQL Editor. Limpa geometria e cotações temporárias diariamente.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('mobilidade-route-quotes-cleanup','17 3 * * *',
  $$delete from private.route_quotes where created_at < now()-interval '1 day'$$);
