create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('mobilidade-push-receipts','30 seconds',$$select private.process_push_jobs()$$);
