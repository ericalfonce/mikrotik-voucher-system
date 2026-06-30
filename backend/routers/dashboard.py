from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import get_current_user
from ..models import Voucher, HotspotSession
from ..schemas import DashboardSummary

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard/summary", response_model=DashboardSummary)
def summary(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Get dashboard summary with counts of vouchers, sessions, and profiles."""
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
