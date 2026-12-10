-- specs/content-pipeline-backend rev. 3. Run once in the Supabase SQL editor after the 2026-12-10_* files.
-- No format/kind check change: Video Ideas reuse 'video' + 'brief', already allowed; legacy rows stay valid.

-- R8.6: the clip runner is gone
select cron.unschedule(jobid) from cron.job where jobname = 'geo-run-pending';

-- R6: 3 generation requests per client IP per Helsinki day
create table if not exists public.generation_quota (
  ip_hash text not null,              -- sha256 of the IP, never the raw IP
  day date not null,                  -- Europe/Helsinki date, computed by the backend
  count int not null default 0,
  primary key (ip_hash, day)
);
alter table public.generation_quota enable row level security;  -- no policies: service role only

create or replace function public.consume_generation_quota(p_ip_hash text, p_day date, p_limit int)
returns boolean language plpgsql set search_path = public as $$
declare n int;
begin
  delete from public.generation_quota where day < p_day - 1;
  insert into public.generation_quota as q (ip_hash, day, count) values (p_ip_hash, p_day, 1)
  on conflict (ip_hash, day) do update set count = q.count + 1 where q.count < p_limit
  returning q.count into n;
  return n is not null;   -- null = conflict row already at the limit
end $$;
revoke all on function public.consume_generation_quota(text, date, int) from public, anon, authenticated;
grant execute on function public.consume_generation_quota(text, date, int) to service_role;

-- R7: Trends — one snapshot per Helsinki day; each Video Idea records the Trend it used
create table if not exists public.trend_snapshots (
  day date primary key,
  trends jsonb not null,              -- [{label, source: 'evergreen'|'youtube_fi', ref?, note?}]
  created_at timestamptz not null default now()
);
alter table public.trend_snapshots enable row level security;   -- no policies: service role only
alter table public.content_ideas add column if not exists trend jsonb;   -- {label, source, ref?}; null for Posts and legacy rows

-- check: select jobname from cron.job;   → only geo-daily
