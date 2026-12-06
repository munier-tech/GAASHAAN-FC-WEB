# Gaashaan FC — Deployment Guide

This document prepares the **complete** system (React frontend + Go backend + PostgreSQL)
for production. It records what was inspected, the selected architecture, what was
changed, and the exact remaining steps. **Nothing has been deployed or pushed** — that
requires your explicit approval and real credentials.

Status legend: **READY** · **COMPLETED** · **REQUIRES CONFIGURATION** · **BLOCKED**

---

## 1. Current architecture (inspected)

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 18 + Vite 6 + Tailwind + Zustand + React Router (BrowserRouter) | `frontend/` |
| Backend | Go 1.24 + Gin + GORM | `backend/` (`cmd/server`, `internal/{api,config,database,models}`) |
| Database | PostgreSQL (GORM `postgres` driver) | `DATABASE_URL` or `DB_*` parts |
| Auth | JWT access (5 min) + refresh (3 days, rotated, hashed) | Bearer tokens in `Authorization` header (localStorage), **not cookies** |
| Scheduler | In-process goroutine (`api.StartScheduler`) reconciles fixtures every 10 s | `backend/internal/api/lifecycle.go` |
| Lineups | Both teams (home = squad, away = manual) | `Lineup.Side`, `LineupEditor.jsx` |
| Uploads | Local disk `UPLOAD_DIR` served at `/uploads` via `r.Static` | `uploadMedia` in `routes.go` |
| Modules | Squad, Fixtures, Results, News, Honors & Awards, Sponsors, Transfers, History, Gallery/Media, Club Settings, Audit Log | `internal/api/routes.go` |

API base URL: frontend reads `import.meta.env.VITE_API_URL || '/api/v1'`
(`frontend/src/api.js`). `/uploads/...` media URLs are resolved against the API
origin by `resolveMediaURL`.

Environment variables in use: `DATABASE_URL`, `DB_HOST/PORT/NAME/USER/PASSWORD/SSLMODE`,
`POSTGRES_*`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `APP_ENV`, `PORT`/`API_PORT`,
`ALLOWED_ORIGINS`, `UPLOAD_DIR`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `BRAVE_SEARCH_API_KEY`,
and frontend `VITE_API_URL`.

### Vercel incompatibilities found (before changing anything)
1. **Scheduler** — `StartScheduler` assumes a long-lived process. Vercel serverless
   functions are ephemeral and cannot be relied on to run a permanent background ticker.
2. **Uploads** — `UPLOAD_DIR` writes to the local filesystem and serves via `r.Static`.
   Vercel serverless filesystems are ephemeral/read-only; uploads would be lost.
3. **Server bootstrap** — `main()` calls `ListenAndServe` and runs migrations + admin
   seeding + scheduler on boot. That is container-oriented, not a serverless handler.
4. **Migrations on every cold start** — safe (AutoMigrate is additive) but undesirable
   to run per serverless invocation.

Conclusion: the Go backend is **not** a safe fit for Vercel serverless. It runs
correctly as an **always-on container** (Dockerfile + Compose already exist).

---

## 2. Selected deployment architecture

```
                         ┌─────────────────────────────┐
   Browser  ───────────► │  Vercel (static SPA)         │
                         │  frontend/ → frontend/dist   │
                         │  SPA rewrites → index.html   │
                         └───────────────┬─────────────┘
                                         │  VITE_API_URL (https)
                                         ▼
                         ┌─────────────────────────────┐
                         │  Always-on Go backend        │
                         │  (Render / Railway / Fly.io / │
                         │   Cloud Run / VPS + Docker)  │
                         │  • in-process scheduler ✔    │
                         │  • persistent /uploads disk ✔│
                         └───────────────┬─────────────┘
                                         │  DATABASE_URL (SSL)
                                         ▼
                         ┌─────────────────────────────┐
                         │  Managed PostgreSQL          │
                         │  (Neon / Supabase / RDS / …) │
                         └─────────────────────────────┘
```

- **Frontend → Vercel** (static build, SPA rewrites). **READY** (config committed).
- **Backend → always-on container host** (Dockerfile/Compose provided). The scheduler
  and uploads then work exactly as in development. **REQUIRES CONFIGURATION** (host + env).
- **Optional alternative**: Vercel serverless for the Go HTTP API **plus** an external
  cron (Vercel Cron / GitHub Actions) calling an idempotent `POST /api/v1/admin/reconcile`
  and external object storage (S3/R2/Blob) for uploads. This is more work and was **not**
  chosen because it changes the upload path and adds moving parts. Not implemented.

---

## 3. Files created / modified

| File | Change |
|---|---|
| `vercel.json` | **new** — builds `frontend/`, serves `frontend/dist`, SPA rewrite `/(.*) → /index.html`. |
| `.env.example` | **updated** — documents `DATABASE_URL`, `DB_SSLMODE`, `VITE_API_URL`, media-storage note, dev/preview/prod distinctions. Placeholders only. |
| `frontend/.env.example` | **new** — documents `VITE_API_URL` (empty for local dev). |
| `DEPLOYMENT.md` | **new** — this guide. |

No application source, routes, models, or migrations were rewritten. `.env` was **not**
touched or committed. No data was deleted or reset.

---

## 4. Database requirements & migration status

- **Provider**: any managed PostgreSQL (Neon, Supabase, Amazon RDS, Google Cloud SQL,
  Render Postgres, Railway). **REQUIRES CONFIGURATION** — none provisioned yet.
- **Connection**: set a single `DATABASE_URL` (takes precedence), or the `DB_*` parts.
  SSL is supported via `?sslmode=require` in `DATABASE_URL` or `DB_SSLMODE`.
  Example: `DATABASE_URL=postgres://u:p@host:5432/db?sslmode=require`
- **Migrations**: `database.Migrate` runs GORM `AutoMigrate` (additive only — it never
  drops tables/columns/rows) plus `DROP INDEX IF EXISTS idx_lineups_fixture_id` (drops
  only a superseded index, no data). **COMPLETED / safe.**
- **Admin seeding**: `EnsureAdmin` creates the first admin only if none exists; existing
  admins are preserved.
- **Data preservation**: no destructive SQL is run. Existing fixtures, players, lineups,
  honors, sponsors, news are preserved.
- **Secrets**: credentials live only in the backend host's environment, never in the
  frontend bundle or Git.

Exact variables: `DATABASE_URL` (preferred) **or** `DB_HOST`,`DB_PORT`,`DB_NAME`,`DB_USER`,
`DB_PASSWORD`,`DB_SSLMODE`.

---

## 5. Media-storage requirements

- Current: local disk `UPLOAD_DIR` + `r.Static("/uploads")`. Works on an always-on host
  with a **persistent volume** (Compose already mounts `uploads:`). **READY** on that host.
- On Vercel serverless this would be lost — **BLOCKED** there.
- **Recommended**: run the backend on a host with a persistent disk (Render Disk, Railway
  volume, Fly volume, VPS). Mount it at `UPLOAD_DIR`.
- **Alternative (external object store)**: Cloudflare R2 / AWS S3 / Vercel Blob. Would
  require code changes to the upload handler and new env vars (e.g. `S3_BUCKET`,
  `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, or R2 equivalents). **Not
  implemented — do not invent keys.** Existing `/uploads/...` URLs keep working as long
  as the files remain on the persistent disk.

---

## 6. Authentication & security status

- Access token **5 min**, refresh **3 days**, rotated on every refresh, **SHA-256 hashed**
  in DB, **logout revokes** all refresh tokens. **READY** (verified by `go test`).
- Tokens are **Bearer tokens in the `Authorization` header** (stored in localStorage) —
  there are **no cookies**, so `Secure`/`HttpOnly`/`SameSite` cookie flags do not apply.
  Ensure the site is served over **HTTPS** (Vercel provides this automatically).
- **CORS**: `ALLOWED_ORIGINS` must be set to the exact production frontend origin
  (comma-separated). Default is `http://localhost:5174`. **REQUIRES CONFIGURATION.**
- Admin endpoints are protected by `requireAdmin` (role + token type checks).
- Uploads validate size (≤10 MB) and content type; see `uploadMedia`.
- No secrets are committed (`.env` is gitignored; repo is not yet a Git repo).

---

## 7. Match scheduler compatibility & solution

- **Incompatible with Vercel serverless** (no permanent process).
- **Solution**: run the always-on backend container. `StartScheduler` reconciles on boot
  and every 10 s. Reconciliation is **idempotent** (guarded `WHERE status=? AND
  status_manual=false`) and safe under concurrent runs, so restarts/missed ticks are
  fine — overdue fixtures are reconciled to their correct state on the next tick.
- Manual overrides (Reopen/Pause/Resume/Complete) set `StatusManual` and are never
  overwritten. **READY** on an always-on host; **REQUIRES CONFIGURATION** (host).

---

## 8. Build & test results

Run these from the repo root (all were executed — see the values reported at handoff):

- `go build ./...` — backend compiles.
- `go vet ./...` — clean.
- `go test ./...` — all packages pass (includes lifecycle/overdue/lineup/auth tests).
- `npm run build` (in `frontend/`) — Vite production build succeeds → `frontend/dist`.

(Do not mark a check passed unless its command was actually run and succeeded.)

---

## 9. Remaining blockers

- **BLOCKED**: No production PostgreSQL provisioned (need `DATABASE_URL`).
- **BLOCKED**: No backend host deployed (need an always-on container host + env).
- **BLOCKED**: No production media storage decision (persistent disk vs object store).
- **REQUIRES CONFIGURATION**: `ALLOWED_ORIGINS` must list the real frontend origin.
- **REQUIRES CONFIGURATION**: `VITE_API_URL` in Vercel must point at the backend.
- **NOT DONE (needs your approval)**: `git init` + first commit + push; Vercel import;
  actual deploy. The project is **not a Git repository yet**.

---

## 10. Step-by-step deployment

### A. Provision PostgreSQL (managed)
1. Create a database (Neon/Supabase/RDS/Render).
2. Copy the connection string with `?sslmode=require`.
3. Keep it server-side only.

### B. Deploy the backend (always-on container)
1. Push the repo to GitHub (see §C).
2. On Render/Railway/Fly.io/Cloud Run, create a **Docker** service from `backend/`
   (Dockerfile at `backend/Dockerfile`; for Cloud Run the image `EXPOSE 8080` and
   `PORT` env are honored).
3. Attach a **persistent volume** mounted at `/app/uploads`; set `UPLOAD_DIR=/app/uploads`.
4. Environment variables:
   - `APP_ENV=production`
   - `DATABASE_URL=postgres://…?sslmode=require`
   - `JWT_SECRET=<48 random bytes, base64>`
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD` (first-run admin; ≥12 chars)
   - `ALLOWED_ORIGINS=https://<your-vercel-domain>`
   - `UPLOAD_DIR=/app/uploads`
   - `PORT=8080` (Render/Railway set this automatically)
   - optional `OPENAI_API_KEY`, `OPENAI_MODEL`, `BRAVE_SEARCH_API_KEY`
5. Confirm `GET https://<backend>/healthz` → `{"status":"ok"}`.

### C. GitHub
1. `git init` (repo is not yet under Git).
2. Confirm `.gitignore` excludes `.env`, `node_modules/`, `frontend/dist/`,
   `backend/uploads/`, `*.log` (already correct). **`.env` is not tracked.**
3. `git add -A && git commit -m "chore: prepare production deployment"` — **only with
   your approval**.
4. Push to GitHub — **only with your approval**.

### D. Deploy the frontend on Vercel
1. Import the GitHub repo into Vercel.
2. Framework preset: **Vite** (or leave auto). Root directory: repo root (the committed
   `vercel.json` handles `frontend/` build + `dist` output).
3. Add env var **Production** (and Preview if wanted): `VITE_API_URL=https://<backend>/api/v1`.
4. Deploy. Vercel serves `frontend/dist` with SPA rewrites so `/honors`, `/fixtures`,
   `/results`, `/squad`, `/admin/*` refresh correctly.

### E. Connect domain
1. Add your domain in Vercel; it provides HTTPS.
2. Update backend `ALLOWED_ORIGINS` to the final `https://` origin and redeploy backend.

### F. Verify (see §9 checklist)
- Frontend: build, homepage, direct routes/refresh, all modules, admin dashboard, no
  localhost API calls.
- Backend: `/healthz`, DB connect, admin login/refresh/logout, public endpoints return
  real records, admin endpoints reject unauthenticated calls, uploads persist.
- Match: both lineups load, live clock/status, completed → Results, manual overrides kept,
  overdue fixtures reconciled.

---

## 11. Local development (unchanged)

- Backend: `cd backend && go run ./cmd/server` (or `docker compose up` from root).
- Frontend: `cd frontend && npm run dev` → http://localhost:5174 (proxies `/api/v1` → :8088).
- Copy `.env.example` → `.env` and fill local values. `VITE_API_URL` stays empty locally.