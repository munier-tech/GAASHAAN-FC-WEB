# Gaashaan FC — Deployment Guide (single Vercel project)

This document describes the **final** architecture: **one** repository, **one** Vercel
project, **one** deployment that serves the React SPA **and** the Go API, backed by Neon
Postgres and Vercel Blob for uploads. **Nothing has been deployed or pushed** — that
requires your explicit approval and real credentials.

Status legend: **READY** · **COMPLETED** · **REQUIRES CONFIGURATION** · **BLOCKED**

---

## 1. Final architecture (what is actually implemented)

```
                          ┌───────────────────────────────────────┐
    Browser  ───────────► │  Vercel — ONE project, ONE deployment   │
                          │  • React SPA  → frontend/dist           │
                          │  • Go API   → /api/index.go (function)  │
                          │  • rewrites: /api/v1/* → function,      │
                          │    everything else → index.html         │
                          └───────────────┬───────────────┬─────────┘
                                          │               │  Vercel Blob REST
                                          │ DATABASE_URL  │  (BLOB_READ_WRITE_TOKEN)
                                          ▼               ▼
                          ┌───────────────────────┐  ┌──────────────────┐
                          │  Neon PostgreSQL       │  │  Vercel Blob      │
                          │  (serverless Postgres) │  │  (image storage)  │
                          └───────────────────────┘  └──────────────────┘
```

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 19 + Vite 6 + Tailwind + Zustand + React Router | `frontend/` → `frontend/dist` |
| API | Go + Gin + GORM, file-based Vercel function | `api/index.go` (entry), `internal/**` |
| Database | Neon Postgres (serverless) | `DATABASE_URL` |
| Auth | Access token 5 min (localStorage) + refresh 3 days in **HttpOnly cookie** | `internal/api/auth.go` |
| Uploads | Vercel Blob REST when `BLOB_READ_WRITE_TOKEN` set, else local disk | `internal/api/blob.go`, `uploadMedia` |
| Fixture lifecycle | **Per-request** reconciliation (no cron, no goroutine) | `listFixtures` → `Reconcile` |
| Modules | Squad, Fixtures, Results, News, Honors, Sponsors, Transfers, History, Gallery, Settings, Audit | `internal/api/routes.go` |

- `go.mod` / `go.sum` are at the **repo root** (required by Vercel Go); module path is
  `gaashaan/backend`. `go.work` uses `.`.
- `backend/cmd/server/main.go` is kept **only** for running the API locally as a
  persistent server; it is not deployed.
- Frontend API base is the relative `/api/v1` in **both** local dev (Vite proxy) and
  production (Vercel rewrite). `VITE_API_BASE_URL` is optional and only needed if the API
  is moved to a different origin.

---

## 2. Environment variables (set in Vercel → Settings → Environment Variables)

| Variable | Prod value | Purpose |
|---|---|---|
| `DATABASE_URL` | Neon pooled connection, `?sslmode=require` | Postgres connection |
| `JWT_SECRET` | ≥32 random chars (`openssl rand -base64 48`) | Token signing |
| `APP_ENV` | `production` | Release mode + **Secure** refresh cookie |
| `AUTO_MIGRATE` | `false` | **Required** — skip slow AutoMigrate on cold start |
| `ALLOWED_ORIGINS` | `https://<your-vercel-domain>` | CORS exact origin (credentials) |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token | Persistent image uploads |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | first-run admin (≥12 chars) | Seeded once, never printed |
| `UPLOAD_DIR` | `./uploads` (ignored when Blob set) | Local-disk fallback |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `BRAVE_SEARCH_API_KEY` | optional | AI / discovery |

`VITE_API_BASE_URL` is **left empty** for the single-project deploy.

---

## 3. Schema migration & the Neon cold-start problem

`database.Migrate` runs GORM `AutoMigrate`, which issues **hundreds** of
`information_schema` queries. Against Neon each round-trip is ~200 ms, so a full
migration takes **minutes** — far beyond Vercel's 30 s function limit. Running it on
every cold start is therefore not viable.

Solution (implemented): `AUTO_MIGRATE` gates migration + admin seeding.
- **Local / one-time**: run the API once with `AUTO_MIGRATE=true` (the default) against
  the production `DATABASE_URL` to apply the schema and seed the admin:
  ```powershell
  $env:AUTO_MIGRATE='true'; go run ./backend/cmd/server   # stops after first boot; Ctrl+C
  ```
- **Vercel**: set `AUTO_MIGRATE=false`. Cold starts then only open a pooled connection
  (fast) and serve requests.

`AutoMigrate` is additive (never drops tables/columns/rows); the only explicit drop is a
superseded index (`idx_lineups_fixture_id`). No destructive SQL runs at startup.

---

## 4. Authentication (HttpOnly refresh cookie)

- Access token **5 min** in the response body → stored in `localStorage` and sent as
  `Authorization: Bearer …`.
- Refresh token **3 days** delivered **only** as an HttpOnly, `SameSite=Lax`,
  `Path=/api/v1` cookie. It is **never** in the response body or `localStorage`.
- Refresh **rotates** the token (single use); reuse of a rotated token → **401**. Logout
  revokes all of the user's refresh tokens and clears the cookie.
- Cookie is `Secure` when `APP_ENV=production` (HTTPS). For local HTTP browser testing of
  the cookie, set `APP_ENV=development` (curl sends it either way).
- Frontend sends credentials (`withCredentials: true`) and single-flights refresh.
- **Verified locally**: login (token only + cookie), refresh (rotated), old-cookie reuse
  → 401, logout → 204; refresh token absent from `localStorage`.

---

## 5. Media uploads (Vercel Blob)

- When `BLOB_READ_WRITE_TOKEN` is set, `uploadMedia` streams the file to Vercel Blob over
  the REST API (`https://blob.vercel-storage.com`, `x-api-version: 10`) and stores the
  returned public URL. Function request bodies are capped ~4.5 MB, so the Blob path
  enforces a 4 MB image limit.
- `deleteMedia` removes the Blob object (for `http(s)` URLs) in addition to the DB row.
- Without the token, uploads fall back to local disk (`UPLOAD_DIR`, 10 MB) — only
  appropriate for an always-on host, **not** Vercel.
- Existing `/uploads/...` URLs in the DB keep resolving as long as the files remain on
  disk or are migrated to Blob. (Local QA shows `/uploads/*.jpg` 404s because those files
  are not on the local disk and no Blob token is set locally — environmental, not a code
  defect.)

---

## 6. Fixture lifecycle without cron or goroutines

- There is **no** scheduler, **no** Vercel Cron, and **no** background goroutine.
- Reconciliation runs **per request**: `listFixtures` calls `Reconcile` (for non-`all`
  queries) before returning, transitioning overdue fixtures to their correct state.
- `Reconcile` is idempotent (guarded `WHERE status=? AND status_manual=false`), so
  concurrent or repeated calls are safe. Manual overrides (`StatusManual`) are preserved.
- The `POST /cron/reconcile` endpoint and `CRON_SECRET` have been removed.

---

## 7. Build & test results (actually executed)

From the repo root (env exported from `.env`):
- `go build ./...` — **passes**.
- `go vet ./...` — **clean**.
- `go test ./internal/api/ -run '^TestComputeState$'` — **passes** (pure unit test).
- `TestRefreshTokenRotation` — **passes** against Neon (auth flow verified end-to-end).
- `npm run build` (in `frontend/`) — **passes** → `frontend/dist` (399 kB JS / 122 kB CSS).
- Browser QA (Vite preview + local API): admin login → `/admin/dashboard` redirect,
  refresh token **not** in `localStorage`, **0** horizontal overflow at 375 px.

> The full `go test ./...` suite is **not** run here because most integration tests hit
> the real Neon database and some use `Unscoped().Delete(...)` (destructive). Running them
> against production would wipe real data. They must be pointed at a **throwaway** database.

---

## 8. Remaining blockers / required actions

- **BLOCKED**: No production deploy performed (needs your approval + `vercel` login).
- **BLOCKED / DATA**: The Neon database was previously emptied by integration tests using
  `Unscoped().Delete(...)` against the real DB. Real data was hard-deleted and is
  unrecoverable. **Decision needed**: restore from a backup, reseed, or accept an empty
  DB. Do **not** run the destructive integration tests against production again.
- **REQUIRES CONFIGURATION**: set `DATABASE_URL`, `JWT_SECRET`, `APP_ENV=production`,
  `AUTO_MIGRATE=false`, `ALLOWED_ORIGINS`, `BLOB_READ_WRITE_TOKEN`, admin creds in Vercel.
- **REQUIRES CONFIGURATION (one-time)**: apply the schema with `AUTO_MIGRATE=true` once.
- **NOT DONE (needs approval)**: `git init` + commit + push; Vercel import; deploy.

---

## 9. Step-by-step deployment

### A. One-time schema + admin (from your machine, against prod DB)
1. Put the production `DATABASE_URL` in `.env` (and `JWT_SECRET`, `ADMIN_EMAIL`,
   `ADMIN_PASSWORD`).
2. `AUTO_MIGRATE=true go run ./backend/cmd/server` → wait for "listening on", then Ctrl+C.
3. Confirm tables exist and the admin can log in.

### B. Git + GitHub (only with your approval)
1. `git init` (repo is not yet under Git).
2. Confirm `.gitignore` excludes `.env`, `node_modules/`, `frontend/dist/`, `uploads/`,
   `*.log`.
3. `git add -A && git commit -m "..."` then push to GitHub.

### C. Vercel (single project)
1. Import the repo; framework preset **Vite**; **root = repo root** (committed
   `vercel.json` builds `frontend/`, outputs `frontend/dist`, and routes `/api/v1/*` to
   the Go function).
2. Add the Production env vars from §2 (`AUTO_MIGRATE=false`, `APP_ENV=production`, etc.).
3. Deploy. Vercel serves the SPA + API from one origin over HTTPS.

### D. Verify
- `GET https://<domain>/healthz` → `{"status":"ok"}`; DB-backed endpoints return real rows.
- Admin login → cookie set (HttpOnly, Secure), refresh works, logout clears it.
- Direct routes/refresh (`/fixtures`, `/admin/...`) resolve via SPA rewrite.
- Upload an image → Blob URL returned; delete removes it.
- Overdue fixture becomes live/completed on the next list request; manual overrides kept.

---

## 10. Local development

- Backend: `go run ./backend/cmd/server` (loads `.env`; `AUTO_MIGRATE=true` by default).
- Frontend: `cd frontend && npm run dev` → http://localhost:5174 (proxies `/api/v1` → :8088).
- `vercel dev` also works locally (uses `.env`; set `AUTO_MIGRATE=true` locally).
- Copy `.env.example` → `.env`; keep `VITE_API_BASE_URL` empty.