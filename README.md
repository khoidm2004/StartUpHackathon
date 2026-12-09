# GEO — Startup Hackathon

GEO helps SME teams produce consistent, multilingual, brand-aligned marketing content, including ready-to-publish ideas tied to local events and weather (see `specs/local-trend-content-pipeline/`).

## Repository layout

| Path | What | Deploys to |
|---|---|---|
| `frontend/` | Vite + React 18 + TypeScript SPA ([frontend/README.md](frontend/README.md)) | Vercel (root `vercel.json` builds `frontend/`; leave Vercel's Root Directory empty) |
| `backend/` | Express 5 + TypeScript API, Supabase, local content pipeline ([backend/README.md](backend/README.md), [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md)) | Render (`render.yaml`, root directory: `backend`) |
| `specs/` | Feature specs (requirements, design, tasks) | — |
| `docs/` | Shared documents (e.g. the Topics API PDF) | — |
| `render.yaml` | Render Blueprint for the backend | — |
| `vercel.json` | Vercel build settings for the frontend | — |

The two apps are independent: each has its own `package.json`, lockfile and environment variables.

## Getting started

Frontend:
```bash
cd frontend
npm install
npm run dev      # Vite dev server
npm run build    # type-check + production build
```

Backend:
```bash
cd backend
npm install
cp .env.example .env   # fill in the keys; never commit .env
npm run dev      # nodemon on src/server.ts
npm run build && npm start
npm test         # unit tests
```

The frontend reads `VITE_API_BASE_URL` (backend URL) and the Supabase public keys; the backend holds every secret.
