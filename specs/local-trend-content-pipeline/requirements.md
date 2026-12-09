# Requirements — local-trend-content-pipeline (v2, 2026-12-09)

> v2 replaces v1 (kept in `v1/`). It records the decisions of the grilling session on 2026-12-09. Domain terms are defined in `GLOSSARY.md` at the repo root (Company, Business Profile, Owner, Signal, Event, Weather Condition, Trigger, Idea, Ready-made Idea, Evergreen Idea, Requested Idea, Format, Brief, Post, Video, Asset, Clip, Offer, Call to Action). Decisions with lasting consequences are in `docs/adr/`.

## Introduction
GEO must run as a **working demo on 2026-12-10**. The demo **Company** is a fictional Vietnamese restaurant, **Phở Tampere**, near Nokia Arena in Tampere. Every morning GEO prepares **6 Ready-made Ideas** (2 **Briefs**, 2 **Posts**, 2 **Videos**) from what is happening nearby: Liiga home games, concerts, cold or rainy days. On quiet days it fills the slots with **Evergreen Ideas**. The **Owner** can also ask for **Requested Ideas** at any time. Every **Idea** sells something specific (an **Offer** with real prices) and tells the viewer what to do (a **Call to Action** with the real address and opening hours). Nothing is published automatically.

Free or already-paid services only: context.dev (free scrape), Groq (free tier), MET Norway (free), Supabase Cloud (free), Render (existing), Verda (existing credits), ElevenLabs (existing credits). fal.ai (paid, about $0.15 per Clip) is only a fallback.

Constants (see design.md): look-ahead 14 days · 6 Ready-made Ideas per Company per day (2 per Format) · daily run 05:00 Europe/Helsinki · Video 30 s by default, 60 or 90 s on request · cold ≤ −5 °C min, rain ≥ 2 mm per day · Evergreen and unreviewed Ready-made Ideas expire after 7 days.

## Requirements

### R1. Business Profile
**User story:** As an Owner, I want to describe my Company once, so that every Idea uses real facts.

1. R1.1 — THE SYSTEM SHALL store one Business Profile per Company with: business type, street address, postal code, city, ISO country code, latitude, longitude, IANA timezone, weekly opening hours (closing after midnight allowed), offerings (id, name, category, price in EUR, tags, optional photo with optional photo source URL), brand voice (tone words, do list, don't list, emoji yes/no), target audience segments, and content languages (subset of `fi`, `en`).
2. R1.2 — IF the Owner saves a Business Profile with a missing or out-of-range latitude/longitude, a missing city, an invalid timezone, or no content language THEN THE SYSTEM SHALL reject the save and name each invalid field.
3. R1.3 — THE SYSTEM SHALL accept a Business Profile for a business type other than `restaurant` without a schema change.
4. R1.4 — WHEN a Business Profile is saved THE SYSTEM SHALL leave the Company's `companies` row unchanged.
5. R1.5 — WHERE an offering photo comes from a stock library THE SYSTEM SHALL store its source URL with the photo.

### R2. Signals
**User story:** As an Owner, I want GEO to know what is happening near my Company, so that Ideas are timely and true.

1. R2.1 — WHEN the daily run or a "Scan now" runs THE SYSTEM SHALL scrape each page in the fixed event page list (design.md `EVENT_PAGES`) with context.dev and extract Events in the next 14 days with Groq `openai/gpt-oss-20b`.
2. R2.2 — THE SYSTEM SHALL keep an extracted Event only if its link appears literally in the scraped text of the page it came from, its local date appears in that text, and its start lies between now and now + 14 days. For Liiga pages it SHALL keep only games whose home team is Ilves or Tappara.
3. R2.3 — THE SYSTEM SHALL convert start times from the page's rendered time zone (design.md `SCRAPE_RENDER_TZ`) to UTC, and IF a Liiga home game's converted local start is before 12:00 or after 22:00 THEN THE SYSTEM SHALL drop all Events from that page and record the warning `event_page_time_suspect`.
4. R2.4 — THE SYSTEM SHALL store each Event with page key, link, title, category, start (UTC), end or null, venue, and fetched time, and SHALL upsert on (page key, link) without duplicates.
5. R2.5 — WHEN the daily run or a "Scan now" runs THE SYSTEM SHALL fetch a 3-day forecast for the Business Profile coordinates from MET Norway and derive Weather Conditions (min ≤ −5 °C or precipitation ≥ 2 mm in a local day).
6. R2.6 — IF scraping, extraction or the forecast fails for any page or source THEN THE SYSTEM SHALL continue with what it has, record a warning per failure (and the number of Events kept per page), and show the warnings to the Owner.
7. R2.7 — THE SYSTEM SHALL NOT read tapahtumat.tampere.fi, call `liiga.fi/api/*`, crawl, or use the AI-generated Topics output as a source of Events.

### R3. Ready-made Ideas
**User story:** As an Owner, I want 6 ready Ideas waiting every morning, so that I always have something to post.

1. R3.1 — WHEN the daily run executes (05:00 Europe/Helsinki, triggered by Supabase `pg_cron`) THE SYSTEM SHALL create, for every Company with a complete Business Profile, up to 6 new Ready-made Ideas: 2 Briefs, 2 Posts and 2 Videos.
2. R3.2 — THE SYSTEM SHALL turn Signals into Ideas only through these Triggers, each only when the Company is open in the stated window (Company timezone):
   - `pre_game`: a sports Event; open at any time in [start − 2 h, start]; suggested publish time = start − 24 h (or now + 1 h if past).
   - `late_night`: a concert or festival Event ending (or start + 3 h if no end) at or after 21:00; open at end + 30 min; publish = start − 6 h (or now + 1 h).
   - `cozy_weather`: a Weather Condition day the Company is open; publish = 10:00 local that day (or now + 1 h).
3. R3.3 — THE SYSTEM SHALL fill the 6 slots in this order: Signals ranked by start (soonest first; Weather Conditions by date) fill Videos first, then Posts, then Briefs; a Signal MAY feed Ideas of different Formats but never two Ideas of the same Format; remaining slots SHALL be filled with Evergreen Ideas.
4. R3.4 — THE SYSTEM SHALL NOT create a second Ready-made Idea with the same (Company, Format, Signal), or the same (Company, Format, offering) Evergreen Idea within 7 days.
5. R3.5 — WHEN an unreviewed Ready-made Idea's Signal has passed (Event start, or the end of the Weather Condition day), or 7 days after an Evergreen Idea was made, THE SYSTEM SHALL mark it `expired` and hide it from the default list. Approved and published Ideas SHALL never expire.
6. R3.6 — THE SYSTEM SHALL show for each Idea its Format, its origin (Ready-made / Evergreen / Requested), its Signal (Event title, venue, local start, source link marked "from public schedule, check before posting"; or the weather values), its Offer and its Call to Action.

### R4. Requested Ideas
**User story:** As an Owner, I want to ask for an Idea myself, so that I can promote something specific.

1. R4.1 — WHEN the Owner submits a Format, a description (1–500 characters) and optionally one stored Signal THE SYSTEM SHALL create a Requested Idea and generate the same Assets as for that Format.
2. R4.2 — WHERE the Format is Video THE SYSTEM SHALL let the Owner choose a length of 30, 60 or 90 seconds (default 30).
3. R4.3 — THE SYSTEM SHALL NOT limit the number of Requested Ideas per day.

### R5. Assets and marketing rules
**User story:** As an Owner, I want each Idea ready to post and built to sell.

1. R5.1 — THE SYSTEM SHALL give every Idea an Offer (one or two offerings from the Business Profile, with their real prices, or a deal built from them) and a Call to Action (what to do, the address, today's opening hours) before generating Assets.
2. R5.2 — Brief: THE SYSTEM SHALL generate one Brief text per content language with: angle, Offer, Call to Action, suggested publish time, and suggested hashtags.
3. R5.3 — Post: THE SYSTEM SHALL generate one caption per content language (≤ 600 characters, brand voice, naming the Signal if any, the Offer and the Call to Action) and one 1080×1350 image made from the offering's real photo with a branded text overlay (Offer and price, Signal line if any, Call to Action). It SHALL NOT alter the food with AI.
4. R5.4 — Video: THE SYSTEM SHALL generate one caption per content language and one 9:16 film (720×1280) of the chosen length, structured hook (0–3 s) → Offer and Signal → end card (last 5 s: Call to Action, name, address, opening hours). A 30 s film SHALL contain 3 AI Clips generated from offering photos and 2 photo segments with a slow zoom, with text overlays, and a 30 s instrumental ElevenLabs track faded out over the last 2 s. 60 and 90 s films repeat the clip/photo pattern (6 or 9 Clips).
5. R5.5 — THE SYSTEM SHALL generate Clips through one clip generator interface whose implementation is chosen by configuration: `verda` (Wan 2.2 TI2V-5B in ComfyUI on a Verda GPU) or `fal` (the same model on fal.ai). IF the configured generator is unreachable THEN THE SYSTEM SHALL keep the Clip `waiting_generator` and assemble the film once all Clips are ready.
6. R5.6 — IF a generated caption or Brief contains a euro amount that is not the price of an offering in the Business Profile THEN THE SYSTEM SHALL regenerate it once and, if it fails again, mark that Asset `failed` with `price_mismatch`.
7. R5.7 — THE SYSTEM SHALL record provider, model and estimated cost (USD) for every generated Asset.
8. R5.8 — IF generating an Asset fails THEN THE SYSTEM SHALL mark only that Asset `failed` with the error and let the Owner retry it.
9. R5.9 — IF no offering has a photo THEN THE SYSTEM SHALL create Posts and Videos as Briefs instead and show "add a product photo to enable visuals".

### R6. Review and publish
1. R6.1 — THE SYSTEM SHALL list Ideas grouped by status (`proposed`, `approved`, `rejected`, `published`; `expired` behind a filter) and by Format.
2. R6.2 — WHEN the Owner edits a caption or Brief, approves, rejects or retries THE SYSTEM SHALL save it and show the new state without a page reload.
3. R6.3 — THE SYSTEM SHALL offer download, copy and "mark as published" only for approved Ideas, and SHALL store the publish time and an optional post URL.
4. R6.4 — WHILE an approved Idea contains an AI-generated Clip or music THE SYSTEM SHALL remind the Owner to apply the platform's AI-content label.

### R7. Security, cost and localisation
1. R7.1 — THE SYSTEM SHALL keep every secret (Supabase service role, Groq, context.dev, ElevenLabs, Verda proxy token, fal, cron secret) on the backend. None SHALL appear in a `VITE_*` variable or the browser bundle.
2. R7.2 — THE SYSTEM SHALL accept the daily-run and generator-operator endpoints only with the correct `x-cron-secret` header.
3. R7.3 — THE SYSTEM SHALL perform every read and write of pipeline data through the backend API. The browser SHALL have no direct access to the new tables.
4. R7.4 — THE SYSTEM SHALL provide every new UI string in English and Finnish.

## Non-goals
- Automatic publishing to any platform. Voiceover. Geocoding (the Owner enters coordinates). Multi-location Companies.
- Any second event source, web search, crawling, PredictHQ, the city calendar, Google Trends or social trend data.
- AI image editing of food (Qwen-Image-Edit, FLUX) and text-to-video food.
- Login/auth (open question Q7). Per-Company budgets. Post analytics.
- Changing the existing Content Generator, Dashboard or Topics features.
- Verda serverless containers (phase 2 after the demo; see design.md).

## Open questions (do not guess; settle or accept for the demo)
- Q1. Terms of liiga.fi, nokiaarena.fi and tampere-talo.fi for automated reading of their schedule pages: unchecked. Accepted for the demo; check before production.
- Q2. context.dev's rendering time zone: observed US Eastern on 2026-12-09. If context.dev offers a time-zone or location setting, use Europe/Helsinki instead (Task 0).
- Q3. Groq free tier for users in the EEA: no EEA restriction found, terms not read in full.
- Q4. ElevenLabs plan: commercial use of Music output needs Starter or higher. Confirm the plan behind the credits (Task 0).
- Q5. AI-content disclosure (EU AI Act Art. 50) and platform AI labels: legal check before production. v1 mitigation: R6.4.
- Q6. Team names (Tappara, Ilves) in promotions may suggest sponsorship: text only, never logos.
- Q7. No authentication on the SPA or backend. Acceptable for the demo only.
- Q8. Render free instances sleep after 15 minutes: the daily `pg_net` call waits up to 120 s for the backend to wake. If it still misses, run "Scan now".
