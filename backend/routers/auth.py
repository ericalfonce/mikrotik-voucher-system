from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import User
from ..auth import verify_password, create_token
from ..schemas import LoginRequest, TokenResponse
from ..limiter import limiter

router = APIRouter(prefix="/auth", tags=["auth"])

# Valid bcrypt hash used for constant-time comparison when user doesn't exist
_DUMMY_HASH = "$2b$12$cTGi3LFdCwKZseALSJZLAOlslq4Px7UVMrSSTErfL2FXkI5lCPv5W"


@router.post("/login", response_model=TokenResponse)
@limiter.limit("5/15minute")
def login(request: Request, req: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter_by(username=req.username).first()
    check_hash = user.hashed_password if user else _DUMMY_HASH
    password_ok = verify_password(req.password, check_hash)
    if not user or not password_ok:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )
    return TokenResponse(access_token=create_token(user.username))
