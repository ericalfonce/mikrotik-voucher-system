def test_sync_vouchers_requires_secret(client):
    r = client.post("/sync/vouchers", json={"vouchers": []})
    assert r.status_code == 422   # missing header


def test_sync_vouchers_wrong_secret(client):
    r = client.post(
        "/sync/vouchers",
        json={"vouchers": []},
        headers={"x-sync-secret": "wrong"},
    )
    assert r.status_code == 403


def test_sync_vouchers_upserts(client):
    r = client.post(
        "/sync/vouchers",
        json={"vouchers": [
            {"username": "ABC123", "profile": "daily"},
            {"username": "XYZ456", "profile": "hourly", "uptime_limit": "01:00:00"},
        ]},
        headers={"x-sync-secret": "test-sync-secret"},
    )
    assert r.status_code == 200
    assert r.json()["synced"] == 2

    # second call updates, no duplicate
    r2 = client.post(
        "/sync/vouchers",
        json={"vouchers": [{"username": "ABC123", "profile": "weekly"}]},
        headers={"x-sync-secret": "test-sync-secret"},
    )
    assert r2.status_code == 200

    # verify updated
    r3 = client.get("/vouchers", headers={
        "Authorization": "Bearer " + client.post(
            "/auth/login", json={"username": "testboss", "password": "testpassword"}
        ).json()["access_token"]
    })
    vouchers = {v["username"]: v for v in r3.json()}
    assert vouchers["ABC123"]["profile"] == "weekly"
    assert "XYZ456" in vouchers


def test_sync_sessions_replaces(client):
    # insert initial
    client.post(
        "/sync/sessions",
        json={"sessions": [{"mac": "AA:BB:CC:DD:EE:FF", "username": "v1"}]},
        headers={"x-sync-secret": "test-sync-secret"},
    )
    # replace with new set
    r = client.post(
        "/sync/sessions",
        json={"sessions": [{"mac": "11:22:33:44:55:66", "username": "v2"}]},
        headers={"x-sync-secret": "test-sync-secret"},
    )
    assert r.status_code == 200
    assert r.json()["synced"] == 1
