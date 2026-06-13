"""
Shared MikroTik RouterOS API client.
Pure synchronous — one connection opened and closed per function call.
FastAPI routes wrap calls with concurrent.futures; sync agent calls via asyncio.to_thread().

Reads MIKROTIK_HOST, MIKROTIK_USER, MIKROTIK_PASS, MIKROTIK_PORT from environment.
"""
import os
import random
import string
import librouteros


def _connect():
    """Open a fresh RouterOS API connection. Caller must close it."""
    return librouteros.connect(
        host=os.environ["MIKROTIK_HOST"],
        username=os.environ["MIKROTIK_USER"],
        password=os.environ["MIKROTIK_PASS"],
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
    """
    api = _connect()
    try:
        generated = []
        for _ in range(quantity):
            suffix = "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
            username = f"{prefix}{suffix}" if prefix else suffix
            password = "".join(random.choices(string.ascii_letters + string.digits, k=8))
            params: dict = {"name": username, "password": password, "profile": profile}
            if uptime_limit:
                params["limit-uptime"] = uptime_limit
            if data_limit:
                params["limit-bytes-total"] = data_limit
            api(cmd="/ip/hotspot/user/add", **params)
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
