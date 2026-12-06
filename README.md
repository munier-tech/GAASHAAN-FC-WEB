# Gaashaan Football Club

Responsive club website and content management foundation. The stack is React + Vite + JavaScript on the frontend and Go + Gin + GORM + PostgreSQL on the backend. The API is under `/api/v1`.

## Start the backend and PostgreSQL

1. Copy `.env.example` to `.env` and replace the database password, JWT secret, and initial admin credentials. The JWT secret must have at least 32 characters and the initial admin password at least 12.
2. Run `docker compose up --build`.
3. The API listens at `http://localhost:8088`; `GET /healthz` checks service health.

PostgreSQL data and uploaded files use named Docker volumes. GORM runs schema migrations on startup. The initial admin is only provisioned when no admin exists; remove the bootstrap credentials from the environment after the first account is created.

## Local backend development

Install Go 1.24+ and PostgreSQL 16+. Copy `.env.example` to `.env` and fill in
the values; the backend loads the root `.env` automatically, so no manual export
is needed. The database settings accept either `DB_*` or `POSTGRES_*` names
(`DB_HOST` defaults to `localhost`), or a full `DATABASE_URL`. Then run:

```powershell
cd backend
go mod download
go run ./cmd/server
```

The API listens on `http://localhost:8088` (health check: `/healthz`).

### Start both servers together

From the project root, open the backend and frontend in two windows:

```powershell
powershell -ExecutionPolicy Bypass -File .\dev.ps1
```

The first migration creates the initial content tables. Keep secrets out of source control. The API refuses to start without PostgreSQL connection settings and a sufficiently long `JWT_SECRET`.

## Frontend

The React/Vite app lives in `frontend/`. Its development server uses port 5174 and proxies API and upload requests to `http://localhost:8088` by default. Set `VITE_API_URL` to the API base URL ending in `/api/v1` when the frontend and API are hosted separately. Start it after installing frontend dependencies:

```powershell
cd frontend
npm install
npm run dev
```

## Implemented API routes

Public endpoints only return published/approved records. Admin endpoints require `Authorization: Bearer <token>` from `POST /api/v1/auth/login`.

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/api/v1/club-settings` | Public | Club branding and contact settings |
| POST | `/api/v1/auth/login` | Public | Admin sign in |
| GET | `/api/v1/players` | Public | Published players; `page`, `limit`, `position` filters |
| GET | `/api/v1/players/:slug` | Public | Published player profile |
| GET | `/api/v1/fixtures` | Public | Published fixtures; `status` filter |
| GET | `/api/v1/news` | Public | Published articles; `category` filter |
| GET | `/api/v1/news/:slug` | Public | Published article |
| GET | `/api/v1/honors?recordType=...` | Public | Published honors filtered by `award_winner` or `club_achievement` |
| GET/POST/PATCH/DELETE | `/api/v1/admin/honors[/:id]` | Admin | Manage award winners, club achievements, and unclassified legacy honors |
| GET | `/api/v1/transfers` | Public | Admin-approved public announcements |
| GET | `/api/v1/history` | Public | Published club history sections |
| GET/POST/PATCH/DELETE | `/api/v1/admin/players[/:id]` | Admin | Manage players |
| GET/POST/PATCH/DELETE | `/api/v1/admin/fixtures[/:id]` | Admin | Manage fixtures and results |
| GET/POST/PATCH/DELETE | `/api/v1/admin/news[/:id]` | Admin | Manage news and publication state |
| POST | `/api/v1/admin/news/ai-draft` | Admin | Generate an unpublished draft from admin-provided Facebook post text |
| GET/POST/PATCH/DELETE | `/api/v1/admin/transfers[/:id]` | Admin | Manage transfers |
| GET/PUT | `/api/v1/admin/club-settings` | Admin | Manage club identity settings |
| GET/POST/DELETE | `/api/v1/admin/media[/:id]` | Admin | Search/list, upload, and remove unused media |
| GET/POST/PATCH/DELETE | `/api/v1/admin/history[/:id]` | Admin | Manage club history sections |

The upload endpoint checks detected image content type, generates a random filename, records image metadata, and stores files in the configured local upload volume. Deletion is blocked while the image is referenced by a settings or content record. Configure durable object storage and image optimization before scaling production traffic.

## AI Newswire

The admin News module can create an English or Somali draft from a Facebook post. Search for “Gaashaan Football Club” or “Kooxda Kubada Ciidanka Booliska Gaashaan”, then provide the public post URL and text you are authorized to use. The tool does not sign in to, scrape, or automatically fetch Facebook content. The pasted text is sent to the configured OpenAI service to create a draft for human fact-checking; it is never published automatically.

To enable generation, set `OPENAI_API_KEY` for the API service and restart it. `OPENAI_MODEL` is optional and defaults to `gpt-4o-mini`. Without a key, the admin UI explains that AI drafting is not configured. The AI prompt requires a clear club connection and instructs the model not to invent facts.

## Content and data integrity

No official crest, slogan, historical event, player, fixture, result, sponsor, or news is seeded. Admins should enter verified club information. Unpublished content and transfer private notes are not returned by public endpoints. Automatic Facebook/news discovery and post fetching are not implemented; AI drafting only uses post text an administrator supplies. Teams, competitions, venues, audit logging hooks, granular admin roles, and the remaining content modules are not yet implemented.

The Honors migration adds an indexed record type using additive GORM migration. Existing honor IDs and media URLs are retained; only records whose stored winner type, category, and title make the section clear are automatically classified. Uncertain legacy honors remain unclassified for administrator review.

## Production notes

This is an implementation foundation, not a complete production deployment. Before public launch, configure TLS and reverse proxy limits, use managed PostgreSQL backups, rotate bootstrap credentials, add rate limiting and stronger session handling, media object storage, full audit coverage, and finish the remaining modules and operational verification. For a separately hosted frontend, set `VITE_API_URL` to the API base and include the exact frontend origin in the backend's `ALLOWED_ORIGINS`; uploaded media is served from the API origin at `/uploads/`.
