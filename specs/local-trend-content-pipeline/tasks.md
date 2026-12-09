# Tasks — local-trend-content-pipeline (v2, 2026-12-09)

> Plan for the implementation task. Demo: **2026-12-10**. Read `requirements.md`, `design.md`, `GLOSSARY.md`, `docs/adr/` first. v1 plan is in `v1/tasks.md` (superseded).

## Context (verified 2026-12-09)
- Two code lines in one repo: `main` = Vite + React SPA (Vercel); `backend` = Express 5 + Supabase API (Render; `npm start` → `node dist/server.js`; layout `src/features/<name>/`; routers mounted in `src/http/createApp.ts:34-39`; `express.json()` at `:32`; `zod` installed; `test` script is a stub; pnpm lockfile per `packageManager`, `package-lock.json` also present).
- The old self-hosted Supabase is disconnected. A new free Supabase Cloud project replaces it. Existing tables to recreate: `companies` (`id, company_name, industries[], hq_location, business_operating_locations[], description, created_at`; read by the SPA with the anon key, `src/stores/companyStore.ts:28-31`) and `topics` (`rank, city, title, category, trend_score, streak_days, description`; written/read by the backend with the anon key, `backend:src/features/topics/topics.service.ts:50-81`).
- Tested today (research.md §9): context.dev keyless Scrape of the two Liiga pages and Nokia Arena's list works in 2–3 s; Groq `openai/gpt-oss-20b` extracted all 3 known home games with correct Helsinki times (once told the page shows US Eastern time) in 2 s and 4,062 tokens. Groq free limits on this key: 1,000 requests/day, 8,000 tokens/minute, 200,000 tokens/day for gpt-oss-120b.

## Stop rules
- If a Task 0 gate fails, stop and report. Do not swap vendors or models yourself. Exception decided by the Owner: if Task 0.6 (Verda) does not produce a usable Clip by **00:00 (Europe/Helsinki) on 2026-12-10**, set `CLIP_GENERATOR=fal` and continue.
- Backend work on branch `feat/local-content-backend` from `backend`; SPA work on `feat/local-content-ui` from `main`. Never merge the two code lines.

---

- [ ] 0. Gates and setup (the Owner does these; record each answer here)
  - 0.1 Supabase: create a free Supabase Cloud project. Record `SUPABASE_URL`, anon key, service-role key. In the SQL editor run `select * from pg_available_extensions where name in ('pg_cron','pg_net');` → both listed.
  - 0.2 Keys: create a **new** Groq API key (the one pasted in chat on 2026-12-09 must be revoked). Confirm the ElevenLabs plan behind the credits is Starter or higher (commercial use of Music output). Choose a random `CRON_SECRET` (32+ chars).
  - 0.3 Event pages: open each `EVENT_PAGES` URL in a browser and confirm it lists upcoming events; record the Tampere-talo events-list URL. Run `curl -s -X POST https://api.context.dev/v1/web/scrape -H 'Content-Type: application/json' -d '{"url":"<url>","formats":{"markdown":true},"sharedParams":{"mainContentOnly":true}}'` for each. For `nokia-arena` and `tampere-talo`, compare one event's time with the venue site in a browser: if it matches local time keep `timesIn: "local"`, else `"render"`. Check context.dev's docs for a time-zone/location option for Scrape; if one exists, record it and set `SCRAPE_RENDER_TZ = "Europe/Helsinki"` with that option.
  - 0.4 ElevenLabs Music: from the ElevenLabs API reference record the music endpoint, model id, request fields (prompt, length in ms, instrumental) and response type. Make one 30 s test track with `curl`.
  - 0.5 fal (fallback only): from fal's docs for `fal-ai/wan/v2.2-5b/image-to-video` record the queue submit/status/result shapes and input fields (`image_url`, `prompt`, frames/resolution). Create a key only if 0.6 fails.
  - 0.6 Verda (cutoff 00:00): create an on-demand **RTX PRO 6000 (96 GB)** instance with a storage volume. Install ComfyUI; load its built-in **Wan 2.2 TI2V-5B** video template and download the model files it names (diffusion model, VAE, text encoder) to the volume. Generate one test Clip from a food photo at 704×1280 in the UI (record time per Clip). Export the workflow with "Save (API format)" → `backend:workflows/wan22_ti2v5b_i2v.api.json`; record the node ids for image, positive prompt, seed, length, width, height as `COMFY_NODES`. Put a token check in front of ComfyUI (e.g. Caddy on :8080: `@ok header Authorization "Bearer {$TOKEN}"` → `reverse_proxy 127.0.0.1:8188`, else `respond 401`) and expose it with `cloudflared tunnel --url http://localhost:8080`; record the `https://…trycloudflare.com` URL as `VERDA_COMFY_URL` and the token as `VERDA_PROXY_TOKEN`. **Delete the instance after each session (keep the volume)** — a stopped instance still bills.
  - 0.7 Photos: download 5–6 stock photos from Unsplash or Pexels for the demo offerings (phở bò, bánh mì / pre-game combo, bún chả, gỏi cuốn, cà phê sữa đá); record each photo page URL.
  - Done when: 0.1–0.7 recorded (0.5 only as a fallback).
  - Requirements: R2.1, R5.4, R5.5, R7.1

### Backend (branch `feat/local-content-backend` from `backend`; install with the repo's package manager)

- [ ] 1. SQL files
  - Files: new `sql/2026-12-10_supabase_setup.sql`, `sql/2026-12-10_cron.sql`, `sql/2026-12-10_seed_pho_tampere.sql` — exactly as design.md "Database" (seed with the design.md demo profile, `photo_path` null).
  - Done when: the Owner ran setup + seed in the SQL editor; `set role anon; select * from public.content_ideas;` returns no data (`reset role;`); the SPA (pointed at the new project) lists "Phở Tampere" in its company picker.
  - Requirements: R1.1, R1.4, R7.3

- [x] 2. Dependencies, types, config, font
  - Files: `package.json` (add `sharp`, `ffmpeg-static`; `"test": "tsc && node --test dist/features/localContent/*.test.js"`); new `src/features/localContent/localContent.types.ts`, `localContent.config.ts` (design.md, with Task 0 values); new `assets/fonts/BeVietnamPro-Bold.ttf` (OFL, from Google Fonts) and `assets/fonts/OFL.txt`.
  - Done when: `npm run build` passes.
  - Requirements: R1.1

- [x] 3. `hours.ts` + tests — design.md row; v1 test cases adapted to the Phở Tampere hours (Fri 11:00–02:00, Sun 12:00–21:00), plus `todayHoursText` cases ("auki tänään 11–22", "open today 11–02", closed day → "suljettu tänään" / "closed today").
  - Requirements: R3.2, R5.1

- [x] 4. `profile.schema.ts` + tests — v1 rules plus `photo_source_url` (`null` or a string starting `https://`). Cases: demo profile ok; `lat 91` → `lat`; `languages []` → `languages`; `photo_source_url "ftp://x"` → `offerings.0.photo_source_url`; a `salon` profile ok.
  - Requirements: R1.1–R1.3, R1.5

- [x] 5. `events.ts` + tests
  - Do: `trimLiigaRows`, `extractionPrompt`, `validateExtracted` per design.md and R2.2–R2.3. Validation: url string present in `pageText`; for Liiga, first team = `homeTeam` (check the row text containing the url); `date` matches `/^\d{4}-\d{2}-\d{2}$/`; local date text present in `pageText` in `D.M.` form (e.g. `15.12.`) for Liiga; start in [now, now+14 d]; category mapped; suspect if any converted Liiga local hour < 12 or > 22.
  - Tests (from research.md §9 rows): Ilves row 15.12 `11:30` → `2026-12-15T16:30:00.000Z`; row 17.12 `11:30` → `2026-12-17T16:30:00.000Z`; Tappara page row 18.12 `12:30` → `2026-12-18T17:30:00.000Z`; an away row (KooKoo first) → dropped; invented url → dropped; `time_shown "04:00"` → `suspect: true`; date 2027-01-30 with now 2026-12-10 → dropped.
  - Requirements: R2.1–R2.4

- [x] 6. `weather.ts`, `triggers.ts`, `slots.ts`, `offer.ts`, `priceCheck.ts`, `filmPlan.ts` + tests — design.md rows and "Testing strategy" cases. `slots.test.ts` must include: 2 Matches → 6 Ideas from 2 Signals (video, post, brief each), 0 Matches → 6 Evergreen (post/video use offerings with photos), second run same local day → 0, Evergreen key used 3 days ago → skipped, 8 days ago → allowed.
  - Done when: `npm test` passes all test files.
  - Requirements: R2.5, R3.2–R3.4, R5.1, R5.4, R5.6

- [x] 7. Clients: `clients/contextdev.ts`, `clients/groq.ts`, `clients/metno.ts`, `clients/elevenlabs.ts` — design.md; global `fetch`, no SDKs; non-2xx → `Error("<vendor> <status>: <first 300 chars>")`. ElevenLabs shape from 0.4.
  - Done when: `npm run build` passes; a local script call of `scrapeMarkdown` + `chatJson` on `liiga-ilves` returns the known games.
  - Requirements: R2.1, R2.5, R5.4

- [x] 8. Clip generators: `clips/clipGenerator.ts`, `clips/verdaComfy.ts`, `clips/falWan.ts` — design.md; ComfyUI node ids from 0.6 (`COMFY_NODES` in config); multipart upload with `FormData` + `Blob` (Node ≥ 18).
  - Done when: with Verda up, a local call turns one demo photo into an MP4 (or with `CLIP_GENERATOR=fal`).
  - Requirements: R5.5

- [x] 9. Rendering: `render/overlay.ts`, `render/film.ts` — design.md "Film assembly" commands via `ffmpeg-static` (`execFile`, temp dir per Idea, cleaned up).
  - Done when: a local script builds a 30 s 720×1280 MP4 from 3 sample clips, 2 photos, an end card and a music file; `ffprobe` (via ffmpeg-static's sibling or `ffmpeg -i`) shows ~30 s, h264 + aac.
  - Requirements: R5.3, R5.4

- [x] 10. Repo and services: `localContent.repo.ts`, `scan.service.ts` (`refreshSignals`, `fillToday`, `runDaily`), `generate.service.ts` (`processIdea`, `runPendingClips`), `review.service.ts` — design.md step lists exactly; warning strings as in design.md.
  - Requirements: R2, R3, R5, R6

- [x] 11. Router and wiring: `localContent.routes.ts` (all design.md endpoints; `x-cron-secret` check with constant-time compare), `src/http/createApp.ts` (`8mb` JSON limit, mount), `src/server.ts` (log line), `ARCHITECTURE.md` (endpoints, env vars).
  - Done when: `npm run build` and `npm test` pass; locally `POST /api/local/daily` without the header → 401; with it → 202 and new rows in `content_ideas`.
  - Requirements: R1–R7

- [x] 12. Deploy backend: Render env vars per design.md; deploy the branch; run `sql/2026-12-10_cron.sql` with the Render URL and `CRON_SECRET`. Check `select * from cron.job;` lists `geo-daily` and `geo-run-pending`.
  - Requirements: R3.1, R7.1, R7.2

### SPA (branch `feat/local-content-ui` from `main`)

- [x] 13. Types + API module — `src/types/localContent.ts`, `src/lib/localContentApi.ts` per design.md.
  - Requirements: R1, R4, R6, R7.3

- [x] 14. Business Profile form — `src/components/LocalProfileForm.tsx` on `src/pages/BrandProfilePage.tsx` (as v1 Task 15, plus photo source URL); en/fi keys `pages.brand.local.*`.
  - Requirements: R1, R7.4

- [x] 15. Ideas page + Requested Idea form — `src/pages/IdeasPage.tsx`, `src/components/RequestIdeaForm.tsx`; route `/ideas` in `src/App.tsx` (before the `*` route); nav item in `src/components/layout/Sidebar.tsx` (`nav.ideas`); en/fi keys `pages.ideas.*`. Point Vercel env vars at the new Supabase project and the Render API.
  - Done when: `npm run build` passes (AGENTS.md command).
  - Requirements: R3.6, R4, R5, R6, R7.4

### Tonight and demo

- [ ] 16. Pre-generate and rehearse (with Verda up, or `CLIP_GENERATOR=fal` after 00:00)
  - Upload the 0.7 photos in the Business Profile form (with source URLs). Press "Scan now" → 6 Ready-made Ideas. Call `POST /api/local/generator/run-pending` until both Videos are `ready`. Delete the Verda instance afterwards.
  - Checklist: (a) Events per page shown, all 3 known home games present with 18:30/18:30/19:30 (R2); (b) 2 Briefs, 2 Posts, 2 Videos, each with Offer + Call to Action and correct prices (R3, R5.1, R5.6); (c) Post image shows the real photo unaltered with overlay (R5.3); (d) Video 30 s, hook → offer → end card, music fades out (R5.4); (e) a Requested Post "promote our bún chả lunch" with no Signal works (R4); (f) approve → download/copy/mark published; AI reminder visible (R6); (g) Finnish UI has no English strings (R7.4); (h) second "Scan now" the same day → 0 new Ideas (R3.4); (i) `grep -rnE "GROQ|ELEVENLABS|SERVICE_ROLE|FAL_KEY|VERDA|CRON_SECRET" src dist` in the SPA → no matches (R7.1).
  - Requirements: all

## Must not
- No secret in the SPA, a `VITE_*` variable or any committed file. Do not commit the Groq key pasted in chat; it must be revoked.
- Do not read tapahtumat.tampere.fi, call `liiga.fi/api/*`, crawl, or add a second event source. Do not use Topics output as Events.
- Do not edit food photos with AI; Clips animate the real photo only.
- Do not auto-publish. Do not change existing features (`finland`, `content`, `topics`, `suggestions`, `companies` code) or `DashboardPage`, `ContentGeneratorPage`, `companyStore`.
- Do not add npm dependencies beyond `sharp` and `ffmpeg-static`.
- Do not leave a Verda instance running or stopped after a session; delete it (keep the volume).
- Do not change thresholds to make a test pass.

## Verify
- SPA: `npm run build` (AGENTS.md). Pass = exit 0.
- Backend: `npm run build` then `npm test`. Pass = exit 0, `ℹ fail 0`, test files `hours`, `profile.schema`, `events`, `weather`, `triggers`, `slots`, `offer`, `priceCheck`, `filmPlan` all reported.
- Secret checks: SPA grep in Task 16(i); backend `git grep -nE "(GROQ_API_KEY|SERVICE_ROLE_KEY|ELEVENLABS_API_KEY|FAL_KEY|VERDA_PROXY_TOKEN|CRON_SECRET)\s*=\s*\S"` → no matches.
- AGENTS.md lists no backend or test commands; adding them needs the Owner's approval.
