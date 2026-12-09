import concurrent.futures
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..dependencies import get_current_user, verify_sync_secret
from ..models import Voucher, VoucherSale
from ..schemas import VoucherOut, GenerateRequest, GeneratedVoucher, VoucherSyncPayload, VoucherSaleRequest

router = APIRouter(tags=["vouchers"])


def _run(fn, *args, timeout=15):
    """Run sync MikroTik fn in thread. ValueError → 404, anything else → 502."""
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            return pool.submit(fn, *args).result(timeout=timeout)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"MikroTik unreachable: {e}")


@router.post("/sync/vouchers", dependencies=[Depends(verify_sync_secret)])
def sync_vouchers(payload: VoucherSyncPayload, db: Session = Depends(get_db)):
    for item in payload.vouchers:
        existing = db.query(Voucher).filter_by(username=item.username).first()
        if existing:
            existing.profile = item.profile
            existing.uptime_limit = item.uptime_limit
            existing.data_limit = item.data_limit
        else:
            db.add(Voucher(
                username=item.username,
                profile=item.profile,
                uptime_limit=item.uptime_limit,
                data_limit=item.data_limit,
            ))
    db.commit()
    return {"synced": len(payload.vouchers)}


@router.get("/vouchers", response_model=list[VoucherOut])
def list_vouchers(
    profile: str | None = None,
    is_active: bool | None = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    q = db.query(Voucher)
    if profile:
        q = q.filter(Voucher.profile == profile)
    if is_active is not None:
        q = q.filter(Voucher.is_active == is_active)
    return q.order_by(Voucher.created_at.desc()).all()


@router.get("/vouchers/profiles")
def list_profiles(_=Depends(get_current_user)):
    import mikrotik
    profiles = _run(mikrotik.get_profiles)
    return {"profiles": profiles}


@router.post("/vouchers/generate", response_model=list[GeneratedVoucher])
def generate_vouchers(
    req: GenerateRequest,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    if not 1 <= req.quantity <= 200:
        raise HTTPException(status_code=400, detail="quantity must be 1–200")
    import mikrotik
    generated = _run(
        mikrotik.generate_vouchers,
        req.profile,
        req.quantity,
        req.prefix,
        req.uptime_limit,
        req.data_limit,
        timeout=60,
    )
    for v in generated:
        existing = db.query(Voucher).filter_by(username=v["username"]).first()
        if existing:
            existing.password = v["password"]
            existing.profile = req.profile
            existing.is_active = True
        else:
            db.add(Voucher(
                username=v["username"],
                password=v["password"],
                profile=req.profile,
                uptime_limit=req.uptime_limit,
                data_limit=req.data_limit,
            ))
    db.commit()
    return [GeneratedVoucher(**v) for v in generated]


@router.delete("/vouchers/{username}")
def revoke_voucher(
    username: str,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    import mikrotik
    _run(mikrotik.revoke_voucher, username)
    v = db.query(Voucher).filter_by(username=username).first()
    if v:
        v.is_active = False
        db.commit()
    return {"revoked": username}


@router.post("/vouchers/{username}/sell")
def record_voucher_sale(
    username: str,
    req: VoucherSaleRequest,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    voucher = db.query(Voucher).filter_by(username=username).first()
    if not voucher:
        raise HTTPException(status_code=404, detail="Voucher not found")
    if not voucher.is_active:
        raise HTTPException(status_code=409, detail="Cannot sell a revoked voucher")
    if db.query(VoucherSale).filter_by(voucher_id=voucher.id).first():
        raise HTTPException(status_code=409, detail="Voucher has already been recorded as sold")
    db.add(VoucherSale(voucher_id=voucher.id, amount_tzs=req.amount_tzs))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Voucher has already been recorded as sold")
    return {"username": voucher.username, "amount_tzs": req.amount_tzs, "sold": True}
