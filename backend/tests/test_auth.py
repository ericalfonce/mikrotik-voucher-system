import pytest
from backend.auth import hash_password, verify_password, create_token, decode_token


def test_password_round_trip():
    hashed = hash_password("hunter2")
    assert verify_password("hunter2", hashed) is True
    assert verify_password("wrong", hashed) is False


def test_token_round_trip():
    token = create_token({"sub": "boss"})
    payload = decode_token(token)
    assert payload["sub"] == "boss"


def test_expired_token_raises():
    token = create_token({"sub": "boss"}, expire_hours=-1)
    with pytest.raises(Exception):
        decode_token(token)
