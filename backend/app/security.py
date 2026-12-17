"""Authentication, CSRF and rate limiting."""

from __future__ import annotations

import hashlib
import hmac
import time
import uuid
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from fastapi import Depends, HTTPException, Request, Response, status
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import User

COOKIE_NAME = "mw_session"
_hasher = PasswordHash.recommended()
_revoked: dict[str, float] = {}


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return _hasher.verify(password, hashed)
    except Exception:  # noqa: BLE001 - malformed hash is simply invalid
        return False


def _secret() -> str:
    return get_settings().jwt_secret


def _csrf(jti: str) -> str:
    return hmac.new(_secret().encode(), jti.encode(), hashlib.sha256).hexdigest()


def create_session_token(user: User) -> tuple[str, str]:
    settings = get_settings()
    now = datetime.now(UTC)
    jti = uuid.uuid4().hex
    payload = {
        "sub": str(user.user_id),
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.session_ttl_minutes)).timestamp()),
        "pwdv": user.password_changed_at or "",
    }
    token = jwt.encode(payload, _secret(), algorithm="HS256")
    return token, _csrf(jti)


def set_session_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=settings.session_ttl_minutes * 60,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE_NAME, path="/")


def decode_token(token: str) -> dict[str, Any] | None:
    try:
        return jwt.decode(token, _secret(), algorithms=["HS256"])
    except jwt.PyJWTError:
        return None


def revoke_payload(payload: dict[str, Any] | None) -> None:
    if not payload:
        return
    jti = payload.get("jti")
    exp = float(payload.get("exp", time.time()))
    if jti:
        _revoked[str(jti)] = exp
        cutoff = time.time()
        for key in [k for k, v in _revoked.items() if v < cutoff]:
            _revoked.pop(key, None)


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    payload = decode_token(token)
    if not payload or str(payload.get("jti", "")) in _revoked:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Session expired or invalid")
    user = db.get(User, int(payload["sub"]))
    if user is None or user.account_status != "ACTIVE":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    if (user.password_changed_at or "") != payload.get("pwdv", ""):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Session invalidated")
    request.state.session = payload
    return user


def require_csrf(request: Request, user: User = Depends(get_current_user)) -> User:
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return user
    header = request.headers.get("X-CSRF-Token")
    payload = request.state.session
    if not header or not hmac.compare_digest(header, _csrf(str(payload.get("jti", "")))):
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="CSRF token missing or invalid")
    return user


class RateLimiter:
    def __init__(self, max_attempts: int, window_seconds: int) -> None:
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._hits: dict[str, list[float]] = defaultdict(list)

    def _prune(self, key: str, now: float) -> list[float]:
        cutoff = now - self.window_seconds
        self._hits[key] = [t for t in self._hits[key] if t > cutoff]
        return self._hits[key]

    def blocked(self, key: str) -> int:
        """Return retry-after seconds if blocked, else 0."""
        now = time.time()
        hits = self._prune(key, now)
        if len(hits) >= self.max_attempts:
            return max(1, int(self.window_seconds - (now - hits[0])))
        return 0

    def fail(self, key: str) -> None:
        self._hits[key].append(time.time())

    def reset(self, key: str) -> None:
        self._hits.pop(key, None)


_limiter: RateLimiter | None = None


def get_limiter() -> RateLimiter:
    global _limiter
    if _limiter is None:
        s = get_settings()
        _limiter = RateLimiter(s.login_max_attempts, s.login_window_seconds)
    return _limiter


def reset_limiter() -> None:
    global _limiter
    _limiter = None


def get_user_or_none(db: Session) -> User | None:
    return db.scalars(select(User).limit(1)).first()
