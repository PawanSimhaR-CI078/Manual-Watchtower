"""Attendance CRUD + status lookup + punches."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AttendanceLog, AttendancePunch, AttendanceStatus, User, WorkYear
from app.security import get_current_user, require_csrf
from app.serializers import attendance_dict, punch_dict, status_dict
from app.utils import day_name, parse_date, parse_hms, quality_flags

router = APIRouter(prefix="/attendance", tags=["attendance"])


class AttendanceIn(BaseModel):
    log_date: str
    status_code: str
    floor_2_seconds: int | None = None
    floor_1_seconds: int | None = None
    combined_floor_seconds: int | None = None
    break_outside_seconds: int | None = None
    total_span_seconds: int | None = None
    first_check_in: str | None = None
    last_check_out: str | None = None
    remarks: str | None = None

    @field_validator("log_date")
    @classmethod
    def _date(cls, v: str) -> str:
        return parse_date(v).isoformat()

    @field_validator(
        "floor_2_seconds",
        "floor_1_seconds",
        "combined_floor_seconds",
        "break_outside_seconds",
        "total_span_seconds",
    )
    @classmethod
    def _nonneg(cls, v: int | None) -> int | None:
        if v is not None and v < 0:
            raise ValueError("duration must be zero or positive")
        return v

    @field_validator("first_check_in", "last_check_out")
    @classmethod
    def _time(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return None
        parse_hms(v)
        return v


class AttendancePatch(BaseModel):
    status_code: str | None = None
    floor_2_seconds: int | None = None
    floor_1_seconds: int | None = None
    combined_floor_seconds: int | None = None
    break_outside_seconds: int | None = None
    total_span_seconds: int | None = None
    first_check_in: str | None = None
    last_check_out: str | None = None
    remarks: str | None = None
    model_config = {"extra": "forbid"}


class PunchIn(BaseModel):
    zone_name: str | None = None
    segment_type: str = "OTHER"
    punch_in_time: str | None = None
    punch_out_time: str | None = None
    is_missing_punch: bool = False


def _status_by_code(db: Session, code: str) -> AttendanceStatus:
    s = db.scalars(select(AttendanceStatus).where(AttendanceStatus.status_code == code)).first()
    if s is None:
        raise HTTPException(422, detail=f"Unknown status_code {code!r}")
    return s


def _ensure_year(db: Session, log_date: str, user_id: int) -> int:
    year = int(log_date[:4])
    wy = db.scalars(select(WorkYear).where(WorkYear.calendar_year == year)).first()
    if wy is None:
        wy = WorkYear(calendar_year=year, created_by=user_id, updated_by=user_id)
        db.add(wy)
        db.flush()
    return wy.year_id


@router.get("/statuses")
def list_statuses(
    _: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    rows = db.scalars(select(AttendanceStatus).order_by(AttendanceStatus.sort_order)).all()
    return [status_dict(s) for s in rows]


@router.get("")
def list_attendance(
    from_: str | None = Query(None, alias="from"),
    to: str | None = None,
    status_code: str | None = None,
    floor: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    q = select(AttendanceLog, AttendanceStatus).join(
        AttendanceStatus, AttendanceLog.status_id == AttendanceStatus.status_id
    )
    if from_:
        q = q.where(AttendanceLog.log_date >= parse_date(from_).isoformat())
    if to:
        q = q.where(AttendanceLog.log_date <= parse_date(to).isoformat())
    if status_code:
        q = q.where(AttendanceStatus.status_code == status_code)
    if floor == "1":
        q = q.where(AttendanceLog.floor_1_seconds.is_not(None))
    elif floor == "2":
        q = q.where(AttendanceLog.floor_2_seconds.is_not(None))
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    rows = db.execute(
        q.order_by(AttendanceLog.log_date.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {
        "items": [attendance_dict(a, s) for a, s in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.post("", status_code=201)
def create_attendance(
    body: AttendanceIn,
    user: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    existing = db.scalars(
        select(AttendanceLog).where(AttendanceLog.log_date == body.log_date)
    ).first()
    if existing is not None:
        raise HTTPException(409, detail="Attendance already exists for this date")
    status = _status_by_code(db, body.status_code)
    flags = quality_flags(
        body.floor_2_seconds,
        body.floor_1_seconds,
        body.combined_floor_seconds,
        body.break_outside_seconds,
        body.total_span_seconds,
    )
    log = AttendanceLog(
        year_id=_ensure_year(db, body.log_date, user.user_id),
        log_date=body.log_date,
        day_of_week=day_name(parse_date(body.log_date)),
        status_id=status.status_id,
        floor_2_seconds=body.floor_2_seconds,
        floor_1_seconds=body.floor_1_seconds,
        combined_floor_seconds=body.combined_floor_seconds,
        break_outside_seconds=body.break_outside_seconds,
        total_span_seconds=body.total_span_seconds,
        first_check_in=body.first_check_in,
        last_check_out=body.last_check_out,
        remarks=body.remarks,
        source_kind="MANUAL",
        data_quality_flags=json.dumps(flags) if flags else None,
        created_by=user.user_id,
        updated_by=user.user_id,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return attendance_dict(log, status)


def _get_day(db: Session, log_date: str) -> tuple[AttendanceLog, AttendanceStatus]:
    try:
        d = parse_date(log_date).isoformat()
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    row = db.execute(
        select(AttendanceLog, AttendanceStatus)
        .join(AttendanceStatus, AttendanceLog.status_id == AttendanceStatus.status_id)
        .where(AttendanceLog.log_date == d)
    ).first()
    if row is None:
        raise HTTPException(404, detail="Attendance record not found")
    return row[0], row[1]


@router.get("/{log_date}")
def get_attendance(
    log_date: str, _: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    log, status = _get_day(db, log_date)
    punches = db.scalars(
        select(AttendancePunch).where(AttendancePunch.attendance_id == log.attendance_id)
    ).all()
    data = attendance_dict(log, status)
    data["punches"] = [punch_dict(p) for p in punches]
    return data


@router.patch("/{log_date}")
def patch_attendance(
    log_date: str,
    body: AttendancePatch,
    user: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    log, _row_status = _get_day(db, log_date)
    data = body.model_dump(exclude_unset=True)
    if "status_code" in data and data["status_code"] is not None:
        log.status_id = _status_by_code(db, data.pop("status_code")).status_id
    else:
        data.pop("status_code", None)
    for key, value in data.items():
        if (
            key
            in (
                "floor_2_seconds",
                "floor_1_seconds",
                "combined_floor_seconds",
                "break_outside_seconds",
                "total_span_seconds",
            )
            and value is not None
            and value < 0
        ):
            raise HTTPException(422, detail=f"{key} must be zero or positive")
        if key in ("first_check_in", "last_check_out") and value:
            try:
                parse_hms(value)
            except ValueError as exc:
                raise HTTPException(422, detail=str(exc)) from exc
        setattr(
            log,
            key,
            value or None if key in ("first_check_in", "last_check_out", "remarks") else value,
        )
    log.source_kind = "MANUAL"
    flags = quality_flags(
        log.floor_2_seconds,
        log.floor_1_seconds,
        log.combined_floor_seconds,
        log.break_outside_seconds,
        log.total_span_seconds,
    )
    log.data_quality_flags = json.dumps(flags) if flags else None
    log.updated_by = user.user_id
    db.commit()
    db.refresh(log)
    refreshed_status = db.get(AttendanceStatus, log.status_id)
    assert refreshed_status is not None
    return attendance_dict(log, refreshed_status)


@router.delete("/{log_date}", status_code=204)
def delete_attendance(
    log_date: str,
    confirm: bool = False,
    user: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> None:
    if not confirm:
        raise HTTPException(422, detail="confirm=true is required to delete")
    log, _row_status = _get_day(db, log_date)
    db.delete(log)
    db.commit()


@router.get("/{log_date}/punches")
def list_punches(
    log_date: str, _: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    log, _row_status = _get_day(db, log_date)
    rows = db.scalars(
        select(AttendancePunch).where(AttendancePunch.attendance_id == log.attendance_id)
    ).all()
    return [punch_dict(p) for p in rows]


@router.post("/{log_date}/punches", status_code=201)
def add_punch(
    log_date: str,
    body: PunchIn,
    user: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    log, _row_status = _get_day(db, log_date)
    if body.segment_type not in ("FLOOR_2", "FLOOR_1", "BREAK_OUTSIDE", "OTHER"):
        raise HTTPException(422, detail="invalid segment_type")
    if not (body.punch_in_time or body.punch_out_time or body.is_missing_punch):
        raise HTTPException(422, detail="punch needs a time or is_missing_punch=true")
    for t in (body.punch_in_time, body.punch_out_time):
        if t:
            try:
                parse_hms(t)
            except ValueError as exc:
                raise HTTPException(422, detail=str(exc)) from exc
    p = AttendancePunch(
        attendance_id=log.attendance_id,
        zone_name=body.zone_name,
        segment_type=body.segment_type,
        punch_in_time=body.punch_in_time,
        punch_out_time=body.punch_out_time,
        is_missing_punch=1 if body.is_missing_punch else 0,
        created_by=user.user_id,
        updated_by=user.user_id,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return punch_dict(p)


@router.delete("/punches/{punch_id}", status_code=204)
def delete_punch(
    punch_id: int, user: User = Depends(require_csrf), db: Session = Depends(get_db)
) -> None:
    p = db.get(AttendancePunch, punch_id)
    if p is None:
        raise HTTPException(404, detail="Punch not found")
    db.delete(p)
    db.commit()
