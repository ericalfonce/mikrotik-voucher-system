# MikroTik Voucher System

Hotspot voucher management for MikroTik RouterOS — generate, track, and revoke
hotspot vouchers from a web dashboard, with live session monitoring and
automatic sync from the router.

## Architecture

```
┌─────────────┐      ┌──────────────┐      ┌─────────────┐
│  Frontend   │◄────►│   Backend    │◄────►│  PostgreSQL │
│ React+Vite  │ REST │   FastAPI    │      │ (or SQLite) │
└─────────────┘      └──────┬───────┘      └─────────────┘
                             │  live queries (librouteros)
                             │  + periodic sync
                      ┌──────▼───────┐
                      │  Sync Agent  │  polls router every 30s,
                      │   (Python)   │  pushes vouchers/sessions
                      └──────┬───────┘  to backend
                             │
                      ┌──────▼───────┐
                      │   MikroTik   │  RouterOS 7+, /tool/fetch
                      │   Router     │  backup script (every 5min)
                      └──────────────┘
```

- **backend/** — FastAPI app: auth, voucher CRUD/generation, live session
  proxy, dashboard summary, sync ingest endpoints.
- **frontend/** — React + Vite + Tailwind + shadcn/ui dashboard (login,
  dashboard, sessions, vouchers with generate/export).
- **sync-agent/** — standalone Python service that polls the router via
  `librouteros` and pushes voucher/session data to the backend. Includes a
  systemd unit and a RouterOS-native fallback script (`/tool/fetch`).
- **lib/mikrotik.py** — shared RouterOS API client used by both the backend
  (live queries) and the sync agent (polling).

## Prerequisites

- Python 3.11+
- Node.js 18+
- PostgreSQL (optional — defaults to local SQLite if `DATABASE_URL` unset)
- A MikroTik router running RouterOS 7+ with the API enabled

## Setup

### 1. Environment

```bash
cp .env.example .env
cp frontend/.env.example frontend/.env
```

Fill in `.env` at the project root:

| Variable | Description |
|---|---|
| `MIKROTIK_HOST` / `MIKROTIK_USER` / `MIKROTIK_PASS` / `MIKROTIK_PORT` | Router API credentials |
| `SYNC_SECRET` | Shared secret between sync agent/router and backend `/sync/*` endpoints |
| `DATABASE_URL` | `postgresql://user:pass@host:5432/db`, or omit for local SQLite |
| `JWT_SECRET` | Signing key for session tokens |
| `JWT_EXPIRE_MINUTES` | Token lifetime |
| `BACKEND_URL` | Backend base URL (used by sync agent) |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Seeded on first backend startup |
| `ALLOWED_ORIGIN` | CORS origin allowed to call the backend (frontend URL) |

Never commit `.env` — it's already in `.gitignore`.

### 2. Backend

```bash
cd backend
pip install -r requirements.txt
python -m uvicorn backend.main:app --reload --port 8000
```

Runs on `http://localhost:8000` (interactive docs at `/docs`). On startup it
creates tables and seeds the admin user from `.env`.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Runs on `http://localhost:5173`. Log in with `ADMIN_USERNAME` /
`ADMIN_PASSWORD` from `.env`.

### 4. Sync agent (optional, for live voucher/session sync)

```bash
cd sync-agent
pip install -r requirements.txt
python agent.py
```

Polls the router every 30s (`SYNC_INTERVAL` env, default 30) and pushes to
`/sync/vouchers` and `/sync/sessions`. For production, install as a systemd
service — see `sync-agent/mikrotik-sync.service` (copy to
`/etc/systemd/system/`, adjust paths, `systemctl enable --now mikrotik-sync`).

Alternatively, push directly from RouterOS without a separate agent host: see
`sync-agent/mikrotik_push.rsc` — paste into the router terminal and schedule
via `/system/scheduler` (requires RouterOS 7+).

## API Overview

| Method | Path | Description |
|---|---|---|
| POST | `/auth/login` | Get JWT (rate-limited: 5/15min) |
| GET | `/dashboard/summary` | Stat cards: active sessions, vouchers, etc. |
| GET | `/vouchers` | List vouchers (filter by `profile`, `is_active`) |
| GET | `/vouchers/profiles` | List hotspot profiles from router |
| POST | `/vouchers/generate` | Generate N vouchers on the router |
| POST | `/vouchers/{username}/sell` | Record a voucher sale in whole TZS |
| DELETE | `/vouchers/{username}` | Revoke a voucher |
| GET | `/sessions/active` | Live active sessions, with last-sync fallback when the router is unavailable |
| POST | `/sync/vouchers` | Sync agent/router ingest endpoint (requires `X-Sync-Secret`) |
| POST | `/sync/sessions` | Sync agent/router ingest endpoint (requires `X-Sync-Secret`) |
| GET | `/health` | Health check |

All routes except `/auth/login`, `/sync/*`, and `/health` require a bearer
JWT from `/auth/login`.

`GET /sessions/active` returns an `X-Data-Source` response header (`live` or
`cache`). A successful live query also refreshes the database snapshot, so the
dashboard count and sessions view remain useful when the router is temporarily
unreachable.

Voucher revenue is counted only when an operator records a sale. The voucher
table's **Sold** action stores the amount received in TZS once per active
voucher; the dashboard summarizes lifetime and current-month revenue and sale
counts. Previously generated or router-synced vouchers are not assumed to have
been sold.

## Testing

```bash
# Backend
cd backend && pytest

# Sync agent
cd sync-agent && pytest

# Frontend
cd frontend && npm test
```

## Deployment

Production target: Ubuntu VPS, Nginx reverse-proxying Gunicorn/Uvicorn
workers, PostgreSQL, HTTPS enforced. See `sync-agent/mikrotik-sync.service`
for the sync agent's systemd unit. Set `DEBUG=False`-equivalent (FastAPI has
no debug flag — just don't run with `--reload` in prod), restrict
`ALLOWED_ORIGIN` to the real frontend domain, and keep `.env` out of version
control on the server as well.

## Project docs

Design spec and implementation plan: `docs/superpowers/specs/` and
`docs/superpowers/plans/`.
