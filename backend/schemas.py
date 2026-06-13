import uuid
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel


# Auth
class LoginRequest(BaseModel):
    username: str
    password: str

class RegisterRequest(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


# Vouchers
class VoucherOut(BaseModel):
    id: uuid.UUID
    code: str
    profile: str
    uptime_limit: Optional[str]
    data_limit: Optional[str]
    created_at: datetime
    is_active: bool
    used_by: Optional[str]
    used_at: Optional[datetime]
    deleted_at: Optional[datetime]

    class Config:
        from_attributes = True

class GenerateRequest(BaseModel):
    profile: str
    count: int
    uptime_limit: Optional[str] = None
    data_limit: Optional[str] = None

class GenerateResponse(BaseModel):
    command_id: uuid.UUID
    codes: List[str]
    message: str


# Sessions
class SessionOut(BaseModel):
    id: uuid.UUID
    mac: str
    ip: Optional[str]
    username: Optional[str]
    uptime: Optional[str]
    idle_time: Optional[str]
    synced_at: datetime

    class Config:
        from_attributes = True


# Profiles
class ProfileOut(BaseModel):
    id: uuid.UUID
    name: str
    price_tzs: int
    created_at: datetime

    class Config:
        from_attributes = True

class ProfileUpsertRequest(BaseModel):
    name: str
    price_tzs: int


# Dashboard
class DashboardSummary(BaseModel):
    total_vouchers: int
    used_vouchers: int
    active_sessions: int
    revenue_tzs: int


# Sync — vouchers payload from agent
class VoucherSyncItem(BaseModel):
    code: str
    profile: str
    uptime_limit: Optional[str] = None
    data_limit: Optional[str] = None
    used_by: Optional[str] = None
    used_at: Optional[datetime] = None

class VoucherSyncRequest(BaseModel):
    vouchers: List[VoucherSyncItem]

# Sync — sessions payload from agent
class SessionSyncItem(BaseModel):
    mac: str
    ip: Optional[str] = None
    username: Optional[str] = None
    uptime: Optional[str] = None
    idle_time: Optional[str] = None

class SessionSyncRequest(BaseModel):
    sessions: List[SessionSyncItem]

# Sync — command result from agent
class CommandDoneRequest(BaseModel):
    success: bool
    error: Optional[str] = None

# Sync — command returned to agent
class CommandOut(BaseModel):
    id: uuid.UUID
    type: str
    payload: dict

    class Config:
        from_attributes = True
