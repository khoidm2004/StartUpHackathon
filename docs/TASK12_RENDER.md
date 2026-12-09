# Task 12 — Deploy backend on Render

Deploy branch: **`backend`** (merged from `feat/local-content-backend`)  
Blueprint: `render.yaml`

**Old production URL (deleted):** `https://startuphackathon-1.onrender.com` (404 — recreate).  
SPA still has that URL baked in until Vercel `VITE_API_BASE_URL` is updated.

**Preferred new service name:** `startuphackathon-1` (keeps the old URL if Render still allows that name).  
If Render forces a new name, copy the new `https://….onrender.com` into Vercel → `VITE_API_BASE_URL`.

## 1. Create / update the Web Service

1. Open [https://dashboard.render.com](https://dashboard.render.com)
2. Find service **`startuphackathon-1`** (or **New → Web Service** if it was deleted)
3. Connect repo `khoidm2004/StartUpHackathon`
4. Settings:
   - **Branch:** `backend`
   - **Runtime:** Node
   - **Build command:** `npm install && npm run build`
   - **Start command:** `npm start`
   - **Health check path:** `/health`
5. Or: **New → Blueprint** and apply `render.yaml`

## 2. Environment variables (Dashboard → Environment)

Copy from worktree `.env` (do **not** commit). Required:

| Key | Notes |
|-----|--------|
| `SUPABASE_URL` | `https://….supabase.co` (no `/rest/v1`) |
| `SUPABASE_ANON_KEY` | anon / publishable |
| `SUPABASE_SERVICE_ROLE_KEY` | service role / secret |
| `GROQ_API_KEY` | new key |
| `ELEVENLABS_API_KEY` | music |
| `CRON_SECRET` | 32+ chars (same as `.env`) |
| `METNO_USER_AGENT` | e.g. `GEO-local-content/0.1 (demo; contact=owner@localhost)` |
| `CLIP_GENERATOR` | `verda` |
| `VERDA_COMFY_URL` | optional until next Verda session |
| `VERDA_PROXY_TOKEN` | optional until next Verda session |
| `CONTEXT_DEV_API_KEY` | optional |
| `FAL_KEY` | only if fal fallback |

## 3. Deploy

Click **Manual Deploy** → latest commit on `feat/local-content-backend`.  
When live, note the URL: `https://<service>.onrender.com`

Smoke:

```bash
curl -s https://<service>.onrender.com/health
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<service>.onrender.com/api/local/daily
# expect 401
```

## 4. Supabase SQL (before cron)

In Supabase SQL editor (once):

1. `sql/2026-12-10_supabase_setup.sql`
2. `sql/2026-12-10_seed_pho_tampere.sql`

## 5. Cron jobs

```bash
cd .claude/worktrees/local-content-backend
BACKEND_URL=https://<service>.onrender.com node --env-file=.env scripts/fill-cron-sql.mjs
```

Paste `sql/2026-12-10_cron.filled.sql` into Supabase SQL editor, then:

```sql
select jobname, schedule from cron.job;
```

Expect `geo-daily` and `geo-run-pending`.
