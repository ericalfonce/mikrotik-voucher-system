def test_login_success(client):
    r = client.post("/auth/login", json={"username": "testboss", "password": "testpassword"})
    assert r.status_code == 200
    assert "access_token" in r.json()
    assert r.json()["token_type"] == "bearer"


def test_login_wrong_password(client):
    r = client.post("/auth/login", json={"username": "testboss", "password": "wrong"})
    assert r.status_code == 401


def test_login_unknown_user(client):
    r = client.post("/auth/login", json={"username": "nobody", "password": "x"})
    assert r.status_code == 401


def test_protected_route_without_token(client):
    r = client.get("/vouchers")
    assert r.status_code == 403


def test_protected_route_with_token(client, auth_headers):
    r = client.get("/vouchers", headers=auth_headers)
    assert r.status_code == 200
