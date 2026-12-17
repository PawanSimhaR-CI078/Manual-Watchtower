"""Unified calendar: per-day attendance + expense totals for a month."""

from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AttendanceLog, AttendanceStatus, Expense, User
from app.security import get_current_user
from app.serializers import attendance_dict
from app.utils import month_bounds

router = APIRouter(prefix="/calendar", tags=["calendar"])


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
    days = []
    d = start
    while d <= end:
        iso = d.isoformat()
        att = att_by_date.get(iso)
        exp = exp_by_date.get(iso, {"total_minor": 0, "count": 0})
        days.append(
            {"date": iso, "day": d.day, "weekday": d.weekday(), "attendance": att, "expense": exp}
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
