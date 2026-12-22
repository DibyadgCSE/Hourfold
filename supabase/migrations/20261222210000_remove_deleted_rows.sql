-- What someone deletes stays for 30 days, so that other devices hear about it.
-- After that it goes for good, every night. Approved on 22 December 2026.
create schema if not exists upkeep;

create function upkeep.remove_deleted_rows() returns void
language sql set search_path = '' as
$$
  delete from public.recordings  where deleted_at < now() - interval '30 days';
  delete from public.blocks      where deleted_at < now() - interval '30 days';
  delete from public.blank_times where deleted_at < now() - interval '30 days';
  delete from public.tasks       where deleted_at < now() - interval '30 days';
  delete from public.projects    where deleted_at < now() - interval '30 days';
  delete from public.areas       where deleted_at < now() - interval '30 days';
$$;
revoke all on function upkeep.remove_deleted_rows() from public;

-- Supabase has pg_cron. The plain Postgres that the tests can use does not.
do $$
begin
  if exists (select from pg_available_extensions where name = 'pg_cron')
    and current_database() = 'postgres' then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule(
      'remove deleted rows', '40 21 * * *', 'select upkeep.remove_deleted_rows()'
    );
  end if;
end $$;
