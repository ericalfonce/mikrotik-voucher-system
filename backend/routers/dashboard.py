from datetime import datetime, timezone
from sqlalchemy import func
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import get_current_user
from ..models import Voucher, VoucherSale, HotspotSession
from ..schemas import DashboardSummary

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard/summary", response_model=DashboardSummary)
def summary(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Get dashboard summary with counts of vouchers, sessions, and profiles."""
    total = db.query(Voucher).count()
    active = db.query(Voucher).filter(Voucher.is_active == True).count()
    sessions = db.query(HotspotSession).count()
    profiles = db.query(Voucher.profile).distinct().count()
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0, tzinfo=None)
    revenue = db.query(func.coalesce(func.sum(VoucherSale.amount_tzs), 0)).scalar()
    month_revenue = db.query(func.coalesce(func.sum(VoucherSale.amount_tzs), 0)).filter(
        VoucherSale.sold_at >= month_start
    ).scalar()
    sold = db.query(VoucherSale).count()
    month_sold = db.query(VoucherSale).filter(VoucherSale.sold_at >= month_start).count()

    return DashboardSummary(
        total_vouchers=total,
        active_vouchers=active,
        active_sessions=sessions,
        profiles_count=profiles,
        revenue_tzs=int(revenue),
        month_revenue_tzs=int(month_revenue),
        vouchers_sold=sold,
        month_vouchers_sold=month_sold,
    )
