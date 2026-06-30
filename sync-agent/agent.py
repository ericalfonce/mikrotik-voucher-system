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
