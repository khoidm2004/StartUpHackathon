# Task 16 — Demo rehearsal (Phở Tampere)

## Deployed URLs

| Piece | URL / branch |
|-------|----------------|
| SPA (Vercel) | `https://start-up-hackathon.vercel.app` ← merge `main` / PR #15 |
| API (Render) | `https://startuphackathon-p5nz.onrender.com` ← branch **`backend`** |
| Backend Supabase (from local `.env`) | `vwlyfylaamnxelwmbhxk.supabase.co` |

## Blockers found after SPA merge (fix these first)

### 1. Vercel env still wrong

Live SPA bundle still contains:

- `VITE_API_BASE_URL` → **`https://startuphackathon-1.onrender.com`** (dead)
- `VITE_SUPABASE_URL` → **`iusjoytdbbsywvelfvoz.supabase.co`** (different project than backend `.env`)

In Vercel → Project → Settings → Environment Variables (Production), set:

```text
VITE_API_BASE_URL=https://startuphackathon-p5nz.onrender.com
VITE_SUPABASE_URL=https://vwlyfylaamnxelwmbhxk.supabase.co
VITE_SUPABASE_ANON_KEY=<same anon/publishable key as backend .env>
```

Then **Redeploy** (env vars are baked in at build time).

Confirm in a new deploy’s JS bundle that `startuphackathon-p5nz` appears and `startuphackathon-1` does not.

### 2. Supabase SQL (once, in the **backend** project SQL editor)

Run in order against `vwlyfylaamnxelwmbhxk`:

1. `sql/2026-12-10_supabase_setup.sql` (on branch `backend`)
2. `sql/2026-12-10_seed_pho_tampere.sql`
3. Cron — generate locally (do **not** commit the filled file):

```bash
cd .claude/worktrees/local-content-backend   # or checkout backend
BACKEND_URL=https://startuphackathon-p5nz.onrender.com node --env-file=.env scripts/fill-cron-sql.mjs
```

Paste `sql/2026-12-10_cron.filled.sql` into the SQL editor, then:

```sql
select jobname, schedule from cron.job;
```

Expect `geo-daily` only.

## Rehearsal checklist

1. SPA company picker shows **Phở Tampere**.
2. After the 03:00 UTC run, the Dashboard shows **Top events in Tampere** (≤ 5) and the newest 3 Posts and 3 Video Ideas.
3. Content Generator: Post, Finnish, “promote our bún chả lunch” → one Finnish caption naming Phở Tampere.
4. Content Generator: Video Idea, English, with a Top Event → sections Hook … Length (15–60 s).
5. A fourth request from the same IP on the same day → 429 message with the reset time.
6. Approve → copy → mark published; AI-label reminder visible.
7. Finnish UI: switch language, no leftover English on Dashboard / Generator / Brand strings.
8. SPA secret check: `rg -nE 'GROQ|SERVICE_ROLE|CRON_SECRET' src dist` in `frontend/` → no matches.

## Smoke (after SQL + Vercel fix)

```bash
curl -s https://startuphackathon-p5nz.onrender.com/health
# ideas should be 200 with a real company_id from seed, not 500
```
