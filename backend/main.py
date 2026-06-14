import os
import sys
from pathlib import Path
from dotenv import load_dotenv

# Load root .env before importing any local modules (database.py reads DATABASE_URL at import time)
load_dotenv(dotenv_path=Path(__file__).parent.parent / ".env")

# Add lib/ to sys.path so all routers can `import mikrotik` directly
sys.path.insert(0, str(Path(__file__).parent.parent / "lib"))

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from .database import engine, Base, SessionLocal
from .seed import seed_admin
from .routers import auth, vouchers, sessions, dashboard


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_admin(db)
    finally:
        db.close()
    yield


limiter = Limiter(key_func=get_remote_address)

app = FastAPI(title="MikroTik Voucher API", lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

allowed_origin = os.environ.get("ALLOWED_ORIGIN", "http://localhost:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[allowed_origin],
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Sync-Secret"],
)

app.include_router(auth.router)
app.include_router(vouchers.router)
app.include_router(sessions.router)
app.include_router(dashboard.router)


@app.get("/health")
def health():
    return {"status": "ok"}
