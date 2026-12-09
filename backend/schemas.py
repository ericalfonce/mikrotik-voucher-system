from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


# --- Auth ---
class LoginRequest(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


# --- Vouchers ---
class VoucherOut(BaseModel):
    id: int
    username: str
    password: Optional[str] = None
    profile: str
    uptime_limit: Optional[str] = None
    data_limit: Optional[str] = None
    is_active: bool
    used_by: Optional[str] = None
    used_at: Optional[datetime] = None
    created_at: datetime
    sold_price_tzs: Optional[int] = None
    sold_at: Optional[datetime] = None

    model_config = {"from_attributes": True}

class GenerateRequest(BaseModel):
    profile: str
    quantity: int = Field(gt=0, le=200)
    prefix: str = ""
    uptime_limit: Optional[str] = None
    data_limit: Optional[str] = None

class VoucherSaleRequest(BaseModel):
    amount_tzs: int = Field(gt=0, le=100_000_000)

class GeneratedVoucher(BaseModel):
    username: str
    password: str


# --- Sync ---
class VoucherSyncItem(BaseModel):
    username: str
    profile: str
    uptime_limit: Optional[str] = None
    data_limit: Optional[str] = None

class VoucherSyncPayload(BaseModel):
    vouchers: list[VoucherSyncItem]

class SessionSyncItem(BaseModel):
    mac: str
    ip: Optional[str] = None
    username: Optional[str] = None
    uptime: Optional[str] = None
    idle_time: Optional[str] = None

class SessionSyncPayload(BaseModel):
    sessions: list[SessionSyncItem]


# --- Sessions ---
class SessionOut(BaseModel):
    id: int
    mac: str
    ip: Optional[str] = None
    username: Optional[str] = None
    uptime: Optional[str] = None
    idle_time: Optional[str] = None
    synced_at: datetime

    model_config = {"from_attributes": True}


# --- Dashboard ---
class DashboardSummary(BaseModel):
    total_vouchers: int
    active_vouchers: int
    active_sessions: int
    profiles_count: int
    revenue_tzs: int
    month_revenue_tzs: int
    vouchers_sold: int
    month_vouchers_sold: int
