from fastapi import APIRouter, Depends
from ..dependencies import get_current_user

router = APIRouter(tags=["vouchers"])


@router.get("/vouchers")
def list_vouchers(_=Depends(get_current_user)):
    return []
