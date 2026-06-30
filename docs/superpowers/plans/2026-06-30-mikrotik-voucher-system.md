# MikroTik Voucher Management System — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the MikroTik voucher management system by building the dashboard endpoint, sync agent, and full React frontend.

**Architecture:** FastAPI backend (already built) exposes REST endpoints consumed by a React + Vite + shadcn/ui SPA. A Python sync agent polls MikroTik via librouteros every 30s and POSTs to `/sync/*` endpoints. A RouterOS scheduler script provides an independent 5-minute backup sync.

**Tech Stack:** Python 3.11+, FastAPI, SQLAlchemy, PostgreSQL, React 18, Vite 5, TypeScript, Tailwind CSS 3, shadcn/ui, Axios, jsPDF, jspdf-autotable, Vitest, pytest, librouteros, requests

## Global Constraints

- All secrets in `.env` only — never hardcode
- Rate limiting already active on auth endpoints — do not remove
- `SYNC_SECRET` header (`X-Sync-Secret`) required on all `/sync/*` calls
- Backend runs on `http://localhost:8000` in dev; `VITE_API_URL` env var in prod
- RouterOS script requires RouterOS 7+ for `/tool/fetch` HTTP support
- JWT stored in `localStorage` (SPA constraint) — token key is `"token"`
- Dark-first UI — no light theme toggle needed
- Max voucher batch: 200 (already enforced in backend)
- Python agent: runs as systemd service, reads `.env` from project root

---

## File Map

**Modified:**
- `backend/routers/dashboard.py` — fill in `GET /dashboard/summary`

**Created — Sync Agent:**
- `sync-agent/agent.py` — polling loop, calls mikrotik + backend
- `sync-agent/requirements.txt` — agent dependencies
- `sync-agent/mikrotik-sync.service` — systemd unit
- `sync-agent/mikrotik_push.rsc` — RouterOS backup script
- `sync-agent/tests/test_agent.py` — unit tests with mocks

**Created — Frontend:**
- `frontend/package.json`
- `frontend/vite.config.ts`
- `frontend/tsconfig.json`
- `frontend/index.html`
- `frontend/tailwind.config.ts`
- `frontend/postcss.config.js`
- `frontend/components.json`
- `frontend/src/main.tsx`
- `frontend/src/App.tsx`
- `frontend/src/test/setup.ts`
- `frontend/src/api/client.ts` — Axios instance with JWT interceptor
- `frontend/src/api/auth.ts`
- `frontend/src/api/dashboard.ts`
- `frontend/src/api/vouchers.ts`
- `frontend/src/api/sessions.ts`
- `frontend/src/context/AuthContext.tsx`
- `frontend/src/components/Layout.tsx`
- `frontend/src/components/StatCard.tsx`
- `frontend/src/components/VoucherTable.tsx`
- `frontend/src/components/SessionTable.tsx`
- `frontend/src/components/GenerateModal.tsx`
- `frontend/src/components/ExportButtons.tsx`
- `frontend/src/pages/Login.tsx`
- `frontend/src/pages/Dashboard.tsx`
- `frontend/src/pages/Vouchers.tsx`
- `frontend/src/pages/Sessions.tsx`

---

## Task 1: Dashboard Summary Endpoint

**Files:**
- Modify: `backend/routers/dashboard.py`
- Modify: `backend/main.py` (already imports dashboard router — verify only)
- Test: `backend/tests/test_dashboard.py`

**Interfaces:**
- Produces: `GET /dashboard/summary → DashboardSummary` (schema already in `backend/schemas.py`)
- Consumes: `Voucher`, `HotspotSession` models from `backend/models.py`; `get_current_user` from `backend/dependencies.py`

- [ ] **Step 1: Write the failing test**

```python
# backend/tests/test_dashboard.py
import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch, MagicMock
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))

from backend.main import app

client = TestClient(app)

def auth_headers(token="testtoken"):
    return {"Authorization": f"Bearer {token}"}

@patch("backend.dependencies.get_current_user", return_value="admin")
@patch("backend.routers.dashboard.get_db")
def test_dashboard_summary_returns_counts(mock_db, mock_user):
    db = MagicMock()
    # total vouchers = 10, active = 7, sessions = 3, distinct profiles = 2
    db.query.return_value.count.side_effect = [10, 7, 3]
    db.query.return_value.filter.return_value.count.side_effect = [7]
    db.query.return_value.distinct.return_value.count.return_value = 2
    mock_db.return_value.__enter__ = lambda s: db
    mock_db.return_value.__exit__ = MagicMock(return_value=False)

    # Use the conftest DB override instead
    pass  # actual test below uses conftest pattern

def test_dashboard_summary_unauthenticated():
    resp = client.get("/dashboard/summary")
    assert resp.status_code == 401
```

> Note: the existing `conftest.py` sets up a test DB. Use the pattern from `backend/tests/conftest.py`. Write a simpler integration test:

```python
# backend/tests/test_dashboard.py
from backend.tests.conftest import client, db_session  # noqa: F401

def test_dashboard_summary_unauthenticated(client):
    resp = client.get("/dashboard/summary")
    assert resp.status_code == 401

def test_dashboard_summary_authenticated(client, db_session):
    # login first
    login = client.post("/auth/login", json={"username": "admin", "password": "testpassword"})
    assert login.status_code == 200
    token = login.json()["access_token"]

    resp = client.get("/dashboard/summary", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    data = resp.json()
    assert "total_vouchers" in data
    assert "active_vouchers" in data
    assert "active_sessions" in data
    assert "profiles_count" in data
    assert all(isinstance(v, int) for v in data.values())
```

- [ ] **Step 2: Read conftest.py to confirm test setup pattern**

```bash
cat backend/tests/conftest.py
```

Check what `client` fixture and `ADMIN_PASSWORD` env var are set to in tests.

- [ ] **Step 3: Run test to verify it fails**

```bash
cd C:\Users\HP\mikrotik-voucher-system
python -m pytest backend/tests/test_dashboard.py -v
```

Expected: FAIL — `404` on `/dashboard/summary` (router body is empty)

- [ ] **Step 4: Implement dashboard router**

```python
# backend/routers/dashboard.py
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import get_current_user
from ..models import Voucher, HotspotSession
from ..schemas import DashboardSummary

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard/summary", response_model=DashboardSummary)
def summary(db: Session = Depends(get_db), _=Depends(get_current_user)):
    total = db.query(Voucher).count()
    active = db.query(Voucher).filter(Voucher.is_active == True).count()
    sessions = db.query(HotspotSession).count()
    profiles = db.query(Voucher.profile).distinct().count()
    return DashboardSummary(
        total_vouchers=total,
        active_vouchers=active,
        active_sessions=sessions,
        profiles_count=profiles,
    )
```

- [ ] **Step 5: Run tests**

```bash
python -m pytest backend/tests/test_dashboard.py -v
```

Expected: PASS

- [ ] **Step 6: Smoke-test manually**

```bash
cd backend && uvicorn backend.main:app --reload
# In another terminal:
curl -X POST http://localhost:8000/auth/login -H "Content-Type: application/json" -d '{"username":"boss","password":"changeme_strong_password"}'
# Copy token, then:
curl http://localhost:8000/dashboard/summary -H "Authorization: Bearer <token>"
```

Expected: `{"total_vouchers":0,"active_vouchers":0,"active_sessions":0,"profiles_count":0}`

- [ ] **Step 7: Commit**

```bash
git add backend/routers/dashboard.py backend/tests/test_dashboard.py
git commit -m "feat: implement GET /dashboard/summary endpoint"
```

---

## Task 2: Sync Agent — Python Script

**Files:**
- Create: `sync-agent/agent.py`
- Create: `sync-agent/requirements.txt`
- Create: `sync-agent/tests/__init__.py`
- Create: `sync-agent/tests/test_agent.py`

**Interfaces:**
- Consumes: `lib/mikrotik.py` functions `get_vouchers() → list[dict]` and `get_active_sessions() → list[dict]`
- Consumes env vars: `BACKEND_URL`, `SYNC_SECRET`, `MIKROTIK_HOST`, `MIKROTIK_USER`, `MIKROTIK_PASS`, `MIKROTIK_PORT`, `SYNC_INTERVAL` (optional, default 30)
- Produces: POSTs to `POST /sync/vouchers` and `POST /sync/sessions` with `X-Sync-Secret` header

- [ ] **Step 1: Create requirements.txt**

```
# sync-agent/requirements.txt
librouteros>=3.0.0
requests>=2.31.0
python-dotenv>=1.0.0
pytest>=8.0.0
```

- [ ] **Step 2: Write failing tests**

```python
# sync-agent/tests/__init__.py
# (empty)
```

```python
# sync-agent/tests/test_agent.py
import sys
import os
from pathlib import Path
from unittest.mock import patch, MagicMock, call

# Add project root and lib to path
root = Path(__file__).parent.parent.parent
sys.path.insert(0, str(root / "lib"))
sys.path.insert(0, str(root))

import pytest


def test_sync_once_posts_vouchers_and_sessions():
    """sync_once() calls get_vouchers + get_active_sessions and POSTs results."""
    fake_vouchers = [{"username": "ABC123", "profile": "1hour", "uptime_limit": None, "data_limit": None}]
    fake_sessions = [{"mac": "AA:BB:CC:DD:EE:FF", "ip": "10.0.0.1", "username": "ABC123", "uptime": "00:05:00", "idle_time": "00:00:10"}]

    with patch.dict(os.environ, {
        "BACKEND_URL": "http://localhost:8000",
        "SYNC_SECRET": "testsecret",
        "MIKROTIK_HOST": "192.168.88.1",
        "MIKROTIK_USER": "admin",
        "MIKROTIK_PASS": "pass",
    }):
        with patch("mikrotik.get_vouchers", return_value=fake_vouchers) as mv, \
             patch("mikrotik.get_active_sessions", return_value=fake_sessions) as ms, \
             patch("requests.post") as mp:

            mp.return_value.raise_for_status = MagicMock()

            from sync_agent.agent import sync_once
            sync_once()

            assert mv.called
            assert ms.called
            assert mp.call_count == 2

            voucher_call = mp.call_args_list[0]
            assert "/sync/vouchers" in voucher_call[0][0]
            assert voucher_call[1]["json"] == {"vouchers": fake_vouchers}
            assert voucher_call[1]["headers"]["X-Sync-Secret"] == "testsecret"

            session_call = mp.call_args_list[1]
            assert "/sync/sessions" in session_call[0][0]
            assert session_call[1]["json"] == {"sessions": fake_sessions}


def test_sync_once_survives_mikrotik_failure():
    """sync_once() does not raise if MikroTik is unreachable."""
    with patch.dict(os.environ, {
        "BACKEND_URL": "http://localhost:8000",
        "SYNC_SECRET": "testsecret",
        "MIKROTIK_HOST": "192.168.88.1",
        "MIKROTIK_USER": "admin",
        "MIKROTIK_PASS": "pass",
    }):
        with patch("mikrotik.get_vouchers", side_effect=Exception("Connection refused")), \
             patch("mikrotik.get_active_sessions", side_effect=Exception("Connection refused")), \
             patch("requests.post") as mp:

            from sync_agent.agent import sync_once
            sync_once()  # must not raise

            assert not mp.called  # no POST if fetch failed


def test_sync_once_survives_backend_failure():
    """sync_once() does not raise if backend returns error."""
    import requests as req_module

    with patch.dict(os.environ, {
        "BACKEND_URL": "http://localhost:8000",
        "SYNC_SECRET": "testsecret",
        "MIKROTIK_HOST": "192.168.88.1",
        "MIKROTIK_USER": "admin",
        "MIKROTIK_PASS": "pass",
    }):
        with patch("mikrotik.get_vouchers", return_value=[]), \
             patch("mikrotik.get_active_sessions", return_value=[]), \
             patch("requests.post") as mp:

            mp.return_value.raise_for_status = MagicMock(side_effect=req_module.HTTPError("502"))

            from sync_agent.agent import sync_once
            sync_once()  # must not raise
```

- [ ] **Step 3: Run tests to verify they fail**

```bash
cd C:\Users\HP\mikrotik-voucher-system
python -m pytest sync-agent/tests/test_agent.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'sync_agent'`

- [ ] **Step 4: Create agent.py**

```python
# sync-agent/agent.py
"""
MikroTik Voucher Sync Agent
Polls MikroTik every SYNC_INTERVAL seconds and POSTs to backend /sync/* endpoints.
Reads .env from project root.
"""
import os
import sys
import time
import logging
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(dotenv_path=Path(__file__).parent.parent / ".env")

# Add lib/ to path so `import mikrotik` works
sys.path.insert(0, str(Path(__file__).parent.parent / "lib"))

import requests
import mikrotik

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
)
log = logging.getLogger(__name__)

BACKEND_URL = os.environ["BACKEND_URL"].rstrip("/")
SYNC_SECRET = os.environ["SYNC_SECRET"]
INTERVAL = int(os.environ.get("SYNC_INTERVAL", "30"))
HEADERS = {"X-Sync-Secret": SYNC_SECRET, "Content-Type": "application/json"}


def sync_once() -> None:
    try:
        vouchers = mikrotik.get_vouchers()
        r = requests.post(
            f"{BACKEND_URL}/sync/vouchers",
            json={"vouchers": vouchers},
            headers=HEADERS,
            timeout=10,
        )
        r.raise_for_status()
        log.info("Synced %d vouchers", len(vouchers))
    except Exception as exc:
        log.error("Voucher sync failed: %s", exc)

    try:
        sessions = mikrotik.get_active_sessions()
        r = requests.post(
            f"{BACKEND_URL}/sync/sessions",
            json={"sessions": sessions},
            headers=HEADERS,
            timeout=10,
        )
        r.raise_for_status()
        log.info("Synced %d sessions", len(sessions))
    except Exception as exc:
        log.error("Session sync failed: %s", exc)


if __name__ == "__main__":
    log.info("Sync agent starting — interval=%ds, backend=%s", INTERVAL, BACKEND_URL)
    while True:
        sync_once()
        time.sleep(INTERVAL)
```

- [ ] **Step 5: Create `sync-agent/__init__.py` so tests can import as package**

```python
# sync-agent/__init__.py
# (empty)
```

> Note: hyphen in directory name prevents Python from importing it as `sync-agent`. Tests import as `sync_agent` — rename the folder or add a path hack. The test already inserts root into sys.path; also add sync-agent dir directly:

Add to top of `sync-agent/tests/test_agent.py` after the existing sys.path lines:
```python
sys.path.insert(0, str(root / "sync-agent"))
```
And change the import to:
```python
from agent import sync_once
```
Update all three test functions: `from agent import sync_once`

- [ ] **Step 6: Run tests**

```bash
python -m pytest sync-agent/tests/test_agent.py -v
```

Expected: all 3 PASS

- [ ] **Step 7: Commit**

```bash
git add sync-agent/agent.py sync-agent/requirements.txt sync-agent/tests/
git commit -m "feat: add sync agent with MikroTik polling and backend POST"
```

---

## Task 3: Sync Agent — Deployment Files

**Files:**
- Create: `sync-agent/mikrotik-sync.service`
- Create: `sync-agent/mikrotik_push.rsc`
- No automated tests (deployment/config files)

**Interfaces:**
- Consumes: `sync-agent/agent.py` (systemd) and `/ip/hotspot` RouterOS API (rsc script)
- Produces: both write to `POST /sync/vouchers` and `POST /sync/sessions`

- [ ] **Step 1: Create systemd unit**

```ini
# sync-agent/mikrotik-sync.service
[Unit]
Description=MikroTik Voucher Sync Agent
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/mikrotik-voucher-system
EnvironmentFile=/opt/mikrotik-voucher-system/.env
ExecStart=/opt/mikrotik-voucher-system/venv/bin/python /opt/mikrotik-voucher-system/sync-agent/agent.py
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
```

> **Install instructions (run on VPS):**
> ```bash
> sudo cp sync-agent/mikrotik-sync.service /etc/systemd/system/
> sudo systemctl daemon-reload
> sudo systemctl enable mikrotik-sync
> sudo systemctl start mikrotik-sync
> sudo journalctl -u mikrotik-sync -f  # watch logs
> ```

- [ ] **Step 2: Create RouterOS backup script**

```routeros
# sync-agent/mikrotik_push.rsc
# RouterOS 7+ required (/tool/fetch HTTP POST support)
# Install: paste into RouterOS terminal, then schedule:
#   /system/scheduler add name=voucher-sync interval=5m on-event=voucher-sync-job
#
# BEFORE INSTALLING: replace BACKEND_URL and SYNC_SECRET values below.

:global backendUrl "http://YOUR_VPS_IP:8000"
:global syncSecret "your_shared_secret_change_this"

# --- Sync vouchers ---
:local vData "["
:local sep ""
:foreach u in=[/ip hotspot user find] do={
    :local n [/ip hotspot user get $u name]
    :local p [/ip hotspot user get $u profile]
    :set vData ($vData . $sep . \
        "{\"username\":\"" . $n . "\"," . \
        "\"profile\":\"" . $p . "\"," . \
        "\"uptime_limit\":null,\"data_limit\":null}")
    :set sep ","
}
:set vData ($vData . "]")

/tool/fetch \
    url=($backendUrl . "/sync/vouchers") \
    http-method=post \
    http-header-field=("X-Sync-Secret: " . $syncSecret . ",Content-Type: application/json") \
    http-data=("{\"vouchers\":" . $vData . "}") \
    keep-result=no

# --- Sync active sessions ---
:local sData "["
:set sep ""
:foreach s in=[/ip hotspot active find] do={
    :local mac [/ip hotspot active get $s mac-address]
    :local ip  [/ip hotspot active get $s address]
    :local un  [/ip hotspot active get $s user]
    :set sData ($sData . $sep . \
        "{\"mac\":\"" . $mac . "\"," . \
        "\"ip\":\"" . $ip . "\"," . \
        "\"username\":\"" . $un . "\"," . \
        "\"uptime\":null,\"idle_time\":null}")
    :set sep ","
}
:set sData ($sData . "]")

/tool/fetch \
    url=($backendUrl . "/sync/sessions") \
    http-method=post \
    http-header-field=("X-Sync-Secret: " . $syncSecret . ",Content-Type: application/json") \
    http-data=("{\"sessions\":" . $sData . "}") \
    keep-result=no
```

> **Router setup:**
> ```
> # In RouterOS terminal — paste script body as a function named "voucher-sync-job"
> /system/script add name=voucher-sync-job source=<paste script above>
> /system/scheduler add name=voucher-sync interval=5m on-event="/system/script run voucher-sync-job"
> ```

- [ ] **Step 3: Commit**

```bash
git add sync-agent/mikrotik-sync.service sync-agent/mikrotik_push.rsc
git commit -m "feat: add systemd unit and RouterOS backup sync script"
```

---

## Task 4: Frontend Scaffold

**Files:**
- Create: `frontend/package.json`
- Create: `frontend/vite.config.ts`
- Create: `frontend/tsconfig.json`
- Create: `frontend/tsconfig.node.json`
- Create: `frontend/index.html`
- Create: `frontend/tailwind.config.ts`
- Create: `frontend/postcss.config.js`
- Create: `frontend/components.json`
- Create: `frontend/src/main.tsx`
- Create: `frontend/src/index.css`
- Create: `frontend/src/test/setup.ts`
- Create: `frontend/.env.example`

**Interfaces:**
- Produces: runnable Vite dev server at `http://localhost:5173`; vitest test runner

- [ ] **Step 1: Create package.json**

```json
{
  "name": "mikrotik-voucher-frontend",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "axios": "^1.7.0",
    "class-variance-authority": "^0.7.0",
    "clsx": "^2.1.1",
    "jspdf": "^2.5.1",
    "jspdf-autotable": "^3.8.0",
    "lucide-react": "^0.462.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-router-dom": "^6.26.0",
    "sonner": "^1.5.0",
    "tailwind-merge": "^2.5.0",
    "@radix-ui/react-dialog": "^1.1.0",
    "@radix-ui/react-label": "^2.1.0",
    "@radix-ui/react-select": "^2.1.0",
    "@radix-ui/react-slot": "^1.1.0",
    "@radix-ui/react-separator": "^1.1.0"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.0",
    "@testing-library/react": "^16.0.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "autoprefixer": "^10.4.20",
    "jsdom": "^25.0.0",
    "postcss": "^8.4.47",
    "tailwindcss": "^3.4.0",
    "typescript": "^5.6.0",
    "vite": "^5.4.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Create vite.config.ts**

```typescript
/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
})
```

- [ ] **Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"],
  "references": [{ "path": "./tsconfig.node.json" }]
}
```

- [ ] **Step 4: Create tsconfig.node.json**

```json
{
  "compilerOptions": {
    "composite": true,
    "skipLibCheck": true,
    "module": "ESNext",
    "moduleResolution": "bundler",
    "allowSyntheticDefaultImports": true
  },
  "include": ["vite.config.ts"]
}
```

- [ ] **Step 5: Create tailwind.config.ts**

```typescript
import type { Config } from 'tailwindcss'

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
    },
  },
  plugins: [],
} satisfies Config
```

- [ ] **Step 6: Create postcss.config.js**

```javascript
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
}
```

- [ ] **Step 7: Create components.json (shadcn config)**

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "default",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "tailwind.config.ts",
    "css": "src/index.css",
    "baseColor": "slate",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@/components",
    "utils": "src/lib/utils"
  }
}
```

- [ ] **Step 8: Create index.html**

```html
<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>MikroTik Voucher Manager</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 9: Create src/index.css**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    --background: 222.2 84% 4.9%;
    --foreground: 210 40% 98%;
    --card: 222.2 84% 4.9%;
    --card-foreground: 210 40% 98%;
    --primary: 210 40% 98%;
    --primary-foreground: 222.2 47.4% 11.2%;
    --muted: 217.2 32.6% 17.5%;
    --muted-foreground: 215 20.2% 65.1%;
    --border: 217.2 32.6% 17.5%;
    --accent: 217.2 32.6% 17.5%;
    --accent-foreground: 210 40% 98%;
    --destructive: 0 62.8% 30.6%;
    --destructive-foreground: 210 40% 98%;
    --radius: 0.5rem;
  }
}

@layer base {
  * { @apply border-border; }
  body { @apply bg-background text-foreground; }
}
```

- [ ] **Step 10: Create src/test/setup.ts**

```typescript
import '@testing-library/jest-dom'
```

- [ ] **Step 11: Create src/main.tsx (placeholder — App built in Task 7)**

```tsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <div className="p-8 text-white">MikroTik Voucher Manager</div>
  </React.StrictMode>
)
```

- [ ] **Step 12: Create .env.example**

```
VITE_API_URL=http://localhost:8000
```

- [ ] **Step 13: Install dependencies**

```bash
cd C:\Users\HP\mikrotik-voucher-system\frontend
npm install
```

Expected: `node_modules/` created, no errors

- [ ] **Step 14: Verify dev server starts**

```bash
npm run dev
```

Expected: `Local: http://localhost:5173` — open in browser, see "MikroTik Voucher Manager"

- [ ] **Step 15: Verify test runner works**

```bash
npm test
```

Expected: "No test files found" — that's fine, setup works

- [ ] **Step 16: Create src/lib/utils.ts (required by shadcn components)**

```typescript
// src/lib/utils.ts
import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

- [ ] **Step 17: Commit**

```bash
cd C:\Users\HP\mikrotik-voucher-system
git add frontend/
git commit -m "feat: scaffold React + Vite + Tailwind frontend"
```

---

## Task 5: API Layer + AuthContext

**Files:**
- Create: `frontend/src/api/client.ts`
- Create: `frontend/src/api/auth.ts`
- Create: `frontend/src/api/dashboard.ts`
- Create: `frontend/src/api/vouchers.ts`
- Create: `frontend/src/api/sessions.ts`
- Create: `frontend/src/context/AuthContext.tsx`
- Create: `frontend/src/api/__tests__/auth.test.ts`
- Create: `frontend/src/context/__tests__/AuthContext.test.tsx`

**Interfaces:**
- Produces:
  - `client` — Axios instance (default export from `client.ts`)
  - `login(username, password) → Promise<{access_token: string}>`
  - `getDashboardSummary() → Promise<DashboardSummary>`
  - `getVouchers(profile?, isActive?) → Promise<Voucher[]>`
  - `getProfiles() → Promise<string[]>`
  - `generateVouchers(req) → Promise<GeneratedVoucher[]>`
  - `revokeVoucher(username) → Promise<void>`
  - `getActiveSessions() → Promise<Session[]>`
  - `useAuth() → { token, login, logout }`
- Consumes: nothing from prior frontend tasks

- [ ] **Step 1: Write failing tests for login API**

```typescript
// frontend/src/api/__tests__/auth.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../client', () => ({
  default: {
    post: vi.fn(),
  },
}))

import client from '../client'
import { login } from '../auth'

describe('login', () => {
  beforeEach(() => vi.clearAllMocks())

  it('posts credentials and returns token', async () => {
    (client.post as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: { access_token: 'abc123', token_type: 'bearer' },
    })

    const result = await login('admin', 'pass')

    expect(client.post).toHaveBeenCalledWith('/auth/login', {
      username: 'admin',
      password: 'pass',
    })
    expect(result).toEqual({ access_token: 'abc123', token_type: 'bearer' })
  })
})
```

- [ ] **Step 2: Write failing test for AuthContext**

```tsx
// frontend/src/context/__tests__/AuthContext.test.tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthProvider, useAuth } from '../AuthContext'

vi.mock('../../api/auth', () => ({
  login: vi.fn().mockResolvedValue({ access_token: 'tok123' }),
}))

function TestConsumer() {
  const { token, login, logout } = useAuth()
  return (
    <div>
      <span data-testid="token">{token ?? 'null'}</span>
      <button onClick={() => login('u', 'p')}>login</button>
      <button onClick={logout}>logout</button>
    </div>
  )
}

describe('AuthContext', () => {
  beforeEach(() => localStorage.clear())

  it('starts with null token when localStorage empty', () => {
    render(<AuthProvider><TestConsumer /></AuthProvider>)
    expect(screen.getByTestId('token').textContent).toBe('null')
  })

  it('sets token after login', async () => {
    render(<AuthProvider><TestConsumer /></AuthProvider>)
    await act(async () => {
      await userEvent.click(screen.getByText('login'))
    })
    expect(screen.getByTestId('token').textContent).toBe('tok123')
    expect(localStorage.getItem('token')).toBe('tok123')
  })

  it('clears token after logout', async () => {
    localStorage.setItem('token', 'existing')
    render(<AuthProvider><TestConsumer /></AuthProvider>)
    await act(async () => {
      await userEvent.click(screen.getByText('logout'))
    })
    expect(screen.getByTestId('token').textContent).toBe('null')
    expect(localStorage.getItem('token')).toBeNull()
  })
})
```

> Also add `@testing-library/user-event` to devDependencies in package.json and run `npm install`.

- [ ] **Step 3: Run tests to verify they fail**

```bash
cd frontend && npm test
```

Expected: FAIL — modules not found

- [ ] **Step 4: Create src/api/client.ts**

```typescript
// src/api/client.ts
import axios from 'axios'

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000',
})

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

client.interceptors.response.use(
  (r) => r,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export default client
```

- [ ] **Step 5: Create src/api/auth.ts**

```typescript
// src/api/auth.ts
import client from './client'

export interface TokenResponse {
  access_token: string
  token_type: string
}

export async function login(username: string, password: string): Promise<TokenResponse> {
  const { data } = await client.post<TokenResponse>('/auth/login', { username, password })
  return data
}
```

- [ ] **Step 6: Create src/api/dashboard.ts**

```typescript
// src/api/dashboard.ts
import client from './client'

export interface DashboardSummary {
  total_vouchers: number
  active_vouchers: number
  active_sessions: number
  profiles_count: number
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const { data } = await client.get<DashboardSummary>('/dashboard/summary')
  return data
}
```

- [ ] **Step 7: Create src/api/vouchers.ts**

```typescript
// src/api/vouchers.ts
import client from './client'

export interface Voucher {
  id: number
  username: string
  password: string | null
  profile: string
  uptime_limit: string | null
  data_limit: string | null
  is_active: boolean
  used_by: string | null
  used_at: string | null
  created_at: string
}

export interface GenerateRequest {
  profile: string
  quantity: number
  prefix: string
  uptime_limit: string | null
  data_limit: string | null
}

export interface GeneratedVoucher {
  username: string
  password: string
}

export async function getVouchers(params?: {
  profile?: string
  is_active?: boolean
}): Promise<Voucher[]> {
  const { data } = await client.get<Voucher[]>('/vouchers', { params })
  return data
}

export async function getProfiles(): Promise<string[]> {
  const { data } = await client.get<{ profiles: string[] }>('/vouchers/profiles')
  return data.profiles
}

export async function generateVouchers(req: GenerateRequest): Promise<GeneratedVoucher[]> {
  const { data } = await client.post<GeneratedVoucher[]>('/vouchers/generate', req)
  return data
}

export async function revokeVoucher(username: string): Promise<void> {
  await client.delete(`/vouchers/${encodeURIComponent(username)}`)
}
```

- [ ] **Step 8: Create src/api/sessions.ts**

```typescript
// src/api/sessions.ts
import client from './client'

export interface Session {
  id: number
  mac: string
  ip: string | null
  username: string | null
  uptime: string | null
  idle_time: string | null
  synced_at: string
}

export async function getActiveSessions(): Promise<Session[]> {
  const { data } = await client.get<Session[]>('/sessions/active')
  return data
}
```

- [ ] **Step 9: Create src/context/AuthContext.tsx**

```tsx
// src/context/AuthContext.tsx
import { createContext, useContext, useState, ReactNode } from 'react'
import { login as apiLogin } from '../api/auth'

interface AuthContextType {
  token: string | null
  login: (username: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'))

  async function login(username: string, password: string) {
    const { access_token } = await apiLogin(username, password)
    localStorage.setItem('token', access_token)
    setToken(access_token)
  }

  function logout() {
    localStorage.removeItem('token')
    setToken(null)
  }

  return (
    <AuthContext.Provider value={{ token, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
```

- [ ] **Step 10: Add user-event to package.json devDependencies and install**

```bash
cd frontend
npm install --save-dev @testing-library/user-event
```

- [ ] **Step 11: Run tests**

```bash
npm test
```

Expected: all tests PASS

- [ ] **Step 12: Commit**

```bash
cd C:\Users\HP\mikrotik-voucher-system
git add frontend/src/api/ frontend/src/context/ frontend/src/lib/
git commit -m "feat: add API layer, types, and AuthContext"
```

---

## Task 6: shadcn/ui Components (Button, Card, Badge, Dialog, Input, Label, Select, Table)

**Files:**
- Create: `frontend/src/components/ui/button.tsx`
- Create: `frontend/src/components/ui/card.tsx`
- Create: `frontend/src/components/ui/badge.tsx`
- Create: `frontend/src/components/ui/dialog.tsx`
- Create: `frontend/src/components/ui/input.tsx`
- Create: `frontend/src/components/ui/label.tsx`
- Create: `frontend/src/components/ui/select.tsx`
- Create: `frontend/src/components/ui/table.tsx`
- Create: `frontend/src/components/ui/separator.tsx`

**Interfaces:**
- Produces: reusable UI primitives consumed by all page components

- [ ] **Step 1: Generate shadcn components via CLI**

```bash
cd frontend
npx shadcn@latest add button card badge dialog input label select table separator --yes
```

> This creates `src/components/ui/` with all components. If CLI prompts for overwrite on existing files, accept all.

Expected: `src/components/ui/` directory populated with `.tsx` files

- [ ] **Step 2: Verify components render**

```bash
npm run build
```

Expected: builds without TypeScript errors

- [ ] **Step 3: Commit**

```bash
cd C:\Users\HP\mikrotik-voucher-system
git add frontend/src/components/ui/
git commit -m "feat: add shadcn/ui component primitives"
```

---

## Task 7: Layout + Routing

**Files:**
- Create: `frontend/src/components/Layout.tsx`
- Modify: `frontend/src/main.tsx`
- Create: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `useAuth()` from `AuthContext`; React Router `Outlet`, `Navigate`, `NavLink`
- Produces: `<Layout>` with sidebar nav; `<App>` with route config; protected route guard

- [ ] **Step 1: Create Layout.tsx**

```tsx
// src/components/Layout.tsx
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Ticket, Wifi, LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { cn } from '../lib/utils'

const nav = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/vouchers', label: 'Vouchers', icon: Ticket },
  { to: '/sessions', label: 'Sessions', icon: Wifi },
]

export function Layout() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <div className="flex h-screen bg-background">
      <aside className="w-56 flex flex-col border-r border-border bg-card">
        <div className="px-6 py-5 border-b border-border">
          <span className="font-bold text-sm text-foreground">MikroTik Vouchers</span>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                )
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-border">
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 px-3 py-2 rounded-md text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-auto p-6">
        <Outlet />
      </main>
    </div>
  )
}
```

- [ ] **Step 2: Create App.tsx**

```tsx
// src/App.tsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AuthProvider, useAuth } from './context/AuthContext'
import { Layout } from './components/Layout'
import { Login } from './pages/Login'
import { Dashboard } from './pages/Dashboard'
import { Vouchers } from './pages/Vouchers'
import { Sessions } from './pages/Sessions'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { token } = useAuth()
  return token ? <>{children}</> : <Navigate to="/login" replace />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/vouchers" element={<Vouchers />} />
        <Route path="/sessions" element={<Sessions />} />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  )
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
        <Toaster richColors position="top-right" />
      </BrowserRouter>
    </AuthProvider>
  )
}
```

- [ ] **Step 3: Update main.tsx**

```tsx
// src/main.tsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import { App } from './App'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
```

- [ ] **Step 4: Create placeholder page stubs (so App.tsx compiles)**

```tsx
// src/pages/Login.tsx — placeholder, replaced in Task 8
export function Login() { return <div>Login</div> }
```
```tsx
// src/pages/Dashboard.tsx — placeholder, replaced in Task 9
export function Dashboard() { return <div>Dashboard</div> }
```
```tsx
// src/pages/Vouchers.tsx — placeholder, replaced in Task 11
export function Vouchers() { return <div>Vouchers</div> }
```
```tsx
// src/pages/Sessions.tsx — placeholder, replaced in Task 10
export function Sessions() { return <div>Sessions</div> }
```

- [ ] **Step 5: Verify it compiles and dev server runs**

```bash
cd frontend && npm run dev
```

Open `http://localhost:5173` — should redirect to `/login`, show "Login" text.

- [ ] **Step 6: Commit**

```bash
cd C:\Users\HP\mikrotik-voucher-system
git add frontend/src/App.tsx frontend/src/main.tsx frontend/src/components/Layout.tsx frontend/src/pages/
git commit -m "feat: add routing, layout sidebar, and page stubs"
```

---

## Task 8: Login Page

**Files:**
- Modify: `frontend/src/pages/Login.tsx`

**Interfaces:**
- Consumes: `useAuth().login()`, React Router `useNavigate`
- Produces: functional login form, redirects to `/dashboard` on success, shows error on failure

- [ ] **Step 1: Implement Login.tsx**

```tsx
// src/pages/Login.tsx
import { useState, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'

export function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(username, password)
      navigate('/dashboard')
    } catch {
      setError('Invalid credentials')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-center text-lg">MikroTik Voucher Manager</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {error && (
              <p className="text-sm text-destructive-foreground bg-destructive px-3 py-2 rounded-md">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
```

- [ ] **Step 2: Manual test**

```bash
cd frontend && npm run dev
```

1. Open `http://localhost:5173`
2. Should land on `/login`
3. Enter wrong credentials → "Invalid credentials" appears
4. Enter correct credentials (boss / changeme_strong_password) → redirects to `/dashboard`

- [ ] **Step 3: Commit**

```bash
cd C:\Users\HP\mikrotik-voucher-system
git add frontend/src/pages/Login.tsx
git commit -m "feat: add login page with error handling"
```

---

## Task 9: Dashboard Page

**Files:**
- Create: `frontend/src/components/StatCard.tsx`
- Modify: `frontend/src/pages/Dashboard.tsx`

**Interfaces:**
- Consumes: `getDashboardSummary()` from `api/dashboard.ts`
- Produces: `<StatCard label value icon>` component; Dashboard page with 4 cards, 30s auto-refresh

- [ ] **Step 1: Create StatCard.tsx**

```tsx
// src/components/StatCard.tsx
import { LucideIcon } from 'lucide-react'
import { Card, CardContent } from './ui/card'

interface StatCardProps {
  label: string
  value: number | string
  icon: LucideIcon
}

export function StatCard({ label, value, icon: Icon }: StatCardProps) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-6">
        <div className="rounded-md bg-accent p-2">
          <Icon size={20} className="text-accent-foreground" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold">{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}
```

- [ ] **Step 2: Implement Dashboard.tsx**

```tsx
// src/pages/Dashboard.tsx
import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Ticket, Wifi, Users, Layers } from 'lucide-react'
import { toast } from 'sonner'
import { getDashboardSummary, DashboardSummary } from '../api/dashboard'
import { StatCard } from '../components/StatCard'
import { Button } from '../components/ui/button'

export function Dashboard() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null)

  const load = useCallback(async () => {
    try {
      setSummary(await getDashboardSummary())
    } catch {
      toast.error('Failed to load dashboard data')
    }
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(load, 30_000)
    return () => clearInterval(id)
  }, [load])

  const s = summary

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Refreshes every 30 seconds</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Vouchers" value={s?.total_vouchers ?? '—'} icon={Ticket} />
        <StatCard label="Active Vouchers" value={s?.active_vouchers ?? '—'} icon={Users} />
        <StatCard label="Active Sessions" value={s?.active_sessions ?? '—'} icon={Wifi} />
        <StatCard label="Profiles" value={s?.profiles_count ?? '—'} icon={Layers} />
      </div>

      <div className="flex gap-3">
        <Button asChild variant="outline">
          <Link to="/vouchers">Manage Vouchers →</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/sessions">View Sessions →</Link>
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Manual test**

Start backend: `cd backend && uvicorn backend.main:app --reload`
Start frontend: `cd frontend && npm run dev`

Login → Dashboard should show 4 stat cards with numbers (all 0 if no data yet).

- [ ] **Step 4: Commit**

```bash
cd C:\Users\HP\mikrotik-voucher-system
git add frontend/src/components/StatCard.tsx frontend/src/pages/Dashboard.tsx
git commit -m "feat: add dashboard page with live stat cards"
```

---

## Task 10: Sessions Page

**Files:**
- Create: `frontend/src/components/SessionTable.tsx`
- Modify: `frontend/src/pages/Sessions.tsx`

**Interfaces:**
- Consumes: `getActiveSessions()` from `api/sessions.ts`; `Session` type
- Produces: auto-refreshing sessions table

- [ ] **Step 1: Create SessionTable.tsx**

```tsx
// src/components/SessionTable.tsx
import { Session } from '../api/sessions'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from './ui/table'

interface Props {
  sessions: Session[]
}

export function SessionTable({ sessions }: Props) {
  if (sessions.length === 0) {
    return <p className="text-sm text-muted-foreground py-8 text-center">No active sessions</p>
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>MAC</TableHead>
          <TableHead>IP</TableHead>
          <TableHead>Username</TableHead>
          <TableHead>Uptime</TableHead>
          <TableHead>Idle</TableHead>
          <TableHead>Last Synced</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sessions.map((s) => (
          <TableRow key={s.mac}>
            <TableCell className="font-mono text-xs">{s.mac}</TableCell>
            <TableCell>{s.ip ?? '—'}</TableCell>
            <TableCell>{s.username ?? '—'}</TableCell>
            <TableCell>{s.uptime ?? '—'}</TableCell>
            <TableCell>{s.idle_time ?? '—'}</TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {new Date(s.synced_at).toLocaleTimeString()}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
```

- [ ] **Step 2: Implement Sessions.tsx**

```tsx
// src/pages/Sessions.tsx
import { useEffect, useState, useCallback } from 'react'
import { toast } from 'sonner'
import { getActiveSessions, Session } from '../api/sessions'
import { SessionTable } from '../components/SessionTable'

export function Sessions() {
  const [sessions, setSessions] = useState<Session[]>([])

  const load = useCallback(async () => {
    try {
      setSessions(await getActiveSessions())
    } catch {
      toast.error('Failed to load sessions — MikroTik may be unreachable')
    }
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(load, 30_000)
    return () => clearInterval(id)
  }, [load])

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Active Sessions</h1>
        <p className="text-sm text-muted-foreground">Live from MikroTik · refreshes every 30s</p>
      </div>
      <SessionTable sessions={sessions} />
    </div>
  )
}
```

- [ ] **Step 3: Manual test**

Navigate to `/sessions` — table shows "No active sessions" or real sessions from MikroTik.

- [ ] **Step 4: Commit**

```bash
cd C:\Users\HP\mikrotik-voucher-system
git add frontend/src/components/SessionTable.tsx frontend/src/pages/Sessions.tsx
git commit -m "feat: add sessions page with auto-refresh"
```

---

## Task 11: Voucher Table + Revoke

**Files:**
- Create: `frontend/src/components/VoucherTable.tsx`
- Modify: `frontend/src/pages/Vouchers.tsx` (partial — table + revoke only)

**Interfaces:**
- Consumes: `getVouchers()`, `revokeVoucher()` from `api/vouchers.ts`; `Voucher` type
- Produces: `<VoucherTable vouchers onRevoke>` component; Vouchers page with filter bar and revoke

- [ ] **Step 1: Create VoucherTable.tsx**

```tsx
// src/components/VoucherTable.tsx
import { useState } from 'react'
import { Eye, EyeOff, Trash2 } from 'lucide-react'
import { Voucher } from '../api/vouchers'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from './ui/table'

interface Props {
  vouchers: Voucher[]
  onRevoke: (username: string) => void
}

function PasswordCell({ password }: { password: string | null }) {
  const [show, setShow] = useState(false)
  if (!password) return <span className="text-muted-foreground">—</span>
  return (
    <span className="flex items-center gap-1 font-mono text-xs">
      {show ? password : '••••••••'}
      <button onClick={() => setShow((v) => !v)} className="text-muted-foreground hover:text-foreground">
        {show ? <EyeOff size={12} /> : <Eye size={12} />}
      </button>
    </span>
  )
}

export function VoucherTable({ vouchers, onRevoke }: Props) {
  if (vouchers.length === 0) {
    return <p className="text-sm text-muted-foreground py-8 text-center">No vouchers found</p>
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Username</TableHead>
          <TableHead>Password</TableHead>
          <TableHead>Profile</TableHead>
          <TableHead>Uptime</TableHead>
          <TableHead>Data</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Used By</TableHead>
          <TableHead>Created</TableHead>
          <TableHead></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {vouchers.map((v) => (
          <TableRow key={v.id}>
            <TableCell className="font-mono text-xs">{v.username}</TableCell>
            <TableCell><PasswordCell password={v.password} /></TableCell>
            <TableCell>{v.profile}</TableCell>
            <TableCell>{v.uptime_limit ?? '—'}</TableCell>
            <TableCell>{v.data_limit ?? '—'}</TableCell>
            <TableCell>
              <Badge variant={v.is_active ? 'default' : 'secondary'}>
                {v.is_active ? 'Active' : 'Revoked'}
              </Badge>
            </TableCell>
            <TableCell className="font-mono text-xs">{v.used_by ?? '—'}</TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {new Date(v.created_at).toLocaleDateString()}
            </TableCell>
            <TableCell>
              {v.is_active && (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    if (confirm(`Revoke voucher "${v.username}"?`)) onRevoke(v.username)
                  }}
                >
                  <Trash2 size={14} />
                </Button>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
```

- [ ] **Step 2: Implement Vouchers.tsx (table + filter + revoke, no generate/export yet)**

```tsx
// src/pages/Vouchers.tsx
import { useEffect, useState, useCallback } from 'react'
import { toast } from 'sonner'
import { getVouchers, revokeVoucher, Voucher } from '../api/vouchers'
import { VoucherTable } from '../components/VoucherTable'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'

export function Vouchers() {
  const [vouchers, setVouchers] = useState<Voucher[]>([])
  const [profileFilter, setProfileFilter] = useState('')
  const [activeFilter, setActiveFilter] = useState<boolean | undefined>(undefined)

  const load = useCallback(async () => {
    try {
      const data = await getVouchers({
        profile: profileFilter || undefined,
        is_active: activeFilter,
      })
      setVouchers(data)
    } catch {
      toast.error('Failed to load vouchers')
    }
  }, [profileFilter, activeFilter])

  useEffect(() => { load() }, [load])

  async function handleRevoke(username: string) {
    try {
      await revokeVoucher(username)
      toast.success(`Voucher "${username}" revoked`)
      load()
    } catch {
      toast.error('Failed to revoke voucher')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Vouchers</h1>
        <div className="flex gap-2">
          {/* Generate button added in Task 12 */}
          {/* Export buttons added in Task 13 */}
        </div>
      </div>

      <div className="flex gap-3">
        <Input
          placeholder="Filter by profile…"
          value={profileFilter}
          onChange={(e) => setProfileFilter(e.target.value)}
          className="max-w-[200px]"
        />
        <Button
          variant={activeFilter === true ? 'default' : 'outline'}
          size="sm"
          onClick={() => setActiveFilter(activeFilter === true ? undefined : true)}
        >
          Active
        </Button>
        <Button
          variant={activeFilter === false ? 'default' : 'outline'}
          size="sm"
          onClick={() => setActiveFilter(activeFilter === false ? undefined : false)}
        >
          Revoked
        </Button>
      </div>

      <VoucherTable vouchers={vouchers} onRevoke={handleRevoke} />
    </div>
  )
}
```

- [ ] **Step 3: Manual test**

Navigate to `/vouchers` — table shows vouchers (empty if none yet). Filter inputs work. Revoke button triggers confirm dialog.

- [ ] **Step 4: Commit**

```bash
cd C:\Users\HP\mikrotik-voucher-system
git add frontend/src/components/VoucherTable.tsx frontend/src/pages/Vouchers.tsx
git commit -m "feat: add voucher table with filter and revoke"
```

---

## Task 12: Generate Vouchers Modal

**Files:**
- Create: `frontend/src/components/GenerateModal.tsx`
- Modify: `frontend/src/pages/Vouchers.tsx` (add Generate button + modal + generated list)

**Interfaces:**
- Consumes: `generateVouchers()`, `getProfiles()` from `api/vouchers.ts`; `GeneratedVoucher` type
- Produces: `<GenerateModal open onClose onGenerated>` dialog component

- [ ] **Step 1: Create GenerateModal.tsx**

```tsx
// src/components/GenerateModal.tsx
import { useState, useEffect, FormEvent } from 'react'
import { Copy, Check } from 'lucide-react'
import { generateVouchers, getProfiles, GeneratedVoucher } from '../api/vouchers'
import { toast } from 'sonner'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from './ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from './ui/select'

interface Props {
  open: boolean
  onClose: () => void
  onGenerated: (vouchers: GeneratedVoucher[]) => void
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button onClick={copy} className="text-muted-foreground hover:text-foreground">
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </button>
  )
}

export function GenerateModal({ open, onClose, onGenerated }: Props) {
  const [profiles, setProfiles] = useState<string[]>([])
  const [profile, setProfile] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [prefix, setPrefix] = useState('')
  const [uptimeLimit, setUptimeLimit] = useState('')
  const [dataLimit, setDataLimit] = useState('')
  const [loading, setLoading] = useState(false)
  const [generated, setGenerated] = useState<GeneratedVoucher[]>([])

  useEffect(() => {
    if (!open) return
    getProfiles()
      .then(setProfiles)
      .catch(() => toast.error('Failed to load profiles from MikroTik'))
  }, [open])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!profile) { toast.error('Select a profile'); return }
    setLoading(true)
    try {
      const result = await generateVouchers({
        profile,
        quantity,
        prefix,
        uptime_limit: uptimeLimit || null,
        data_limit: dataLimit || null,
      })
      setGenerated(result)
      onGenerated(result)
      toast.success(`Generated ${result.length} vouchers`)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Generation failed'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  function handleClose() {
    setGenerated([])
    setProfile('')
    setQuantity(1)
    setPrefix('')
    setUptimeLimit('')
    setDataLimit('')
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Generate Vouchers</DialogTitle>
        </DialogHeader>

        {generated.length === 0 ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <Label>Profile</Label>
              <Select value={profile} onValueChange={setProfile}>
                <SelectTrigger>
                  <SelectValue placeholder="Select profile…" />
                </SelectTrigger>
                <SelectContent>
                  {profiles.map((p) => (
                    <SelectItem key={p} value={p}>{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Quantity (1–200)</Label>
                <Input
                  type="number" min={1} max={200}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Prefix (optional)</Label>
                <Input
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  placeholder="e.g. VIP-"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Uptime limit</Label>
                <Input
                  value={uptimeLimit}
                  onChange={(e) => setUptimeLimit(e.target.value)}
                  placeholder="e.g. 01:00:00"
                />
              </div>
              <div className="space-y-1">
                <Label>Data limit (bytes)</Label>
                <Input
                  value={dataLimit}
                  onChange={(e) => setDataLimit(e.target.value)}
                  placeholder="e.g. 104857600"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={handleClose}>Cancel</Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Generating…' : 'Generate'}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{generated.length} vouchers created</p>
            <div className="max-h-64 overflow-y-auto space-y-1 font-mono text-xs">
              {generated.map((v) => (
                <div key={v.username} className="flex items-center gap-3 rounded bg-muted px-3 py-2">
                  <span className="flex-1">{v.username} / {v.password}</span>
                  <CopyButton text={`${v.username} / ${v.password}`} />
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button onClick={handleClose}>Done</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
```

- [ ] **Step 2: Add Generate button to Vouchers.tsx**

Replace the comment `{/* Generate button added in Task 12 */}` in `src/pages/Vouchers.tsx` with:

```tsx
// At top of file, add imports:
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { GenerateModal } from '../components/GenerateModal'
import { GeneratedVoucher } from '../api/vouchers'

// Inside component, add state:
const [showGenerate, setShowGenerate] = useState(false)
const [lastGenerated, setLastGenerated] = useState<GeneratedVoucher[]>([])

// Replace the <div className="flex gap-2"> contents:
<Button onClick={() => setShowGenerate(true)}>
  <Plus size={16} className="mr-1" />
  Generate
</Button>
{/* Export buttons added in Task 13 */}

// After the closing </div> of filters, add modal:
<GenerateModal
  open={showGenerate}
  onClose={() => setShowGenerate(false)}
  onGenerated={(v) => { setLastGenerated(v); load() }}
/>
```

Full updated Vouchers.tsx with Generate wired in:

```tsx
// src/pages/Vouchers.tsx
import { useEffect, useState, useCallback } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { getVouchers, revokeVoucher, Voucher, GeneratedVoucher } from '../api/vouchers'
import { VoucherTable } from '../components/VoucherTable'
import { GenerateModal } from '../components/GenerateModal'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'

export function Vouchers() {
  const [vouchers, setVouchers] = useState<Voucher[]>([])
  const [profileFilter, setProfileFilter] = useState('')
  const [activeFilter, setActiveFilter] = useState<boolean | undefined>(undefined)
  const [showGenerate, setShowGenerate] = useState(false)
  const [lastGenerated, setLastGenerated] = useState<GeneratedVoucher[]>([])

  const load = useCallback(async () => {
    try {
      const data = await getVouchers({
        profile: profileFilter || undefined,
        is_active: activeFilter,
      })
      setVouchers(data)
    } catch {
      toast.error('Failed to load vouchers')
    }
  }, [profileFilter, activeFilter])

  useEffect(() => { load() }, [load])

  async function handleRevoke(username: string) {
    try {
      await revokeVoucher(username)
      toast.success(`Voucher "${username}" revoked`)
      load()
    } catch {
      toast.error('Failed to revoke voucher')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Vouchers</h1>
        <div className="flex gap-2">
          <Button onClick={() => setShowGenerate(true)}>
            <Plus size={16} className="mr-1" />
            Generate
          </Button>
          {/* Export buttons added in Task 13 */}
        </div>
      </div>

      <div className="flex gap-3">
        <Input
          placeholder="Filter by profile…"
          value={profileFilter}
          onChange={(e) => setProfileFilter(e.target.value)}
          className="max-w-[200px]"
        />
        <Button
          variant={activeFilter === true ? 'default' : 'outline'}
          size="sm"
          onClick={() => setActiveFilter(activeFilter === true ? undefined : true)}
        >
          Active
        </Button>
        <Button
          variant={activeFilter === false ? 'default' : 'outline'}
          size="sm"
          onClick={() => setActiveFilter(activeFilter === false ? undefined : false)}
        >
          Revoked
        </Button>
      </div>

      <VoucherTable vouchers={vouchers} onRevoke={handleRevoke} />

      <GenerateModal
        open={showGenerate}
        onClose={() => setShowGenerate(false)}
        onGenerated={(v) => { setLastGenerated(v); load() }}
      />
    </div>
  )
}
```

> `lastGenerated` is stored in state for Task 13 (export). It persists until next generation.

- [ ] **Step 3: Manual test**

1. Click "Generate" button on `/vouchers`
2. Modal opens, profile dropdown loads from MikroTik
3. Set profile, quantity=2, click Generate
4. Generated list appears with copy buttons
5. Close modal → table reloads showing new vouchers

- [ ] **Step 4: Commit**

```bash
cd C:\Users\HP\mikrotik-voucher-system
git add frontend/src/components/GenerateModal.tsx frontend/src/pages/Vouchers.tsx
git commit -m "feat: add voucher generation modal with copy-per-voucher"
```

---

## Task 13: Export — PDF + CSV

**Files:**
- Create: `frontend/src/components/ExportButtons.tsx`
- Modify: `frontend/src/pages/Vouchers.tsx` (replace export comment)
- Create: `frontend/src/components/__tests__/ExportButtons.test.ts`

**Interfaces:**
- Consumes: `Voucher[]` and `GeneratedVoucher[]` arrays
- Produces: `<ExportButtons vouchers lastGenerated>` — two buttons: PDF (cards) + CSV (all vouchers)

- [ ] **Step 1: Write failing test for CSV export utility**

```typescript
// src/components/__tests__/ExportButtons.test.ts
import { describe, it, expect } from 'vitest'
import { buildCsvContent } from '../ExportButtons'

describe('buildCsvContent', () => {
  it('produces header row + one data row', () => {
    const vouchers = [{
      id: 1, username: 'ABC123', password: 'pass1234', profile: '1hour',
      uptime_limit: '01:00:00', data_limit: null, is_active: true,
      used_by: null, used_at: null, created_at: '2026-06-30T10:00:00Z',
    }]
    const csv = buildCsvContent(vouchers)
    const lines = csv.split('\n')
    expect(lines[0]).toBe('username,password,profile,uptime_limit,data_limit,is_active,used_by,created_at')
    expect(lines[1]).toContain('ABC123')
    expect(lines[1]).toContain('pass1234')
    expect(lines[1]).toContain('1hour')
  })

  it('handles null fields as empty string', () => {
    const vouchers = [{
      id: 1, username: 'X', password: null, profile: 'default',
      uptime_limit: null, data_limit: null, is_active: false,
      used_by: null, used_at: null, created_at: '2026-06-30T10:00:00Z',
    }]
    const csv = buildCsvContent(vouchers)
    expect(csv).toContain('X,,default')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd frontend && npm test
```

Expected: FAIL — `buildCsvContent` not found

- [ ] **Step 3: Create ExportButtons.tsx**

```tsx
// src/components/ExportButtons.tsx
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { FileDown, FileText } from 'lucide-react'
import { Voucher, GeneratedVoucher } from '../api/vouchers'
import { Button } from './ui/button'

export function buildCsvContent(vouchers: Voucher[]): string {
  const header = 'username,password,profile,uptime_limit,data_limit,is_active,used_by,created_at'
  const rows = vouchers.map((v) =>
    [
      v.username,
      v.password ?? '',
      v.profile,
      v.uptime_limit ?? '',
      v.data_limit ?? '',
      v.is_active,
      v.used_by ?? '',
      v.created_at,
    ].join(',')
  )
  return [header, ...rows].join('\n')
}

function downloadCsv(vouchers: Voucher[]) {
  const content = buildCsvContent(vouchers)
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `vouchers-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function downloadPdf(vouchers: (Voucher | GeneratedVoucher)[]) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const cardW = (pageW - 30) / 2
  const cardH = 40
  const cols = 2
  const rows = 2
  const perPage = cols * rows
  const marginX = 10
  const marginY = 15
  const gapX = 10
  const gapY = 10

  vouchers.forEach((v, i) => {
    if (i > 0 && i % perPage === 0) doc.addPage()
    const pos = i % perPage
    const col = pos % cols
    const row = Math.floor(pos / cols)
    const x = marginX + col * (cardW + gapX)
    const y = marginY + row * (cardH + gapY)

    // Card border
    doc.setDrawColor(100)
    doc.setLineWidth(0.3)
    doc.roundedRect(x, y, cardW, cardH, 2, 2)

    // Username
    doc.setFontSize(10)
    doc.setFont('courier', 'bold')
    doc.text('username:', x + 4, y + 10)
    doc.setFontSize(14)
    doc.text(v.username, x + 4, y + 18)

    // Password
    doc.setFontSize(10)
    doc.setFont('courier', 'bold')
    doc.text('password:', x + 4, y + 27)
    doc.setFontSize(14)
    doc.text('password' in v && v.password ? v.password : '—', x + 4, y + 35)

    // Profile (if Voucher)
    if ('profile' in v) {
      doc.setFontSize(7)
      doc.setFont('helvetica', 'normal')
      doc.text(v.profile, x + cardW - 4, y + cardH - 4, { align: 'right' })
    }
  })

  doc.save(`vouchers-${new Date().toISOString().slice(0, 10)}.pdf`)
}

interface Props {
  vouchers: Voucher[]
  lastGenerated: GeneratedVoucher[]
}

export function ExportButtons({ vouchers, lastGenerated }: Props) {
  const pdfSource = lastGenerated.length > 0 ? lastGenerated : vouchers

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => downloadPdf(pdfSource)}
        disabled={pdfSource.length === 0}
        title={lastGenerated.length > 0 ? 'PDF of last batch' : 'PDF of all vouchers'}
      >
        <FileText size={14} className="mr-1" />
        PDF
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => downloadCsv(vouchers)}
        disabled={vouchers.length === 0}
      >
        <FileDown size={14} className="mr-1" />
        CSV
      </Button>
    </>
  )
}
```

- [ ] **Step 4: Run tests**

```bash
cd frontend && npm test
```

Expected: `buildCsvContent` tests PASS

- [ ] **Step 5: Wire ExportButtons into Vouchers.tsx**

Replace the comment `{/* Export buttons added in Task 13 */}` in `src/pages/Vouchers.tsx` with:

```tsx
// Add import at top:
import { ExportButtons } from '../components/ExportButtons'

// Replace comment with:
<ExportButtons vouchers={vouchers} lastGenerated={lastGenerated} />
```

- [ ] **Step 6: Manual test**

1. `/vouchers` page — CSV button downloads `vouchers-2026-06-30.csv`
2. Generate 3 vouchers → PDF button downloads PDF with 3 cards (2 per page, 1 on page 2)
3. Open PDF — cards show username, password, profile name

- [ ] **Step 7: Final build check**

```bash
cd frontend && npm run build
```

Expected: no TypeScript errors, `dist/` created

- [ ] **Step 8: Commit**

```bash
cd C:\Users\HP\mikrotik-voucher-system
git add frontend/src/components/ExportButtons.tsx frontend/src/components/__tests__/ frontend/src/pages/Vouchers.tsx
git commit -m "feat: add PDF card export and CSV download for vouchers"
```

---

## Self-Review

**Spec coverage check:**

| Spec requirement | Covered in |
|---|---|
| Dashboard summary endpoint | Task 1 |
| Sync agent Python (30s, librouteros) | Task 2 |
| Systemd unit | Task 3 |
| RouterOS backup script (5min, /tool/fetch) | Task 3 |
| React + Vite + shadcn/ui + Tailwind | Task 4, 6 |
| JWT auth with localStorage | Task 5 |
| Login page | Task 8 |
| Dashboard (4 stat cards, 30s refresh) | Task 9 |
| Sessions page (30s refresh) | Task 10 |
| Voucher table (filter, mask password, revoke) | Task 11 |
| Generate modal (profile, qty, prefix, limits) | Task 12 |
| PDF voucher cards export | Task 13 |
| CSV export | Task 13 |
| 401 → redirect to /login | Task 5 (client.ts interceptor) |
| 502 toast (MikroTik unreachable) | Tasks 9, 10 (toast.error) |

**All spec requirements covered. No gaps.**

**Placeholder scan:** No TBDs, all code complete. ✓

**Type consistency check:**
- `GeneratedVoucher` — defined in Task 5 (`api/vouchers.ts`) as `{ username: string, password: string }`, used in Tasks 12, 13 ✓
- `Voucher` — defined in Task 5, consumed in Tasks 11, 13 ✓
- `DashboardSummary` — defined Task 5, consumed Task 9 ✓
- `Session` — defined Task 5, consumed Task 10 ✓
- `getProfiles()` returns `string[]` — consumed in Task 12 as `string[]` ✓
- `sync_once()` — defined Task 2, tested as bare function import ✓
