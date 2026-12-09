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

Expect `geo-daily` and `geo-run-pending`.

### 3. Video generator

`GET /api/local/generator/health` currently reports `generator: verda`, `reachable: false` (instance deleted).

For the demo either:

- Start Verda + Caddy + cloudflared again, set `VERDA_COMFY_URL` / `VERDA_PROXY_TOKEN` on Render, or
- Set Render `CLIP_GENERATOR=fal` and `FAL_KEY=…` (no `FAL_KEY` in local `.env` yet).

Briefs / captions / post images / music still work without Verda; **film** waits on clips.

## Rehearsal checklist

1. SPA company picker shows **Phở Tampere**.
2. Brand Profile → Local content profile loads seed offerings.
3. Upload offering photos (with stock source URLs where needed) for at least the combo / bánh mì / phở used in visuals.
4. Ideas → **Scan now** → ~6 ready-made ideas; events-per-page shows Liiga / Nokia Arena / Tampere-talo.
5. Trigger `run-pending` (cron or Render curl with `x-cron-secret`) until videos are `ready` if generator is up.
6. Requested idea: “promote our bún chả lunch” (Post, no signal).
7. Approve → copy/download → mark published; AI-label reminder visible.
8. Second Scan now same day → 0 new ideas.
9. Finnish UI: switch language, no leftover English on Ideas/Brand local strings.
10. SPA secret check: `rg -nE 'GROQ|ELEVENLABS|SERVICE_ROLE|FAL_KEY|VERDA|CRON_SECRET' src dist` → no matches.

## Smoke (after SQL + Vercel fix)

```bash
curl -s https://startuphackathon-p5nz.onrender.com/health
curl -s https://startuphackathon-p5nz.onrender.com/api/local/generator/health
# ideas should be 200 with a real company_id from seed, not 500
```
