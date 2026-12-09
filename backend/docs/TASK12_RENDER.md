# Task 12 — Deploy backend on Render

Deploy branch: **`main`**, root directory **`backend`** (monorepo; the old `backend` branch was merged into `backend/`)  
Blueprint: `render.yaml` at the repo root

**Current production URL:** `https://startuphackathon-p5nz.onrender.com`  
**Old URL (dead):** `https://startuphackathon-1.onrender.com`

SPA must set Vercel **`VITE_API_BASE_URL=https://startuphackathon-p5nz.onrender.com`** and redeploy (see `docs/TASK16_DEMO.md`).

Health (verified): `/health` → `{"status":"ok"}`. Local routes are mounted when this branch is deployed.

## 1. Create / update the Web Service

1. Open [https://dashboard.render.com](https://dashboard.render.com)
2. Find service **`startuphackathon-p5nz`**
3. Connect repo `khoidm2004/StartUpHackathon`
4. Settings:
   - **Branch:** `main`
   - **Root directory:** `backend`
   - **Runtime:** Node
   - **Build command:** `npm install && npm run build`
   - **Start command:** `npm start`
   - **Health check path:** `/health`
5. Or: **New → Blueprint** and apply `render.yaml`

## 2. Environment variables (Dashboard → Environment)

Copy from worktree `.env` (do **not** commit). Required:

| Key | Notes |
|-----|--------|
| `SUPABASE_URL` | `https://….supabase.co` (no `/rest/v1`) — must match SPA `VITE_SUPABASE_URL` |
| `SUPABASE_ANON_KEY` | anon / publishable |
| `SUPABASE_SERVICE_ROLE_KEY` | service role / secret |
| `GROQ_API_KEY` | new key |
| `ELEVENLABS_API_KEY` | music |
| `CRON_SECRET` | 32+ chars (same as `.env`) |
| `METNO_USER_AGENT` | e.g. `GEO-local-content/0.1 (demo; contact=owner@localhost)` |
| `CLIP_GENERATOR` | `verda` (or `fal` + `FAL_KEY`) |
| `VERDA_COMFY_URL` | optional until next Verda session |
| `VERDA_PROXY_TOKEN` | optional until next Verda session |
| `CONTEXT_DEV_API_KEY` | optional |
| `FAL_KEY` | only if fal fallback |

## 3. Deploy

Click **Manual Deploy** → latest commit on **`backend`**.  
When live, note the URL: `https://startuphackathon-p5nz.onrender.com`

Smoke:

```bash
curl -s https://startuphackathon-p5nz.onrender.com/health
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://startuphackathon-p5nz.onrender.com/api/local/daily
# expect 401
curl -s https://startuphackathon-p5nz.onrender.com/api/local/generator/health
```

## 4. Supabase SQL (before cron)

In Supabase SQL editor (once), project matching `SUPABASE_URL`:

1. `sql/2026-12-10_supabase_setup.sql`
2. `sql/2026-12-10_seed_pho_tampere.sql`

## 5. Cron jobs

```bash
BACKEND_URL=https://startuphackathon-p5nz.onrender.com node --env-file=.env scripts/fill-cron-sql.mjs
```

Paste `sql/2026-12-10_cron.filled.sql` into Supabase SQL editor (**gitignored — contains `CRON_SECRET`**), then:

```sql
select jobname, schedule from cron.job;
```

Expect `geo-daily` and `geo-run-pending`.
