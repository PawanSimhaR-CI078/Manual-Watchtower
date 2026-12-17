"""Intelligence routes: summary, series, leave simulation, exit time."""

from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AttendanceLog, AttendanceStatus, User
from app.policy import VALID_BASES, VALID_TARGETS, get_policy
from app.security import get_current_user
from app.services import intelligence as svc
from app.utils import month_bounds, parse_date, period_bounds

router = APIRouter(prefix="/intelligence", tags=["intelligence"])


def load_day_rows(db: Session, start: date, end: date) -> list[svc.DayRow]:
    rows = db.execute(
        select(AttendanceLog, AttendanceStatus.status_code)
        .join(AttendanceStatus, AttendanceLog.status_id == AttendanceStatus.status_id)
        .where(
            AttendanceLog.log_date >= start.isoformat(), AttendanceLog.log_date <= end.isoformat()
        )
        .order_by(AttendanceLog.log_date)
    ).all()
    return [
        svc.DayRow(
            log_date=a.log_date,
            status_code=code,
            combined_floor_seconds=a.combined_floor_seconds,
            total_span_seconds=a.total_span_seconds,
            break_outside_seconds=a.break_outside_seconds,
        )
        for a, code in rows
    ]


def _validate(basis: str, target: int) -> None:
    if basis not in VALID_BASES:
        raise HTTPException(422, detail="basis must be COMBINED_FLOOR or TOTAL_SPAN")
    if target not in VALID_TARGETS:
        raise HTTPException(422, detail="target must be between 7h and 12h in 15-minute steps")


@router.get("/summary")
def get_summary(
    period: str = "month",
    anchor: str | None = None,
    basis: str | None = None,
    target: int | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    basis = basis or user.calculation_basis
    target = target or user.target_daily_seconds
    _validate(basis, target)
    try:
        a = parse_date(anchor) if anchor else date.today()
        start, end = period_bounds(period, a)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    policy, pstatus = get_policy(user)
    rows = load_day_rows(db, start, end)
    result = svc.summary(rows, basis, target, policy, pstatus)
    result.update({"period": period, "from": start.isoformat(), "to": end.isoformat()})
    return result


@router.get("/series")
def get_series(
    period: str = "month",
    anchor: str | None = None,
    basis: str | None = None,
    target: int | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    basis = basis or user.calculation_basis
    target = target or user.target_daily_seconds
    _validate(basis, target)
    try:
        a = parse_date(anchor) if anchor else date.today()
        start, end = period_bounds(period, a)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    policy, pstatus = get_policy(user)
    rows = load_day_rows(db, start, end)
    result = svc.series(rows, basis, target, policy, pstatus)
    result.update({"period": period, "from": start.isoformat(), "to": end.isoformat()})
    return result


class LeaveSimIn(BaseModel):
    anchor: str | None = None
    basis: str | None = None
    target: int | None = None
    leave_days: int = 0


@router.post("/leave-simulation")
def leave_simulation(
    body: LeaveSimIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    basis = body.basis or user.calculation_basis
    target = body.target or user.target_daily_seconds
    _validate(basis, target)
    try:
        anchor = parse_date(body.anchor) if body.anchor else date.today()
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    if body.leave_days < 0 or body.leave_days > 366:
        raise HTTPException(422, detail="leave_days must be between 0 and 366")
    start, end = month_bounds(anchor.year, anchor.month)
    policy, pstatus = get_policy(user)
    rows = [r for r in load_day_rows(db, start, end) if r.log_date <= anchor.isoformat()]
    return svc.leave_simulation(rows, basis, target, policy, pstatus, end, anchor, body.leave_days)


class ExitIn(BaseModel):
    check_in: str
    target_seconds: int
    break_seconds: int = 0
    basis: str = "COMBINED_FLOOR"


@router.post("/exit-time")
def exit_time(body: ExitIn, _: User = Depends(get_current_user)) -> dict[str, Any]:
    if body.basis not in VALID_BASES:
        raise HTTPException(422, detail="basis must be COMBINED_FLOOR or TOTAL_SPAN")
    try:
        return svc.exit_time(body.check_in, body.target_seconds, body.break_seconds, body.basis)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc


@router.get("/health-check")
def health_check(
    _: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, int]:
    return {"attendance_rows": db.scalar(select(func.count()).select_from(AttendanceLog)) or 0}
