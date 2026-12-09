# Design — local-trend-content-pipeline (v2, 2026-12-09)

> Replaces v1 (`v1/design.md`). Terms per `GLOSSARY.md`. Decisions: `docs/adr/0001-events-from-scraped-schedules.md`, `docs/adr/0002-clips-on-self-hosted-verda.md`. Facts and test results: `research.md` §7–§9.

## Overview
- **Backend** (branch `backend`: Express 5, Supabase, Render): one new feature slice `src/features/localContent/`, mounted at `/api`. It holds every secret (R7.1), validates bodies with the installed `zod`, and uses the Supabase **service role**. New tables have RLS on and no policies (R7.3).
- **Database:** a new **free Supabase Cloud project** (the old self-hosted instance is disconnected). One setup SQL file recreates `companies` and `topics` (used by existing features) and adds the pipeline tables, a Storage bucket and the `pg_cron` jobs.
- **Daily run:** Supabase `pg_cron` + `pg_net` POST `/api/local/daily` at 03:00 UTC (05:00 Helsinki in winter; 06:00 in summer, accepted) and `/api/local/generator/run-pending` every 10 minutes until 05:50 UTC. These calls also keep the free Render instance awake while work is pending.
- **Signals:** context.dev Scrape of a fixed page list → Groq `openai/gpt-oss-20b` extraction → deterministic validation and time conversion. MET Norway forecast → Weather Conditions.
- **Ideas:** deterministic slot filling (2 Briefs, 2 Posts, 2 Videos) from Trigger matches, then Evergreen. Offer and Call to Action are built deterministically from the Business Profile, so prices, address and hours are never invented.
- **Generation:** captions and Briefs by Groq `openai/gpt-oss-120b`; Post images by `sharp` (real photo + text overlay, no AI); Clips by Wan 2.2 TI2V-5B behind a `ClipGenerator` interface (`verda` ComfyUI or `fal`); music by ElevenLabs; films assembled by `ffmpeg` on the backend.
- **SPA** (branch `main`): `/ideas` page, Business Profile form on `/brand`, Requested Idea form.

## Architecture
```mermaid
flowchart LR
  CRON["Supabase pg_cron + pg_net"] -->|POST /api/local/daily, /generator/run-pending + x-cron-secret| L
  subgraph SPA["main: Vite + React (Vercel)"]
    I["NEW /ideas page"] ; P["NEW Business Profile form on /brand"]
  end
  subgraph BE["backend: Express 5 (Render)"]
    L["NEW localContent slice"]
  end
  I & P -->|apiUrl /api/local/*| L
  L -->|service role| DB[("Supabase Cloud: companies, topics, NEW tables, bucket content-assets")]
  L --> CTX["context.dev Scrape (fixed pages)"] & GROQ["Groq gpt-oss-20b / 120b"] & MET["MET Norway"] & EL["ElevenLabs Music"]
  L --> CG{"ClipGenerator"}
  CG -->|verda| V["Verda GPU: ComfyUI + Wan 2.2 TI2V-5B behind token proxy + cloudflared"]
  CG -->|fal| F["fal.ai wan/v2.2-5b/image-to-video"]
```

### Reuse map
| Existing piece | Reuse |
|---|---|
| `backend:src/http/createApp.ts:32-39` (JSON parser, router mounts, CORS incl. Vercel origin) | Mount `localContentRouter` at `/api`; raise the JSON limit to `8mb` for photo uploads |
| `backend:src/features/*` slice layout, `{success, ...}` responses (`topics.routes.ts:15-27`), `logger` (`backend:src/lib/logger.ts:10-15`) | Same layout, response shape and logging |
| `backend:src/features/companies/companies.service.ts:5-12` (Supabase client from env) | Same pattern with `SUPABASE_SERVICE_ROLE_KEY` |
| `zod` (backend deps) | Request and profile validation |
| SPA `apiUrl` + error parsing (`src/lib/topicsApi.ts:3-52`) | Same style in `src/lib/localContentApi.ts` |
| `useCompanyStore` (`src/stores/companyStore.ts:22-40`), `Company` type (`:5-13`) | Company picker on `/ideas`; profile keyed by `companies.id` |
| `BrandProfilePage` `selectedCompanyId` (`src/pages/BrandProfilePage.tsx:21`) | Passed to `LocalProfileForm` |
| Routes/nav (`src/App.tsx:17-25`, `src/components/layout/Sidebar.tsx`), i18n en/fi, CSS classes `page__header`/`card`/`field`/`btn--*` | New route `/ideas`, nav item, `pages.ideas.*`, `pages.brand.local.*` |
| Topics/Finland/`generateContent` features | **Not used** and not changed |

## Types (`backend:src/features/localContent/localContent.types.ts`, copied to `src/types/localContent.ts`)
```ts
export type Lang = "fi" | "en";
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type OpeningSlot = { opens: string; closes: string }; // "HH:MM"; closes <= opens = after midnight
export type OpeningHours = Record<Weekday, OpeningSlot[]>;    // [] = closed
export type Offering = {
  id: string;                 // ^[a-z0-9-]{1,60}$
  name: string; category: string; price_eur: number;
  tags: string[];             // "combo","game-day","late-night","comfort","hot","lunch"
  photo_path: string | null;  // Storage path in bucket content-assets
  photo_source_url: string | null; // stock page URL (R1.5) or null for own photos
};
export type BrandVoice = { tone: string[]; do: string[]; dont: string[]; emoji: boolean };
export type BusinessProfile = {
  company_id: string; business_type: string;
  street_address: string; postal_code: string; city: string; country_code: string;
  lat: number; lon: number; timezone: string;
  opening_hours: OpeningHours; offerings: Offering[]; brand_voice: BrandVoice;
  target_audience: string[]; languages: Lang[]; updated_at?: string;
};
export type EventCategory = "sports" | "concerts" | "festivals" | "other";
export type LocalEvent = {
  id?: string; page_key: string; url: string; title: string; category: EventCategory;
  starts_at: string; ends_at: string | null; venue_name: string | null; fetched_at: string;
};
export type WeatherCondition = { date: string; min_temp_c: number; precip_mm: number }; // date = YYYY-MM-DD local
export type TriggerType = "pre_game" | "late_night" | "cozy_weather";
export type Format = "brief" | "post" | "video";
export type Origin = "ready_made" | "evergreen" | "requested";
export type Offer = { offering_ids: string[]; text: Record<Lang, string> };  // e.g. "Bánh mì + cà phê sữa đá 13,90 €"
export type IdeaStatus = "proposed" | "approved" | "rejected" | "published" | "expired";
export type AssetKind = "brief" | "caption" | "post_image" | "clip" | "music" | "film";
export type AssetStatus = "pending" | "waiting_generator" | "ready" | "failed";
export type ContentAsset = {
  id: string; idea_id: string; kind: AssetKind; language: Lang | null; seq: number; // seq = clip index, else 0
  status: AssetStatus; text_content: string | null; storage_path: string | null; url?: string | null;
  provider: string; model: string; est_cost_usd: number; provider_job_id: string | null;
  error: string | null; updated_at: string;
};
export type ContentIdea = {
  id: string; company_id: string; format: Format; origin: Origin; trigger_type: TriggerType | null;
  event_id: string | null; weather: WeatherCondition | null; offer: Offer; cta: Record<Lang, string>;
  description: string | null; video_seconds: 30 | 60 | 90 | null; publish_at: string; expires_at: string | null;
  dedupe_key: string | null; status: IdeaStatus; published_url: string | null; published_at: string | null;
  created_at: string; assets: ContentAsset[]; event: LocalEvent | null;
};
export type ScanRun = {
  id: string; company_id: string; started_at: string; events_per_page: Record<string, number>;
  warnings: string[]; ideas_created: number;
};
```

## Demo Business Profile (fictional Company, real city)
```json
{
  "business_type": "restaurant",
  "street_address": "Esimerkkikatu 5", "postal_code": "33100", "city": "Tampere", "country_code": "FI",
  "lat": 61.4960, "lon": 23.7800, "timezone": "Europe/Helsinki",
  "opening_hours": {
    "mon": [{"opens":"11:00","closes":"22:00"}], "tue": [{"opens":"11:00","closes":"22:00"}],
    "wed": [{"opens":"11:00","closes":"22:00"}], "thu": [{"opens":"11:00","closes":"22:00"}],
    "fri": [{"opens":"11:00","closes":"02:00"}], "sat": [{"opens":"11:00","closes":"02:00"}],
    "sun": [{"opens":"12:00","closes":"21:00"}]
  },
  "offerings": [
    {"id":"pho-bo","name":"Phở bò","category":"soup","price_eur":15.9,"tags":["comfort","hot","late-night"],"photo_path":null,"photo_source_url":null},
    {"id":"banh-mi","name":"Bánh mì","category":"sandwich","price_eur":10.9,"tags":["lunch","game-day"],"photo_path":null,"photo_source_url":null},
    {"id":"pre-game-combo","name":"Pre-game combo: bánh mì + cà phê sữa đá","category":"combo","price_eur":13.9,"tags":["combo","game-day"],"photo_path":null,"photo_source_url":null},
    {"id":"bun-cha","name":"Bún chả","category":"noodles","price_eur":14.5,"tags":["lunch"],"photo_path":null,"photo_source_url":null},
    {"id":"goi-cuon","name":"Gỏi cuốn (3 kpl)","category":"starter","price_eur":8.9,"tags":["share","late-night"],"photo_path":null,"photo_source_url":null},
    {"id":"ca-phe-sua-da","name":"Cà phê sữa đá","category":"drink","price_eur":4.9,"tags":["drink"],"photo_path":null,"photo_source_url":null}
  ],
  "brand_voice": {"tone":["warm","lively","local"],"do":["short sentences","mention Tampere","explain dish names briefly"],"dont":["discounts not on the menu","team logos","claims about being the best"],"emoji":true},
  "target_audience": ["hockey fans","students","office lunch crowd","late-night crowd"],
  "languages": ["fi","en"]
}
```
Photos: stock photos from Unsplash or Pexels (their licences allow commercial use without attribution), uploaded in the form with their source URL (R1.5).

## Database: `backend:sql/2026-12-10_supabase_setup.sql` (run once in the new project's SQL editor)
```sql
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
```
Cron (`backend:sql/2026-12-10_cron.sql`, run after deploy; replace `<BACKEND_URL>` and `<CRON_SECRET>`):
```sql
select cron.schedule('geo-daily', '0 3 * * *', $$
  select net.http_post(url := '<BACKEND_URL>/api/local/daily',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','<CRON_SECRET>'),
    body := '{}'::jsonb, timeout_milliseconds := 120000) $$);
select cron.schedule('geo-run-pending', '*/10 3-5 * * *', $$
  select net.http_post(url := '<BACKEND_URL>/api/local/generator/run-pending',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','<CRON_SECRET>'),
    body := '{}'::jsonb, timeout_milliseconds := 120000) $$);
```
Seed (`backend:sql/2026-12-10_seed_pho_tampere.sql`): insert one `companies` row (`company_name 'Phở Tampere'`, `industries '{Food & beverage}'`, `hq_location 'Tampere'`, `business_operating_locations '{Tampere}'`, `description 'Fictional Vietnamese restaurant near Nokia Arena (demo)'`) and its `business_profiles` row with the JSON above, in one `with c as (insert … returning id)` statement.

## Configuration (`localContent.config.ts`)
```ts
export const LOOKAHEAD_DAYS = 14;
export const SLOTS: Record<Format, number> = { video: 2, post: 2, brief: 2 };   // fill order: video, post, brief
export const EVERGREEN_TTL_DAYS = 7;
export const COLD_MIN_C = -5, RAIN_MM = 2, LATE_NIGHT_LOCAL_HOUR = 21, ASSUMED_EVENT_HOURS = 3;
export const CAPTION_MAX_CHARS = 600, DESCRIPTION_MAX_CHARS = 500, PHOTO_MAX_BYTES = 5_242_880;
export const SCRAPE_RENDER_TZ = "America/New_York";  // observed 2026-12-09 (research.md §9); Task 0 may change it
export const EVENT_PAGES = [
  { key: "liiga-ilves",   url: "https://liiga.fi/en/schedule/?joukkue=ilves",   kind: "liiga", homeTeam: "Ilves",   venue: "Nokia Arena", timesIn: "render" },
  { key: "liiga-tappara", url: "https://liiga.fi/en/schedule/?joukkue=tappara", kind: "liiga", homeTeam: "Tappara", venue: "Nokia Arena", timesIn: "render" },
  { key: "nokia-arena",   url: "https://nokiaarena.fi/en/events/",               kind: "venue", venue: "Nokia Arena",                      timesIn: "local" },
  { key: "tampere-talo",  url: "<Task 0.3: events list URL>",                    kind: "venue", venue: "Tampere-talo",                     timesIn: "local" },
] as const;
export const MODELS = { extract: "openai/gpt-oss-20b", text: "openai/gpt-oss-120b",
  clip: "wan2.2-ti2v-5b", music: "<Task 0.4: ElevenLabs music model id>" };
export const COST_USD = { text: 0, clipVerda: 0.25, clipFal: 0.15, musicPer30s: 0.075 }; // estimates, research.md §8
export const FILM = { width: 720, height: 1280, fps: 30, segmentSeconds: 5, endCardSeconds: 5, musicFadeSeconds: 2 };
export const CLIP_POLL_MS = 10_000, CLIP_MAX_WAIT_MS = 900_000;
export const PREFERRED_TAGS: Record<TriggerType, string[]> = {
  pre_game: ["combo", "game-day"], late_night: ["late-night", "share"], cozy_weather: ["comfort", "hot"] };
```

## Components: `backend:src/features/localContent/`
Pure modules (no I/O) are unit-tested; repo, clients, services and routes do I/O.

| File | Exports | Req |
|---|---|---|
| `hours.ts` | As v1: `localParts`, `isOpenAt`, `isOpenAnyTimeBetween`, `isOpenOnDate`, `zonedTimeToUtc(date, hhmm, tz)` (built on `Intl.DateTimeFormat(...).formatToParts`, no DST tables) · new `todayHoursText(h, tz, now, lang): string` ("auki tänään 11–22" / "open today 11–22", "suljettu tänään" / "closed today") | R3.2, R5.1 |
| `profile.schema.ts` | `businessProfileSchema`, `parseProfile(input) → {ok, profile} \| {ok:false, errors: Record<path,msg>}`, `isComplete(p)` (≥ 1 offering) | R1.1–R1.3, R1.5 |
| `events.ts` | `trimLiigaRows(markdown, from, to): string` (keeps table lines matching `/\| \d+\.\w\w (\d{1,2})\.(\d{1,2})\. \|/` whose date is in the window) · `extractionPrompt(page, text, from, to): string` · `validateExtracted(raw, page, pageText, from, to, now): {events: LocalEvent[]; dropped: number; suspect: boolean}` (rules R2.2–R2.3; converts `{date, time_shown}` with `zonedTimeToUtc(date, time_shown, page.timesIn==="render" ? SCRAPE_RENDER_TZ : "Europe/Helsinki")`) | R2.1–R2.4 |
| `weather.ts` | `toWeatherConditions(metJson, tz): WeatherCondition[]` (3 local days, min air temp, summed precipitation; return only days meeting a threshold) | R2.5 |
| `triggers.ts` | `matchTriggers(p, events, weather, now): Match[]` where `Match = {signalKey, trigger, event?: LocalEvent, weather?: WeatherCondition, publish_at, expires_at}`; sorted by Signal start (weather by 10:00 local of its date) | R3.2 |
| `slots.ts` | `fillSlots(p, matches, existing: {format, dedupe_key, created_at}[], now): Draft[]` — fill order video→post→brief; for each Format take Matches whose `${format}:${signalKey}` is not in `existing`; then Evergreen: offerings with a photo first (for post/video), rotating by least recently used, key `${format}:evergreen:${offering.id}` not used within 7 days; Evergreen `expires_at = now + 7 d` | R3.1, R3.3, R3.4 |
| `offer.ts` | `buildOffer(p, trigger \| null, seedOffering?): Offer` (pick by `PREFERRED_TAGS`, photo first; text = names with `formatPrice` "13,90 €") · `buildCta(p, trigger \| null, event \| null, now, lang): string` (templates below + address + `todayHoursText`) | R5.1 |
| `priceCheck.ts` | `findUnknownPrices(text, offerings): string[]` (v1 regex; normalises `,`→`.`) | R5.6 |
| `filmPlan.ts` | `planFilm(seconds: 30\|60\|90, photos: string[]): Segment[]` — 30 s = `[clip(0) hook, clip(1) offer, photo(zoom) signal, clip(2) offer, end card(5 s)]` = 3 clips + 1 photo + end card... see "Film assembly"; returns segments with `{type:"clip"\|"photo"\|"endcard", clipIndex?, photoPath?, overlay:"hook"\|"offer"\|"signal"\|"cta"\|null, seconds}` | R5.4 |
| `prompts.ts` | `captionPrompt(p, idea, event, lang)`, `briefPrompt(p, idea, event, lang)`, `clipPrompt(p, offering, trigger)`, `musicPrompt(p, seconds)`, `requestedAnglePrompt(description)` (rules below) | R5.2–R5.4 |
| `clients/contextdev.ts` | `scrapeMarkdown(url, apiKey: string \| null): Promise<string>` — `POST https://api.context.dev/v1/web/scrape` body `{"url":url,"formats":{"markdown":true},"sharedParams":{"mainContentOnly":true}}`, `Authorization: Bearer` only if a key is set; returns `json.markdown.data ?? ""` (verified 2026-12-09) | R2.1 |
| `clients/groq.ts` | `chatJson(model, prompt): Promise<unknown>` and `chatText(model, prompt): Promise<string>` — `POST https://api.groq.com/openai/v1/chat/completions`, `response_format: {type:"json_object"}` for JSON, `reasoning_effort: "medium"`; one retry on 429/500 after 20 s (verified 2026-12-09) | R2.1, R5.2–R5.4 |
| `clients/metno.ts` | `fetchForecast(lat, lon, userAgent)` — `GET https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=..&lon=..` (4 decimals) + `User-Agent` | R2.5 |
| `clients/elevenlabs.ts` | `composeMusic(prompt, lengthMs): Promise<Buffer>` — request shape per Task 0.4 (instrumental) | R5.4 |
| `clips/clipGenerator.ts` | `interface ClipGenerator { name: "verda"\|"fal"; health(): Promise<boolean>; start(photo: {url: string; bytes: Buffer; mime: string}, prompt: string, seconds: 5): Promise<string /*job*/>; poll(job): Promise<{done:false}\|{done:true; bytes: Buffer}\|{done:true; error:string}> }` · `getClipGenerator()` reads `CLIP_GENERATOR` (`verda`\|`fal`) | R5.5 |
| `clips/verdaComfy.ts` | ComfyUI over HTTPS (`VERDA_COMFY_URL`, header `Authorization: Bearer VERDA_PROXY_TOKEN`): `health` = `GET /system_stats` 200 · `start` = `POST /upload/image` (multipart field `image`) → `{name}`; load `workflows/wan22_ti2v5b_i2v.api.json`; set node inputs by the ids in `COMFY_NODES` (image name, positive prompt, seed, length frames = 121, width 704, height 1280); `POST /prompt {prompt, client_id}` → `prompt_id` · `poll` = `GET /history/{id}`; when outputs exist, `GET /view?filename=&subfolder=&type=output` | R5.5 |
| `clips/falWan.ts` | `start` = `POST https://queue.fal.run/fal-ai/wan/v2.2-5b/image-to-video` (`Authorization: Key FAL_KEY`, body `{prompt, image_url}`) → keep `status_url`/`response_url` in `provider_job_id` as JSON · `poll` = GET status until `COMPLETED`, then GET response → `video.url` → download. Shapes verified in Task 0.5 | R5.5 |
| `render/overlay.ts` | `postImage(photo: Buffer, lines: {offer, signal?, cta}, brand): Promise<Buffer>` (1080×1350 JPEG: `sharp(photo).resize(1080,1350,{fit:"cover"})`, bottom gradient, text via `sharp({text:{text, fontfile, width, rgba:true}})` composites) · `overlayPng(kind, text, w, h)` (transparent 720×1280 PNG for film segments) · `endCard(p, cta, brand)` (720×1280 PNG). Font: `assets/fonts/BeVietnamPro-Bold.ttf` (OFL; covers Vietnamese and Finnish) | R5.3, R5.4 |
| `render/film.ts` | `assembleFilm(segments, files, music: Buffer, seconds): Promise<Buffer>` using `ffmpeg-static` (commands under "Film assembly") | R5.4 |
| `localContent.repo.ts` | `db()` (service role; throws if missing) · profiles get/upsert/listComplete · `upsertEvents` · `listUpcomingEvents(from,to)` · `existingIdeaKeys(companyId, sinceDays)` · `insertIdeas(drafts)` (`onConflict "company_id,dedupe_key"`, `ignoreDuplicates`) · `insertAssets(rows)` · `updateAsset(id, patch)` · `listAssets(filter)` · `listIdeas(companyId, includeExpired)` (joins assets + event, adds public `url`) · `updateIdea` · `expireIdeas(now)` · `insertScanRun` · `latestScan` · `upload(path, bytes, mime)` · `download(path)` | all |
| `scan.service.ts` | `refreshSignals(p): {events, weather, run}` and `fillToday(companyId)` (steps below) · `runDaily()` (all complete profiles, sequential) | R2, R3 |
| `generate.service.ts` | `processIdea(ideaId)` and `runPendingClips()` (steps below); never throws, errors go to the asset row | R5 |
| `review.service.ts` | `reviewIdea(ideaId, body)` | R6 |
| `localContent.routes.ts` | `localContentRouter` | all |

### `fillToday(companyId)`
1. Load the profile; incomplete → `HttpError(409, "profile_incomplete")`.
2. `repo.expireIdeas(now)`: `proposed` Ready-made/Evergreen Ideas with `expires_at <= now` → `expired` (R3.5).
3. `refreshSignals`: for each `EVENT_PAGES` entry: `scrapeMarkdown` → (`liiga`: `trimLiigaRows`) → `chatJson(MODELS.extract, extractionPrompt)` → `validateExtracted`; record `events_per_page[key]`; warnings `scrape:<key>:<reason>`, `extract:<key>:<reason>`, `event_page_time_suspect:<key>`, `dropped:<key>:<n>`. `upsertEvents`. Forecast → `toWeatherConditions` or warning `weather:<reason>`.
4. Count today's (Company local date) Ready-made + Evergreen Ideas; `free = 6 − count` per Format using `SLOTS`. If 0 → skip to 7.
5. `matchTriggers` → `fillSlots` (only `free` slots) → for each Draft `buildOffer`, `buildCta` (both languages) → `insertIdeas`.
6. Create assets per Format (all `pending`): brief → `brief` × languages; post → `caption` × languages + `post_image` (only if the Offer's first offering has a photo, else the Idea becomes a Brief, R5.9); video → `caption` × languages + `music` + `clip` × (seconds/10) (seq 0..n−1) + `film`.
7. `insertScanRun`; then `void processIdeasSequentially(newIds)`.

### `processIdea(ideaId)` (per asset kind, in this order)
- `brief`, `caption`: `chatText(MODELS.text, prompt)` → trim → `findUnknownPrices`; non-empty → regenerate once → `failed`/`price_mismatch`.
- `post_image`: `download(photo)` → `postImage` → upload `{company}/ideas/{idea}/post.jpg`.
- `music`: `composeMusic(musicPrompt, seconds*1000)` → `music.mp3`.
- `clip`: `getClipGenerator().health()`; false → `waiting_generator`. Else `start` (photo = Offer offerings' photos in rotation) → save job → poll every `CLIP_POLL_MS` up to `CLIP_MAX_WAIT_MS` → upload `clips/{seq}.mp4`.
- `film`: when every `clip` and `music` of the Idea is `ready` → `planFilm` → render overlays → `assembleFilm` → `video.mp4`. Otherwise leave `pending`.
- `runPendingClips()`: for all `waiting_generator` clips (oldest first), if `health()` → process; then any `film` whose inputs are ready. Called by cron every 10 min and by the operator endpoint.

## Film assembly (R5.4)
30 s plan (`planFilm(30)`): 5 s each — ① Clip 0 + overlay `hook` (headline, first 3 s) ② Clip 1 + `offer` ③ photo zoom + `signal` (or a second `offer` for Evergreen/Requested without Signal) ④ Clip 2 + `offer` ⑤ photo zoom + `cta` ⑥ end card 5 s (`cta`, name, address, hours). 60 s and 90 s repeat ①–⑤ with new Clips (6 or 9 Clips), always ending with one end card. Requested Videos default 30 s.
```
# segment from a clip (704x1280 → 720x1280), with overlay PNG for its whole duration
ffmpeg -i clip.mp4 -i ov.png -filter_complex "[0:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=30,setsar=1[v];[v][1:v]overlay=0:0" -t 5 -an -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p seg1.mp4
# segment from a photo with slow zoom
ffmpeg -loop 1 -i photo.jpg -i ov.png -filter_complex "[0:v]scale=1440:-2,zoompan=z='min(zoom+0.0012,1.25)':d=150:s=720x1280:fps=30[v];[v][1:v]overlay=0:0" -t 5 -an -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p seg3.mp4
# end card
ffmpeg -loop 1 -i endcard.png -t 5 -r 30 -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p seg6.mp4
# concat + music, fade out last 2 s
ffmpeg -f concat -safe 0 -i list.txt -i music.mp3 -filter_complex "[1:a]atrim=0:30,afade=t=out:st=28:d=2[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 128k -shortest -movflags +faststart video.mp4
```
Run in a temp dir per Idea; delete it afterwards.

## HTTP endpoints (`localContentRouter`, mounted at `/api`)
| Method + path | Body / query | Responses | Req |
|---|---|---|---|
| `GET /api/local/profile/:companyId` | — | 200 `{success, profile \| null}` | R1.1 |
| `PUT /api/local/profile/:companyId` | `{profile}` | 400 `{errors}` · 404 `company_not_found` · 200 `{success, profile}` | R1.1–R1.4 |
| `POST /api/local/profile/:companyId/photos` | `{offering_id, mime: jpeg\|png\|webp, data_base64, source_url?}` | 400 size > 5 MB or magic bytes ≠ mime · 200 `{success, photo_path, url}` | R1.5 |
| `POST /api/local/scan` | `{company_id}` | 409 `profile_incomplete` · 200 `{success, scan_run}` ("Scan now" = `fillToday`) | R2, R3 |
| `POST /api/local/daily` | header `x-cron-secret` | 401 · 202 `{success}`, then `runDaily()` in the background | R3.1, R7.2 |
| `POST /api/local/generator/run-pending` | header `x-cron-secret` | 401 · 202, then `runPendingClips()` | R5.5, R7.2 |
| `GET /api/local/generator/health` | — | 200 `{success, generator, reachable}` | R5.5 |
| `GET /api/local/signals?company_id=` | — | 200 `{success, events, weather}` (next 14 days; for the Signal picker) | R4.1 |
| `GET /api/local/scans/latest?company_id=` | — | 200 `{success, scan_run \| null}` | R2.6 |
| `GET /api/local/ideas?company_id=&include_expired=` | — | 200 `{success, ideas}` ordered by `publish_at` | R3.6, R6.1 |
| `POST /api/local/ideas/request` | `{company_id, format, description (1–500), event_id?, video_seconds? (30\|60\|90)}` | 400 · 200 `{success, idea}`; Offer from the profile (seeded by offerings named in the description, if any), `origin "requested"`, `dedupe_key null` | R4 |
| `POST /api/local/ideas/:id/review` | `{action: approve\|reject\|edit_text\|publish, asset_id?, text?, published_url?}` | `approve` 409 unless ≥ 1 ready caption or brief · `edit_text` caption/brief 1–600 chars, re-runs `findUnknownPrices` (400 `price_mismatch`) · `publish` 409 unless approved; URL must start `https://` · 200 `{success, idea}` | R6 |
| `POST /api/local/assets/:id/retry` | — | resets to `pending`, `void processIdea` · 200 | R5.8 |

Existing-file edits on `backend`: `src/http/createApp.ts` (`express.json({ limit: "8mb" })`, mount router after line 39), `src/server.ts` (log line `POST /api/local/daily — local content pipeline`), `package.json` (add `sharp`, `ffmpeg-static`; `"test": "tsc && node --test dist/features/localContent/*.test.js"`), `ARCHITECTURE.md` (endpoints + env vars).

Env vars (Render + local `.env`, never committed): `SUPABASE_URL`, `SUPABASE_ANON_KEY` (existing features), `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `CONTEXT_DEV_API_KEY` (optional), `METNO_USER_AGENT`, `ELEVENLABS_API_KEY`, `CLIP_GENERATOR` (`verda`\|`fal`), `VERDA_COMFY_URL`, `VERDA_PROXY_TOKEN`, `FAL_KEY` (fallback), `CRON_SECRET`. SPA (Vercel): `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (new project).

### SPA (`main`)
| File | Interface | Req |
|---|---|---|
| `src/types/localContent.ts` | copy of the backend types | — |
| `src/lib/localContentApi.ts` | `apiUrl` helper (as `topicsApi.ts:3-11`) · `fetchProfile`, `saveProfile`, `uploadOfferingPhoto(companyId, offeringId, file, sourceUrl?)`, `runScan`, `fetchLatestScan`, `fetchSignals`, `fetchIdeas(companyId, includeExpired)`, `requestIdea(body)`, `reviewIdea`, `retryAsset`, `fetchGeneratorHealth` | R1, R4, R6 |
| `src/components/LocalProfileForm.tsx` | as v1, plus "photo source URL" per offering | R1 |
| `src/components/RequestIdeaForm.tsx` | Format radio (Brief/Post/Video), description textarea (500), optional Signal `<select>` from `fetchSignals`, video length (30/60/90) when Video | R4 |
| `src/pages/IdeasPage.tsx` | Route `/ideas`. Company select; "Scan now" + latest scan (events per page, warnings); generator status badge; tabs by status; Ideas grouped by Format with origin badge; Signal line (title, venue, local time, source link, "from public schedule, check before posting"); Offer + Call to Action; Brief text / captions (editable) / post image / film `<video controls>` / clip progress ("waiting for video generator"); Approve / Reject / Retry; after approval Download, Copy, Mark as published, AI-label reminder. Polls every 10 s while anything is pending | R3.6, R5, R6 |

## Prompt rules (`prompts.ts`)
- **All text:** use only the facts given (Signal title, local date/time, venue, Offer text with exact prices, Call to Action text). Never invent prices, discounts, distances or rankings. No team logos. Brand voice tone/do/don't/emoji. Write in the target language. Output only the requested text.
- **Caption:** ≤ 600 characters; first line is the hook; must contain the Offer text and the Call to Action text verbatim.
- **Brief:** sections "Angle", "Offer", "Call to Action", "When to post" (the suggested publish time), "Hashtags" (3–6).
- **Clip:** "Animate this exact photo of <offering name>. Keep the food exactly as photographed. Slow cinematic push-in, gentle steam, warm restaurant light, shallow depth of field. No text, no logos, no people, no new objects." + trigger flavour (pre_game: "a blurred hockey game on a TV far in the background"; cozy_weather: "snow falling outside a window in the background").
- **Music:** "<seconds>-second instrumental background track for a <business_type> with a <tone> brand; modern lo-fi with subtle Vietnamese instrument colour; no vocals; clean ending."
- **Extraction (gpt-oss-20b):** return `{"events":[{"title","date":"YYYY-MM-DD","time_shown":"HH:MM","venue","category":"sports|concerts|festivals|other","url"}]}` for events between `from` and `to`; copy `url` verbatim from a link in the text (Liiga: the Gamecenter link); copy the time exactly as shown (no conversion); Liiga rows: the first team is the home team, include only rows whose home team is `<homeTeam>`.
- **CTA templates:** pre_game fi "Hae ennen ottelua: {address} · {hours}" / en "Grab it before the game: {address} · {hours}"; late_night fi "Iltapalalle keikan jälkeen: …" / en "After the show, come by: …"; cozy_weather fi "Lämmittele luonamme: …" / en "Warm up with us: …"; evergreen/requested fi "Tervetuloa: …" / en "Come by: …".

## Worked example (Phở Tampere, real Liiga data from 2026-12-09)
Daily run on Thu 10.12.2026 05:00. Events kept: Ilves–HPK Tue 15.12 18:30, Ilves–KooKoo Thu 17.12 18:30, Tappara–KalPa Fri 18.12 19:30 (all Nokia Arena), Raskasta Joulua Sat 19.12 (Nokia Arena; if extracted). Forecast: no day ≤ −5 °C or ≥ 2 mm (assumed).
| Slot | Signal | Trigger | Offer | Publish |
|---|---|---|---|---|
| Video 1 | Ilves–HPK 15.12 18:30 | pre_game (Tue open 11–22 ✓) | Pre-game combo 13,90 € | Mon 14.12 18:30 |
| Video 2 | Ilves–KooKoo 17.12 18:30 | pre_game | Pre-game combo 13,90 € | Wed 16.12 18:30 |
| Post 1 | Ilves–HPK | pre_game | Pre-game combo | Mon 14.12 18:30 |
| Post 2 | Ilves–KooKoo | pre_game | Pre-game combo | Wed 16.12 18:30 |
| Brief 1 | Ilves–HPK | pre_game | Pre-game combo | Mon 14.12 18:30 |
| Brief 2 | Ilves–KooKoo | pre_game | Pre-game combo | Wed 16.12 18:30 |
Next morning the same Signals are taken for every Format, so Tappara–KalPa and Raskasta Joulua (late_night if it ends ≥ 21:00 and Sat open until 02 ✓, Offer Phở bò 15,90 €) fill the slots. On a day with no Signals left, Evergreen Ideas (e.g. "Bún chả 14,50 €", "Phở bò 15,90 €") fill all 6.
Example caption (en): "Ilves vs HPK on Tuesday at 18:30 🏒 Fuel up first: Pre-game combo: bánh mì + cà phê sữa đá 13,90 €. Grab it before the game: Esimerkkikatu 5 · open today 11–22"

## Error handling
| Failure | Behaviour | Req |
|---|---|---|
| Profile invalid / company missing | 400 `{errors}` / 404 | R1.2, R1.4 |
| A page fails to scrape or extract | warning, other pages continue; `events_per_page[key]=0` | R2.6 |
| Converted Liiga time outside 12:00–22:00 | drop that page's Events, warning `event_page_time_suspect` | R2.3 |
| Groq 429 (daily quota) | one retry after 20 s, then the asset `failed` with the Groq message | R5.8 |
| Price check fails twice | asset `failed`, `price_mismatch` | R5.6 |
| Clip generator unreachable | clip `waiting_generator`; film waits | R5.5 |
| Clip job error / > 15 min | clip `failed`; Owner retries | R5.8 |
| ffmpeg error | film `failed` with stderr tail | R5.8 |
| No offering photo | Post/Video created as Brief + note | R5.9 |
| Wrong/missing cron secret | 401 | R7.2 |
| Missing secret env var | 500 `{error: "<VAR> is not configured"}` | R7.1 |

## Testing strategy
| Requirement | Proof |
|---|---|
| R1.2, R1.3 | `profile.schema.test.ts` (v1 cases + `photo_source_url`) |
| R2.2, R2.3 | `events.test.ts`: real Liiga rows from research.md §9 (`| 33.ti 15.12. | … Ilves | 11:30 | HPK |…`), extracted `{date:"2026-12-15", time_shown:"11:30"}` with `SCRAPE_RENDER_TZ` → `2026-12-15T16:30:00.000Z`; invented URL → dropped; away game → dropped; time_shown "04:00" → `suspect` |
| R3.2 | `hours.test.ts` (v1 cases with the new hours) + `triggers.test.ts` |
| R3.3, R3.4 | `slots.test.ts`: 2 Matches → Videos 1–2, Posts 1–2, Briefs 1–2 all from those 2 Signals; 0 Matches → 6 Evergreen; second run same day → 0 new; Evergreen offering used 3 days ago → skipped |
| R5.1 | `offer.test.ts`: pre_game picks `pre-game-combo`, text "13,90 €"; CTA contains address and today's hours |
| R5.4 | `filmPlan.test.ts`: 30 → 3 clips, 2 photo segments, end card last, total 30 s; 60 → 6 clips; 90 → 9 clips |
| R5.6 | `priceCheck.test.ts` (v1 cases) |
| Rest | manual demo checklist (tasks.md Task 16) |

## Phase 2 (after the demo, not in this plan's tasks)
Move ComfyUI + Wan 2.2 into a Verda serverless container (scale to zero, per-minute billing, async inference for jobs over 3 minutes) so the 05:00 run generates Clips without a human starting an instance; `VERDA_COMFY_URL` then points at the container endpoint. Ask the City of Tampere / Eventz for an official feed key.

## Rejected alternatives
See ADR-0001 and ADR-0002, plus: Gemini (free tier not allowed for EEA users); AI image editing of food (Verda limited to video, realism risk); one LLM call per page with conversion inside the prompt (times are converted in code instead, so they are testable); in-process scheduler (Render free instances sleep); Render Cron Jobs (minimum $1 per job per month); GitHub Actions schedules (may be delayed or dropped).
