"""
Set required env vars BEFORE any backend module is imported.
TestClient uses SQLite in-memory so tests run without PostgreSQL.
"""
import os

os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key-for-tests-only")
os.environ.setdefault("JWT_EXPIRE_MINUTES", "60")
os.environ.setdefault("SYNC_SECRET", "test-sync-secret")
os.environ.setdefault("ADMIN_USERNAME", "testboss")
os.environ.setdefault("ADMIN_PASSWORD", "testpassword")
os.environ.setdefault("MIKROTIK_HOST", "127.0.0.1")
os.environ.setdefault("MIKROTIK_USER", "test")
os.environ.setdefault("MIKROTIK_PASS", "test")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.database import Base, get_db
from backend.main import app


@pytest.fixture(autouse=True)
def reset_db():
    """Fresh in-memory SQLite DB for each test.

    SQLite :memory: databases are per-connection, so we must keep a single
    connection alive for the whole test and bind the session factory to it —
    otherwise create_all and each TestSession() would see separate empty DBs.
    """
    # SlowAPI keeps counters in process-wide memory; isolate every test just
    # like the database so unrelated login tests cannot rate-limit each other.
    app.state.limiter.reset()
    engine = create_engine(
        "sqlite:///:memory:", connect_args={"check_same_thread": False}
    )
    # Keep one connection open so the in-memory DB persists for the test.
    connection = engine.connect()
    Base.metadata.create_all(bind=connection)
    TestSession = sessionmaker(bind=connection)

    def override_get_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    # Seed the test admin into the test DB (lifespan seeds into SessionLocal,
    # which is a different in-memory DB from the test engine override).
    from backend.seed import seed_admin
    db = TestSession()
    try:
        seed_admin(db)
    finally:
        db.close()

    yield
    Base.metadata.drop_all(bind=connection)
    connection.close()
    engine.dispose()
    app.dependency_overrides.clear()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def auth_headers(client):
    """Return Authorization headers for the seeded test admin."""
    r = client.post("/auth/login", json={"username": "testboss", "password": "testpassword"})
    assert r.status_code == 200
    token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
