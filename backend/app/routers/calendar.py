"""Unified calendar: per-day attendance + expense totals + events for a month."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AttendanceLog, AttendanceStatus, CalendarEvent, Expense, User
from app.security import get_current_user, require_csrf
from app.serializers import attendance_dict
from app.utils import month_bounds, parse_date

router = APIRouter(prefix="/calendar", tags=["calendar"])


def _event_dict(e: CalendarEvent) -> dict[str, Any]:
    return {
        "event_id": e.event_id,
        "event_date": e.event_date,
        "title": e.title,
        "event_time": e.event_time,
        "notes": e.notes,
    }


def _ordered_events(stmt: Any) -> Any:
    return stmt.order_by(
        CalendarEvent.event_date,
        CalendarEvent.event_time.is_(None),
        CalendarEvent.event_time,
        CalendarEvent.event_id,
    )


class EventIn(BaseModel):
    event_date: str
    title: str = Field(min_length=1, max_length=120)
    event_time: str | None = None
    notes: str | None = None

    @field_validator("event_date")
    @classmethod
    def _date(cls, v: str) -> str:
        return parse_date(v).isoformat()

    @field_validator("event_time")
    @classmethod
    def _time(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        text = v.strip()
        try:
            datetime.strptime(text, "%H:%M")
        except ValueError as exc:
            raise ValueError("event_time must be HH:MM (24h)") from exc
        return text

    @field_validator("notes")
    @classmethod
    def _notes(cls, v: str | None) -> str | None:
        return (v.strip() or None) if v else None


@router.get("")
def get_calendar(
    year: int,
    month: int,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if not 1 <= month <= 12 or not 2000 <= year <= 2100:
        raise HTTPException(422, detail="invalid year or month")
    start, end = month_bounds(year, month)
    att_rows = db.execute(
        select(AttendanceLog, AttendanceStatus)
        .join(AttendanceStatus, AttendanceLog.status_id == AttendanceStatus.status_id)
        .where(
            AttendanceLog.log_date >= start.isoformat(), AttendanceLog.log_date <= end.isoformat()
        )
    ).all()
    att_by_date = {a.log_date: attendance_dict(a, s) for a, s in att_rows}
    exp_rows = db.execute(
        select(Expense.expense_date, func.sum(Expense.amount_minor), func.count(Expense.expense_id))
        .where(Expense.expense_date >= start.isoformat(), Expense.expense_date <= end.isoformat())
        .group_by(Expense.expense_date)
    ).all()
    exp_by_date = {
        d: {"total_minor": int(total or 0), "count": int(count)} for d, total, count in exp_rows
    }
    ev_rows = db.scalars(
        _ordered_events(
            select(CalendarEvent).where(
                CalendarEvent.event_date >= start.isoformat(),
                CalendarEvent.event_date <= end.isoformat(),
            )
        )
    ).all()
    ev_by_date: dict[str, list[dict[str, Any]]] = {}
    for e in ev_rows:
        ev_by_date.setdefault(e.event_date, []).append(_event_dict(e))
    days = []
    d = start
    while d <= end:
        iso = d.isoformat()
        att = att_by_date.get(iso)
        exp = exp_by_date.get(iso, {"total_minor": 0, "count": 0})
        days.append(
            {
                "date": iso,
                "day": d.day,
                "weekday": d.weekday(),
                "attendance": att,
                "expense": exp,
                "events": ev_by_date.get(iso, []),
            }
        )
        d = date.fromordinal(d.toordinal() + 1)
    total_expense = db.scalar(
        select(func.coalesce(func.sum(Expense.amount_minor), 0)).where(
            Expense.expense_date >= start.isoformat(), Expense.expense_date <= end.isoformat()
        )
    )
    return {
        "year": year,
        "month": month,
        "first_weekday": start.weekday(),
        "days": days,
        "total_expense_minor": int(total_expense or 0),
    }


@router.get("/events")
def list_events(
    date_filter: str | None = Query(None, alias="date"),
    from_: str | None = Query(None, alias="from"),
    to: str | None = Query(None, alias="to"),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(CalendarEvent)
    if date_filter:
        stmt = stmt.where(CalendarEvent.event_date == parse_date(date_filter).isoformat())
    if from_:
        stmt = stmt.where(CalendarEvent.event_date >= parse_date(from_).isoformat())
    if to:
        stmt = stmt.where(CalendarEvent.event_date <= parse_date(to).isoformat())
    return [_event_dict(e) for e in db.scalars(_ordered_events(stmt)).all()]


@router.post("/events", status_code=201)
def create_event(
    body: EventIn, user: User = Depends(require_csrf), db: Session = Depends(get_db)
) -> dict[str, Any]:
    e = CalendarEvent(**body.model_dump(), created_by=user.user_id, updated_by=user.user_id)
    db.add(e)
    db.commit()
    db.refresh(e)
    return _event_dict(e)


@router.patch("/events/{event_id}")
def patch_event(
    event_id: int,
    body: EventIn,
    user: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    e = db.get(CalendarEvent, event_id)
    if e is None:
        raise HTTPException(404, detail="Event not found")
    for key, value in body.model_dump().items():
        setattr(e, key, value)
    e.updated_by = user.user_id
    db.commit()
    db.refresh(e)
    return _event_dict(e)


@router.delete("/events/{event_id}", status_code=204)
def delete_event(
    event_id: int, _: User = Depends(require_csrf), db: Session = Depends(get_db)
) -> None:
    e = db.get(CalendarEvent, event_id)
    if e is None:
        raise HTTPException(404, detail="Event not found")
    db.delete(e)
    db.commit()
