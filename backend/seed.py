import os
import logging
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from .models import User
from .auth import hash_password

log = logging.getLogger(__name__)


def seed_admin(db: Session) -> None:
    """Create the admin user from env vars if it doesn't already exist."""
    username = os.environ.get("ADMIN_USERNAME", "").strip()
    password = os.environ.get("ADMIN_PASSWORD", "").strip()
    if not username or not password:
        return
    exists = db.query(User).filter_by(username=username).first()
    if exists:
        return
    try:
        db.add(User(username=username, hashed_password=hash_password(password)))
        db.commit()
        log.info("Seeded admin user: %s", username)
    except IntegrityError:
        db.rollback()
        log.info("Admin user already exists (concurrent startup): %s", username)
