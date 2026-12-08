-- Scheduled publishing: a teacher can leave an FRQ assignment, coding
-- problem or project inactive with a time for it to go live on its own.
--
-- publish_at only matters while is_active is false. Rather than teach every
-- student-facing read path about a second visibility rule, a pg_cron job
-- flips the existing is_active flag once the time has passed, so every
-- `is_active = true` check already in the Edge Functions applies unchanged.
-- Copies (Duplicate, linked courses, copy-to-my-course) never carry a
-- schedule over - a copy always starts inactive.

alter table assignments     add column if not exists publish_at timestamptz;
alter table coding_problems add column if not exists publish_at timestamptz;
alter table projects        add column if not exists publish_at timestamptz;

create or replace function publish_scheduled_work() returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Go live, and clear the elapsed schedule so deactivating it later by hand
  -- does not immediately re-publish it.
  update assignments     set is_active = true, publish_at = null where publish_at <= now();
  update coding_problems set is_active = true, publish_at = null where publish_at <= now();
  update projects        set is_active = true, publish_at = null where publish_at <= now();
end;
$$;

revoke all on function publish_scheduled_work() from public, anon, authenticated;

create extension if not exists pg_cron;

select cron.unschedule('publish-scheduled-work')
where exists (select 1 from cron.job where jobname = 'publish-scheduled-work');

select cron.schedule('publish-scheduled-work', '* * * * *', 'select publish_scheduled_work()');
