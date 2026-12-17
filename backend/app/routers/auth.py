"""Auth & first-time setup routes."""

from __future__ import annotations

import re

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, utcnow
from app.security import (
    COOKIE_NAME,
    clear_session_cookie,
    create_session_token,
    decode_token,
    get_current_user,
    get_limiter,
    hash_password,
    require_csrf,
    revoke_payload,
    set_session_cookie,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])
_USER_RE = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")


class SetupBody(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    display_name: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=10, max_length=200)


class LoginBody(BaseModel):
    username: str
    password: str


class ChangePasswordBody(BaseModel):
    current_password: str
    new_password: str = Field(min_length=10, max_length=200)


def user_public(u: User) -> dict[str, object]:
    return {
        "user_id": u.user_id,
        "username": u.username,
        "display_name": u.display_name,
        "target_daily_seconds": u.target_daily_seconds,
        "company_expected_daily_seconds": u.company_expected_daily_seconds,
        "work_window_start": u.work_window_start,
        "work_window_end": u.work_window_end,
        "calculation_basis": u.calculation_basis,
        "default_currency": u.default_currency,
        "theme": u.theme,
    }


def _any_user(db: Session) -> User | None:
    return db.scalars(select(User).limit(1)).first()


@router.get("/status")
def auth_status(request: Request, db: Session = Depends(get_db)) -> dict[str, object]:
    user = _any_user(db)
    authenticated = False
    current = None
    token = request.cookies.get(COOKIE_NAME)
    if token and user is not None:
        payload = decode_token(token)
        if (
            payload
            and int(payload["sub"]) == user.user_id
            and (user.password_changed_at or "") == payload.get("pwdv", "")
        ):
            authenticated = True
            current = user_public(user)
    return {"setup_required": user is None, "authenticated": authenticated, "user": current}


@router.post("/setup", status_code=status.HTTP_201_CREATED)
def setup(body: SetupBody, response: Response, db: Session = Depends(get_db)) -> dict[str, object]:
    if _any_user(db) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, detail="Application is already set up")
    if not _USER_RE.match(body.username):
        raise HTTPException(422, detail="Username must be 3-32 chars: letters, digits, _ . -")
    if len(body.password) < 10:
        raise HTTPException(422, detail="Password must be at least 10 characters")
    user = User(
        username=body.username,
        display_name=body.display_name.strip() or body.username,
        password_hash=hash_password(body.password),
        password_changed_at=utcnow(),
    )
    db.add(user)
    db.flush()
    user.created_by = user.user_id
    user.updated_by = user.user_id
    db.commit()
    token, csrf = create_session_token(user)
    set_session_cookie(response, token)
    return {"user": user_public(user), "csrf_token": csrf}


@router.post("/login")
def login(
    body: LoginBody, request: Request, response: Response, db: Session = Depends(get_db)
) -> dict[str, object]:
    limiter = get_limiter()
    ip = request.client.host if request.client else "local"
    key = f"{body.username.lower()}|{ip}"
    retry = limiter.blocked(key)
    if retry:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many attempts. Try again later.",
            headers={"Retry-After": str(retry)},
        )
    user = db.scalars(select(User).where(User.username == body.username)).first()
    if (
        user is None
        or user.account_status != "ACTIVE"
        or not verify_password(body.password, user.password_hash)
    ):
        limiter.fail(key)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")
    limiter.reset(key)
    token, csrf = create_session_token(user)
    set_session_cookie(response, token)
    return {"user": user_public(user), "csrf_token": csrf}


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, _: User = Depends(require_csrf)) -> Response:
    revoke_payload(getattr(request.state, "session", None))
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_session_cookie(response)
    return response


@router.get("/me")
def me(user: User = Depends(get_current_user)) -> dict[str, object]:
    return user_public(user)


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    body: ChangePasswordBody,
    request: Request,
    user: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> Response:
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(400, detail="Current password is incorrect")
    user.password_hash = hash_password(body.new_password)
    user.password_changed_at = utcnow()
    user.updated_by = user.user_id
    db.commit()
    revoke_payload(getattr(request.state, "session", None))
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_session_cookie(response)
    return response
