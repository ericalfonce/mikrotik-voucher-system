from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from .database import Base


class User(Base):
    """Boss login accounts."""
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(100), unique=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Voucher(Base):
    """MikroTik hotspot users (vouchers). Password is NULL for walk-in synced vouchers."""
    __tablename__ = "vouchers"

    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(100), unique=True, nullable=False, index=True)
    password = Column(String(100), nullable=True)   # only set for dashboard-generated vouchers
    profile = Column(String(100), nullable=False)
    uptime_limit = Column(String(50), nullable=True)
    data_limit = Column(String(50), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    used_by = Column(String(100), nullable=True)    # MAC address of first connected device
    used_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    sale = relationship("VoucherSale", back_populates="voucher", uselist=False)

    @property
    def sold_price_tzs(self):
        return self.sale.amount_tzs if self.sale else None

    @property
    def sold_at(self):
        return self.sale.sold_at if self.sale else None


class VoucherSale(Base):
    """A recorded voucher sale; generated vouchers are not revenue until sold."""
    __tablename__ = "voucher_sales"

    id = Column(Integer, primary_key=True, autoincrement=True)
    voucher_id = Column(Integer, ForeignKey("vouchers.id"), unique=True, nullable=False)
    amount_tzs = Column(Integer, nullable=False)
    sold_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    voucher = relationship("Voucher", back_populates="sale")


class HotspotSession(Base):
    """Active MikroTik hotspot sessions. Truncated + re-inserted every 30s sync cycle."""
    __tablename__ = "sessions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    mac = Column(String(17), unique=True, nullable=False)
    ip = Column(String(50), nullable=True)
    username = Column(String(100), nullable=True)
    uptime = Column(String(50), nullable=True)
    idle_time = Column(String(50), nullable=True)
    synced_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
