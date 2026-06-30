# MikroTik Voucher Management System — Design Spec
**Date:** 2026-06-30  
**Status:** Approved

---

## 1. Overview

Web-based dashboard for managing MikroTik hotspot vouchers. Operators generate, view, revoke, and export vouchers. A background sync agent keeps the local database in sync with the MikroTik router.

**Existing:** FastAPI backend (auth, vouchers, sessions, sync endpoints), SQLAlchemy models, PostgreSQL, `lib/mikrotik.py` (librouteros wrapper).

**To build:** sync agent, dashboard router, full React + Vite frontend.

---

## 2. Architecture

```
MikroTik Router (192.168.88.1 / port 8728)
  ├── RouterOS Scheduler (every 5 min) [BACKUP]
  │     └── /tool/fetch → POST /sync/vouchers + /sync/sessions
  └── librouteros API (port 8728)
         ↑
VPS (Ubuntu, Belcloud)
  ├── sync-agent/agent.py   [systemd, 30s interval, PRIMARY]
  │     librouteros → GET hotspot users + sessions → POST /sync/*
  │
  ├── backend/  (FastAPI + PostgreSQL)
  │   ├── POST  /auth/login
  │   ├── GET   /vouchers
  │   ├── POST  /vouchers/generate
  │   ├── DELETE /vouchers/{username}
  │   ├── GET   /vouchers/profiles
  │   ├── GET   /sessions/active
  │   ├── POST  /sync/vouchers       ← upsert (idempotent)
  │   ├── POST  /sync/sessions       ← truncate + insert
  │   └── GET   /dashboard/summary   ← NEW
  │
  └── frontend/  (Nginx, React 18 + Vite + shadcn/ui + Tailwind)
        ├── /login
        ├── /dashboard
        ├── /vouchers
        └── /sessions
```

---

## 3. Sync Agent

### 3a. VPS Python Agent (`sync-agent/agent.py`)

- Async `asyncio` loop, 30-second interval
- Uses `asyncio.to_thread()` to call sync `librouteros` functions from `lib/mikrotik.py`
- On each tick:
  1. Call `mikrotik.get_vouchers()` → POST to `{BACKEND_URL}/sync/vouchers`
  2. Call `mikrotik.get_active_sessions()` → POST to `{BACKEND_URL}/sync/sessions`
  3. Both requests include `X-Sync-Secret` header
- On MikroTik error: log and skip tick (don't crash loop)
- On backend error: log and skip tick
- Reads env vars: `MIKROTIK_HOST`, `MIKROTIK_USER`, `MIKROTIK_PASS`, `MIKROTIK_PORT`, `BACKEND_URL`, `SYNC_SECRET`

### 3b. Systemd Unit (`sync-agent/mikrotik-sync.service`)

```ini
[Unit]
Description=MikroTik Voucher Sync Agent
After=network.target

[Service]
WorkingDirectory=/opt/mikrotik-voucher-system
EnvironmentFile=/opt/mikrotik-voucher-system/.env
ExecStart=/opt/mikrotik-voucher-system/venv/bin/python /opt/mikrotik-voucher-system/sync-agent/agent.py
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

### 3c. RouterOS Backup Script (`sync-agent/mikrotik_push.rsc`)

- RouterOS scheduler runs every 5 minutes
- **Requires RouterOS 7+** for `/tool/fetch` HTTP client support
- Uses `/tool/fetch` to POST JSON to backend `/sync/vouchers` and `/sync/sessions`
- Reads all `/ip/hotspot/user` and `/ip/hotspot/active` entries
- Includes `X-Sync-Secret` header
- Script stored on router, scheduled via `/system/scheduler`

---

## 4. Backend Addition

### `backend/routers/dashboard.py`

Single endpoint:

```
GET /dashboard/summary
→ DashboardSummary {
    total_vouchers: int,    # COUNT(*) from vouchers
    active_vouchers: int,   # COUNT(*) WHERE is_active = true
    active_sessions: int,   # COUNT(*) from sessions (last sync)
    profiles_count: int     # COUNT(DISTINCT profile) from vouchers
  }
```

Auth required (JWT). Reads from DB only — no live MikroTik call.

---

## 5. Frontend

**Stack:** React 18, Vite, TypeScript, Tailwind CSS, shadcn/ui, React Router v6, jsPDF + jspdf-autotable, Axios

**Auth:** JWT stored in `localStorage` (SPA constraint — no httpOnly cookie). Token expiry from `JWT_EXPIRE_MINUTES`. `AuthContext` wraps the app, redirects to `/login` on 401.

### Pages

#### `/login`
- Username + password form
- POST `/auth/login` → store token
- Redirect to `/dashboard`

#### `/dashboard`
- 4 stat cards: Total Vouchers, Active Vouchers, Active Sessions, Profiles
- Auto-refreshes every 30s
- Link buttons to Vouchers and Sessions pages

#### `/vouchers`
- Table: username, password (masked, click to reveal), profile, uptime limit, data limit, status badge, used_by, created_at, revoke button
- Filter bar: by profile, by status (active/revoked)
- **Generate modal**: profile dropdown (from `/vouchers/profiles`), quantity (1–200), prefix, uptime limit, data limit → shows generated list with copy button per voucher
- **Export buttons**: PDF (voucher cards, 4-per-page, username + password + profile) | CSV (all columns)
- Revoke: DELETE `/vouchers/{username}` with confirmation dialog

#### `/sessions`
- Table: MAC, IP, username, uptime, idle time, last synced
- Auto-refreshes every 30s
- No actions (read-only)

### File Structure

```
frontend/
├── package.json
├── vite.config.ts
├── tsconfig.json
├── index.html
├── tailwind.config.ts
├── components.json          (shadcn config)
└── src/
    ├── main.tsx
    ├── App.tsx              (Router + AuthContext provider)
    ├── api/
    │   ├── client.ts        (Axios instance, JWT interceptor, 401 redirect)
    │   ├── auth.ts
    │   ├── vouchers.ts
    │   ├── sessions.ts
    │   └── dashboard.ts
    ├── context/
    │   └── AuthContext.tsx
    ├── components/
    │   ├── GenerateModal.tsx
    │   ├── VoucherTable.tsx
    │   ├── SessionTable.tsx
    │   ├── ExportButtons.tsx
    │   ├── StatCard.tsx
    │   └── Layout.tsx       (sidebar nav + header)
    └── pages/
        ├── Login.tsx
        ├── Dashboard.tsx
        ├── Vouchers.tsx
        └── Sessions.tsx
```

---

## 6. Export Format

**PDF:** jsPDF landscape, 4 voucher cards per page. Each card: username (large), password (large, monospace), profile name, uptime/data limits. Generated client-side from the last generate response.

**CSV:** All voucher columns from `/vouchers` response. Download as `vouchers-{date}.csv`. Generated client-side via `Blob`.

---

## 7. Error Handling

- MikroTik unreachable → sync agent logs, skips tick, keeps DB state from last successful sync
- 502 from backend → frontend shows toast "MikroTik unreachable, showing cached data"
- 401 → clear token, redirect to `/login`
- Generate failure mid-batch → backend returns 502 with already-created usernames listed; frontend shows partial success message
- Rate limit (429) → frontend shows "Too many requests, try again in X seconds"

---

## 8. What Is NOT In Scope

- Multi-user/role system (single admin only)
- Email/SMS voucher delivery
- Payment integration
- MikroTik router configuration (profiles, IP pools)
- Dark/light theme toggle (dark-first, fixed)
