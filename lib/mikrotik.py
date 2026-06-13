"""
Shared MikroTik RouterOS API client.
Pure synchronous — one connection opened and closed per function call.
FastAPI routes wrap calls with concurrent.futures; sync agent calls via asyncio.to_thread().

Reads MIKROTIK_HOST, MIKROTIK_USER, MIKROTIK_PASS, MIKROTIK_PORT from environment.
"""
import os
import secrets
import string
import librouteros


def _connect():
    """Open a fresh RouterOS API connection. Caller must close it."""
    host = os.environ.get("MIKROTIK_HOST")
    user = os.environ.get("MIKROTIK_USER")
    password = os.environ.get("MIKROTIK_PASS")
    if not host or not user or not password:
        raise EnvironmentError(
            "MIKROTIK_HOST, MIKROTIK_USER, and MIKROTIK_PASS must be set"
        )
    return librouteros.connect(
        host=host,
        username=user,
        password=password,
        port=int(os.environ.get("MIKROTIK_PORT", 8728)),
    )


def get_vouchers() -> list[dict]:
    """Return all hotspot users from /ip/hotspot/user."""
    api = _connect()
    try:
        users = list(api(cmd="/ip/hotspot/user/print"))
        result = []
        for u in users:
            result.append({
                "username": u.get("name", ""),
                "profile": u.get("profile", ""),
                "uptime_limit": u.get("limit-uptime") or None,
                "data_limit": u.get("limit-bytes-total") or None,
            })
        return result
    finally:
        api.close()


def get_active_sessions() -> list[dict]:
    """Return all active hotspot sessions from /ip/hotspot/active."""
    api = _connect()
    try:
        sessions = list(api(cmd="/ip/hotspot/active/print"))
        result = []
        for s in sessions:
            result.append({
                "mac": s.get("mac-address", ""),
                "ip": s.get("address") or None,
                "username": s.get("user") or None,
                "uptime": s.get("uptime") or None,
                "idle_time": s.get("idle-time") or None,
            })
        return result
    finally:
        api.close()


def get_profiles() -> list[str]:
    """Return hotspot user profile names from /ip/hotspot/user/profile."""
    api = _connect()
    try:
        profiles = list(api(cmd="/ip/hotspot/user/profile/print"))
        return [p["name"] for p in profiles if p.get("name")]
    finally:
        api.close()


def generate_vouchers(
    profile: str,
    quantity: int,
    prefix: str = "",
    uptime_limit: str | None = None,
    data_limit: str | None = None,
) -> list[dict]:
    """
    Create `quantity` hotspot users on MikroTik and return [{username, password}].
    Username = prefix + 6 random alphanumeric chars (uppercase).
    Password = 8 random alphanumeric chars (mixed case + digits).
    Raises RuntimeError if creation fails, listing already-created usernames for cleanup.
    """
    api = _connect()
    try:
        generated = []
        for _ in range(quantity):
            suffix = "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(6))
            username = f"{prefix}{suffix}" if prefix else suffix
            password = "".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(8))
            params: dict = {"name": username, "password": password, "profile": profile}
            if uptime_limit:
                params["limit-uptime"] = uptime_limit
            if data_limit:
                params["limit-bytes-total"] = data_limit
            try:
                api(cmd="/ip/hotspot/user/add", **params)
            except Exception as exc:
                created = [v["username"] for v in generated]
                raise RuntimeError(
                    f"Failed to create voucher {username!r}: {exc}. Already created: {created}"
                ) from exc
            generated.append({"username": username, "password": password})
        return generated
    finally:
        api.close()


def revoke_voucher(username: str) -> None:
    """Remove a hotspot user from MikroTik by username. Raises ValueError if not found."""
    api = _connect()
    try:
        users = list(api(cmd="/ip/hotspot/user/print", **{"?name": username}))
        if not users:
            raise ValueError(f"Voucher {username!r} not found on MikroTik")
        user_id = users[0][".id"]
        api(cmd="/ip/hotspot/user/remove", **{".id": user_id})
    finally:
        api.close()
