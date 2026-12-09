# Requirements — spa-ui-redesign (2026-12-10)

## Introduction
Before the demo, the SPA (branch `main`) is cut down to three focused screens for the Tampere demo Company (Phở Tampere): the **Dashboard** shows the daily ready-made local content with everything needed to review it, **Content Generator** is where the Owner asks for content manually, and **Brand Profile** shows the company identity and local business profile. The separate "Local ideas" page and the Helsinki/Tampere AI topics cards go away.

**Evergreen decision:** the Dashboard shows Ideas with origin `ready_made` **and** `evergreen`. Both are made by the daily run for the same 6 daily slots (Evergreen fills the slots on quiet days), so hiding Evergreen would leave the Dashboard empty on a day without events. Ideas with origin `requested` appear only on Content Generator. The rule is one constant (`DAILY_ORIGINS` in `DashboardPage.tsx`), so the Owner can drop Evergreen with a one-word edit.

## Requirements

### R1. Navigation
**User story:** As an Owner, I want a short menu with only the screens I use, so that the demo is easy to follow.

1. R1.1 — THE SYSTEM SHALL show these sidebar items in this order: Dashboard (`/dashboard`), Content Generator (`/generator`), Brand Profile (`/brand`), Multilingual (`/multilingual`), Settings (`/settings`).
2. R1.2 — THE SYSTEM SHALL NOT show a "Local ideas" sidebar item.
3. R1.3 — WHEN a user opens `/ideas` (or any unknown path) THE SYSTEM SHALL redirect to `/dashboard`.

### R2. Dashboard — ready-made content
**User story:** As an Owner, I want today's ready-made content on the first screen, so that I can review and post it without hunting for it.

1. R2.1 — THE SYSTEM SHALL show a city picker on the Dashboard whose only option is Tampere.
2. R2.2 — THE SYSTEM SHALL NOT show Helsinki or any other city, and SHALL NOT show the Topics API cards (hottest topic, longest streak, suggested next content, hot trend topics, continue your flow) on the Dashboard.
3. R2.3 — THE SYSTEM SHALL list on the Dashboard only Ideas whose origin is `ready_made` or `evergreen` for the selected Company, grouped by Format (Brief, Post, Video), with the status tabs All / Proposed / Approved / Rejected / Published / Expired (default Proposed).
4. R2.4 — THE SYSTEM SHALL show for each Dashboard Idea everything the former Local ideas page showed: Format, origin, status and Trigger chips; Signal (Event with source link and disclaimer, or weather line); Offer; Call to Action; editable Brief and captions with Save and Copy; post image; Clip statuses; film player with Download; Retry for failed assets; Approve / Reject for proposed Ideas; published URL and Mark as published for approved Ideas.
5. R2.5 — THE SYSTEM SHALL show on the Dashboard the Scan now action, the last scan summary (time, Ideas created, Events per page, warnings) and the generator health chip.
6. R2.6 — WHILE any listed Dashboard Idea has an asset in status `pending` or `waiting_generator` THE SYSTEM SHALL refresh the list every 10 seconds.
7. R2.7 — THE SYSTEM SHALL NOT offer the "Request idea" form on the Dashboard; it SHALL offer a link to Content Generator instead.

### R3. Content Generator — manual generation
**User story:** As an Owner, I want one place to make content on request, so that I can promote something specific.

1. R3.1 — THE SYSTEM SHALL show the Request an idea form (Format, description 1–500 characters, optional Signal, Video length 30/60/90 s) on Content Generator, open without an extra click.
2. R3.2 — WHEN the Owner submits the form successfully THE SYSTEM SHALL add the new Idea to the Content Generator list and switch that list to the Proposed tab.
3. R3.3 — THE SYSTEM SHALL list on Content Generator only Ideas whose origin is `requested`, with the same per-Idea content and review actions as R2.4 and the same refresh rule as R2.6.
4. R3.4 — THE SYSTEM SHALL keep the existing free-form copy generator (industry, audience, geo, language, content type, prompt, Generate) on Content Generator, working as before.
5. R3.5 — THE SYSTEM SHALL NOT show Scan now or the scan summary on Content Generator.

### R4. Brand Profile
**User story:** As an Owner, I want to see my business profile in one place, so that I know what every Idea is built from.

1. R4.1 — THE SYSTEM SHALL show on Brand Profile the company identity card and the Local content profile form (location, hours, offerings with photos, brand voice, audience, languages) with its existing load and save behaviour.
2. R4.2 — THE SYSTEM SHALL describe Brand Profile, in its subtitle, as the company identity plus the local business profile that every Idea uses.

### R5. Copy and languages
1. R5.1 — THE SYSTEM SHALL provide every new or changed UI string in both English (`en.json`) and Finnish (`fi.json`), and both files SHALL have the same set of keys.
2. R5.2 — THE SYSTEM SHALL NOT keep UI strings that refer to the removed Local ideas page or to Helsinki on the Dashboard.

## Non-goals
- Any backend change (Express `backend` branch, `/api/local/*`, Supabase). The origin filter runs in the browser.
- Making the company identity card save to the `companies` row (its Save/Discard buttons stay as they are today).
- Changing Multilingual or Settings pages, the Onboarding tour, or CSS (unused `.topic-*` styles may stay).
- Removing Helsinki from sample copy outside the Dashboard (generator samples, Multilingual samples, placeholders).
- New tests or a test runner (the SPA has none; `npm run build` is the gate).
