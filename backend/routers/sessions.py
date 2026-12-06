import concurrent.futures
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import get_current_user, verify_sync_secret
from ..models import HotspotSession
from ..schemas import SessionSyncPayload

router = APIRouter(tags=["sessions"])


def _replace_cached_sessions(db: Session, sessions: list[dict]) -> list[HotspotSession]:
    """Atomically replace the session snapshot and return the persisted rows."""
    db.query(HotspotSession).delete()
    rows = [
        HotspotSession(
            mac=item["mac"],
            ip=item.get("ip"),
            username=item.get("username"),
            uptime=item.get("uptime"),
            idle_time=item.get("idle_time"),
        )
        for item in sessions
    ]
    db.add_all(rows)
    db.commit()
    for row in rows:
        db.refresh(row)
    return rows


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
    _replace_cached_sessions(db, [item.model_dump() for item in payload.sessions])
    return {"synced": len(payload.sessions)}


@router.get("/sessions/active")
def active_sessions(
    response: Response,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    """Return live sessions, falling back to the last successful snapshot."""
    import mikrotik
    try:
        raw = _run_mt(mikrotik.get_active_sessions)
        response.headers["X-Data-Source"] = "live"
        return _replace_cached_sessions(db, raw)
    except HTTPException:
        cached = db.query(HotspotSession).order_by(HotspotSession.id).all()
        if not cached:
            raise
        response.headers["X-Data-Source"] = "cache"
        return cached
