-- Audit fixes 2026-12-05 (Supabase advisors + long-term growth). Safe to re-run.

-- 1. profiles read policy: evaluate auth.uid() / is_admin_up() once per query instead of per row (auth_rls_initplan),
--    and only for signed-in users (anon never reads profiles; is_admin_up() isn't executable by anon anyway).
drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin_up()));

-- 2. Covering indexes for foreign keys (deleting an event/profile sets these to null → needs an index to stay fast)
create index if not exists store_awards_event_idx on public.store_awards (event_id);
create index if not exists store_awards_created_by_idx on public.store_awards (created_by);
create index if not exists store_point_logs_event_idx on public.store_point_logs (event_id);
create index if not exists store_point_logs_created_by_idx on public.store_point_logs (created_by);
create index if not exists stamp_logs_admin_idx on public.stamp_logs (admin_id);
create index if not exists store_settings_updated_by_idx on public.store_settings (updated_by);

-- 3. Player search: trigram index so "%name%" stays fast with many members
create extension if not exists pg_trgm with schema extensions;
create index if not exists profiles_full_name_trgm on public.profiles using gin (full_name extensions.gin_trgm_ops);

-- 4. pg_cron keeps a row per run forever: keep 14 days
do $$ begin
  if exists (select 1 from cron.job where jobname = 'loca-cron-history-cleanup') then
    perform cron.unschedule('loca-cron-history-cleanup');
  end if;
  perform cron.schedule('loca-cron-history-cleanup', '20 17 * * *', $job$delete from cron.job_run_details where end_time < now() - interval '14 days'$job$);
end $$;

analyze public.profiles;
notify pgrst, 'reload schema';
