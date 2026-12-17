"""User settings (target, basis, currency, theme, leave policy)."""

from __future__ import annotations

import json
import re
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.policy import DEFAULT_POLICY, VALID_BASES, VALID_TARGETS, get_policy
from app.routers.auth import user_public
from app.security import get_current_user, require_csrf

router = APIRouter(prefix="/settings", tags=["settings"])


class SettingsPatch(BaseModel):
    display_name: str | None = None
    target_daily_seconds: int | None = None
    company_expected_daily_seconds: int | None = None
    work_window_start: str | None = None
    work_window_end: str | None = None
    calculation_basis: str | None = None
    default_currency: str | None = None
    theme: str | None = None
    leave_policy: dict[str, Any] | None = None
    confirm_policy: bool | None = None


def _check_hhmm(value: str, field: str) -> str:
    if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value):
        raise HTTPException(422, detail=f"{field} must be HH:MM (24-hour)")
    return value


def _payload(user: User) -> dict[str, object]:
    policy, pstatus = get_policy(user)
    return {
        **user_public(user),
        "leave_policy": policy,
        "policy_status": pstatus,
        "defaults": DEFAULT_POLICY,
        "targets": list(VALID_TARGETS),
        "bases": list(VALID_BASES),
    }


@router.get("")
def get_settings_route(user: User = Depends(get_current_user)) -> dict[str, object]:
    return _payload(user)


@router.patch("")
def patch_settings(
    body: SettingsPatch,
    user: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    if body.display_name is not None:
        name = body.display_name.strip()
        if not name or len(name) > 80:
            raise HTTPException(422, detail="display_name must be 1-80 characters")
        user.display_name = name
    if body.target_daily_seconds is not None:
        if body.target_daily_seconds not in VALID_TARGETS:
            raise HTTPException(
                422, detail="target_daily_seconds must be between 7h and 12h in 15-minute steps"
            )
        user.target_daily_seconds = body.target_daily_seconds
    if body.company_expected_daily_seconds is not None:
        if body.company_expected_daily_seconds not in VALID_TARGETS:
            raise HTTPException(
                422,
                detail="company_expected_daily_seconds must be between 7h and 12h "
                "in 15-minute steps",
            )
        user.company_expected_daily_seconds = body.company_expected_daily_seconds
    new_start, new_end = user.work_window_start, user.work_window_end
    if body.work_window_start is not None:
        new_start = _check_hhmm(body.work_window_start, "work_window_start")
    if body.work_window_end is not None:
        new_end = _check_hhmm(body.work_window_end, "work_window_end")
    if new_start >= new_end:
        raise HTTPException(422, detail="work window end must be after start")
    user.work_window_start, user.work_window_end = new_start, new_end
    if body.calculation_basis is not None:
        if body.calculation_basis not in VALID_BASES:
            raise HTTPException(
                422, detail="calculation_basis must be COMBINED_FLOOR or TOTAL_SPAN"
            )
        user.calculation_basis = body.calculation_basis
    if body.default_currency is not None:
        code = body.default_currency.strip().upper()
        if len(code) != 3 or not code.isalpha():
            raise HTTPException(422, detail="currency must be a 3-letter code")
        user.default_currency = code
    if body.theme is not None:
        if body.theme not in ("light", "dark", "system"):
            raise HTTPException(422, detail="theme must be light, dark or system")
        user.theme = body.theme
    if body.leave_policy is not None or body.confirm_policy is not None:
        stored = json.loads(user.leave_policy_json) if user.leave_policy_json else {}
        if body.leave_policy:
            for key, value in body.leave_policy.items():
                if key in DEFAULT_POLICY:
                    stored[key] = value
                elif key == "confirmed":
                    stored["confirmed"] = bool(value)
        if body.confirm_policy is True:
            stored["confirmed"] = True
        elif body.confirm_policy is False:
            stored["confirmed"] = False
        user.leave_policy_json = json.dumps(stored)
    user.updated_by = user.user_id
    db.commit()
    return _payload(user)
