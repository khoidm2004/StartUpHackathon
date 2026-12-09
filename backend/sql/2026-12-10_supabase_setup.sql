create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Existing features (recreated in the new project)
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  company_name text not null, industries text[] not null default '{}', hq_location text not null default '',
  business_operating_locations text[] not null default '{}', description text not null default '',
  created_at timestamptz not null default now()
);
alter table public.companies enable row level security;
create policy companies_read_anon on public.companies for select to anon using (true);   -- SPA reads it (companyStore.ts:28-31)
create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  rank int, city text, title text, category text, trend_score numeric, streak_days int, description text,
  created_at timestamptz not null default now()
);
alter table public.topics enable row level security;
create policy topics_all_anon on public.topics for all to anon using (true) with check (true); -- backend topics feature uses the anon key (topics.service.ts:50-53)

-- Pipeline (R7.3: RLS on, no policies; only the service role reads/writes)
create table public.business_profiles (
  company_id uuid primary key references public.companies(id) on delete cascade,
  business_type text not null, street_address text not null default '', postal_code text not null default '',
  city text not null, country_code char(2) not null default 'FI',
  lat double precision not null check (lat between -90 and 90), lon double precision not null check (lon between -180 and 180),
  timezone text not null default 'Europe/Helsinki', opening_hours jsonb not null, offerings jsonb not null default '[]',
  brand_voice jsonb not null, target_audience text[] not null default '{}',
  languages text[] not null check (cardinality(languages) >= 1), updated_at timestamptz not null default now()
);
create table public.local_events (
  id uuid primary key default gen_random_uuid(),
  page_key text not null, url text not null, title text not null,
  category text not null check (category in ('sports','concerts','festivals','other')),
  starts_at timestamptz not null, ends_at timestamptz, venue_name text, fetched_at timestamptz not null default now(),
  unique (page_key, url)
);
create table public.content_ideas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  format text not null check (format in ('brief','post','video')),
  origin text not null check (origin in ('ready_made','evergreen','requested')),
  trigger_type text check (trigger_type in ('pre_game','late_night','cozy_weather')),
  event_id uuid references public.local_events(id) on delete set null, weather jsonb,
  offer jsonb not null, cta jsonb not null, description text,
  video_seconds int check (video_seconds in (30,60,90)),
  publish_at timestamptz not null, expires_at timestamptz, dedupe_key text,
  status text not null default 'proposed' check (status in ('proposed','approved','rejected','published','expired')),
  published_url text, published_at timestamptz, created_at timestamptz not null default now(),
  unique (company_id, dedupe_key)            -- NULL dedupe_key (Requested Ideas) never conflicts
);
create table public.content_assets (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.content_ideas(id) on delete cascade,
  kind text not null check (kind in ('brief','caption','post_image','clip','music','film')),
  language text check (language in ('fi','en')), seq int not null default 0,
  status text not null default 'pending' check (status in ('pending','waiting_generator','ready','failed')),
  text_content text, storage_path text, provider text not null, model text not null,
  est_cost_usd numeric(8,4) not null default 0, provider_job_id text, error text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.scan_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  started_at timestamptz not null default now(), events_per_page jsonb not null default '{}',
  warnings text[] not null default '{}', ideas_created int not null default 0
);
alter table public.business_profiles enable row level security;
alter table public.local_events      enable row level security;
alter table public.content_ideas     enable row level security;
alter table public.content_assets    enable row level security;
alter table public.scan_runs         enable row level security;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('content-assets','content-assets', true, 104857600, array['image/jpeg','image/png','image/webp','video/mp4','audio/mpeg'])
on conflict (id) do nothing;