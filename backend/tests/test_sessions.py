"""Active-session live and fallback behavior."""
from unittest.mock import patch


def test_active_sessions_refreshes_cache(client, auth_headers):
    live = [{
        "mac": "AA:BB:CC:DD:EE:FF",
        "ip": "10.0.0.2",
        "username": "guest1",
        "uptime": "5m",
        "idle_time": "10s",
    }]

    with patch("mikrotik.get_active_sessions", return_value=live):
        response = client.get("/sessions/active", headers=auth_headers)

    assert response.status_code == 200
    assert response.headers["x-data-source"] == "live"
    assert response.json()[0]["username"] == "guest1"
    assert response.json()[0]["id"] > 0

    dashboard = client.get("/dashboard/summary", headers=auth_headers)
    assert dashboard.json()["active_sessions"] == 1


def test_active_sessions_falls_back_to_synced_snapshot(client, auth_headers):
    client.post(
        "/sync/sessions",
        json={"sessions": [{
            "mac": "11:22:33:44:55:66",
            "username": "cached-guest",
        }]},
        headers={"x-sync-secret": "test-sync-secret"},
    )

    with patch("mikrotik.get_active_sessions", side_effect=OSError("offline")):
        response = client.get("/sessions/active", headers=auth_headers)

    assert response.status_code == 200
    assert response.headers["x-data-source"] == "cache"
    assert response.json()[0]["username"] == "cached-guest"


def test_active_sessions_errors_without_live_or_cached_data(client, auth_headers):
    with patch("mikrotik.get_active_sessions", side_effect=OSError("offline")):
        response = client.get("/sessions/active", headers=auth_headers)

    assert response.status_code == 502
