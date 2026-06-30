import sys
import os
from pathlib import Path
from unittest.mock import patch, MagicMock, call

# Add project root and lib to path
root = Path(__file__).parent.parent.parent
sys.path.insert(0, str(root / "lib"))
sys.path.insert(0, str(root))
sys.path.insert(0, str(root / "sync-agent"))

import pytest


def test_sync_once_posts_vouchers_and_sessions():
    """sync_once() calls get_vouchers + get_active_sessions and POSTs results."""
    fake_vouchers = [{"username": "ABC123", "profile": "1hour", "uptime_limit": None, "data_limit": None}]
    fake_sessions = [{"mac": "AA:BB:CC:DD:EE:FF", "ip": "10.0.0.1", "username": "ABC123", "uptime": "00:05:00", "idle_time": "00:00:10"}]

    with patch.dict(os.environ, {
        "BACKEND_URL": "http://localhost:8000",
        "SYNC_SECRET": "testsecret",
        "MIKROTIK_HOST": "192.168.88.1",
        "MIKROTIK_USER": "admin",
        "MIKROTIK_PASS": "pass",
    }):
        with patch("mikrotik.get_vouchers", return_value=fake_vouchers) as mv, \
             patch("mikrotik.get_active_sessions", return_value=fake_sessions) as ms, \
             patch("requests.post") as mp:

            mp.return_value.raise_for_status = MagicMock()

            from agent import sync_once
            sync_once()

            assert mv.called
            assert ms.called
            assert mp.call_count == 2

            voucher_call = mp.call_args_list[0]
            assert "/sync/vouchers" in voucher_call[0][0]
            assert voucher_call[1]["json"] == {"vouchers": fake_vouchers}
            assert voucher_call[1]["headers"]["X-Sync-Secret"] == "testsecret"

            session_call = mp.call_args_list[1]
            assert "/sync/sessions" in session_call[0][0]
            assert session_call[1]["json"] == {"sessions": fake_sessions}


def test_sync_once_survives_mikrotik_failure():
    """sync_once() does not raise if MikroTik is unreachable."""
    with patch.dict(os.environ, {
        "BACKEND_URL": "http://localhost:8000",
        "SYNC_SECRET": "testsecret",
        "MIKROTIK_HOST": "192.168.88.1",
        "MIKROTIK_USER": "admin",
        "MIKROTIK_PASS": "pass",
    }):
        with patch("mikrotik.get_vouchers", side_effect=Exception("Connection refused")), \
             patch("mikrotik.get_active_sessions", side_effect=Exception("Connection refused")), \
             patch("requests.post") as mp:

            from agent import sync_once
            sync_once()  # must not raise

            assert not mp.called  # no POST if fetch failed


def test_sync_once_survives_backend_failure():
    """sync_once() does not raise if backend returns error."""
    import requests as req_module

    with patch.dict(os.environ, {
        "BACKEND_URL": "http://localhost:8000",
        "SYNC_SECRET": "testsecret",
        "MIKROTIK_HOST": "192.168.88.1",
        "MIKROTIK_USER": "admin",
        "MIKROTIK_PASS": "pass",
    }):
        with patch("mikrotik.get_vouchers", return_value=[]), \
             patch("mikrotik.get_active_sessions", return_value=[]), \
             patch("requests.post") as mp:

            mp.return_value.raise_for_status = MagicMock(side_effect=req_module.HTTPError("502"))

            from agent import sync_once
            sync_once()  # must not raise
