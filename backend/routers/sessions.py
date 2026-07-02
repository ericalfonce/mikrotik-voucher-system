from datetime import datetime, timezone
import concurrent.futures
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import get_current_user, verify_sync_secret
from ..models import HotspotSession
from ..schemas import SessionSyncPayload

router = APIRouter(tags=["sessions"])


def _run_mt(fn, *args, timeout=15):
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            return pool.submit(fn, *args).result(timeout=timeout)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"MikroTik unreachable: {e}")


@router.post("/sync/sessions", dependencies=[Depends(verify_sync_secret)])
def sync_sessions(payload: SessionSyncPayload, db: Session = Depends(get_db)):
    db.query(HotspotSession).delete()
    for item in payload.sessions:
        db.add(HotspotSession(
            mac=item.mac,
            ip=item.ip,
            username=item.username,
            uptime=item.uptime,
            idle_time=item.idle_time,
        ))
    db.commit()
    return {"synced": len(payload.sessions)}


@router.get("/sessions/active")
def active_sessions(_=Depends(get_current_user)):
    """Live data directly from MikroTik — not from DB."""
    import mikrotik
    raw = _run_mt(mikrotik.get_active_sessions)
    now = datetime.now(timezone.utc)
    return [
        {
            "id": 0,
            "mac": s["mac"],
            "ip": s.get("ip"),
            "username": s.get("username"),
            "uptime": s.get("uptime"),
            "idle_time": s.get("idle_time"),
            "synced_at": now.isoformat(),
        }
        for s in raw
    ]
