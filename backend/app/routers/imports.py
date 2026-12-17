"""Historical data loader routes (preview / commit) and import history."""

from __future__ import annotations

import hashlib
import json
import sqlite3
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.etl import historical_seed as loader
from app.etl import keka_raw
from app.models import (
    AttendanceLog,
    AttendancePunch,
    AttendanceStatus,
    ImportBatch,
    User,
    WorkYear,
    utcnow,
)
from app.security import get_current_user, require_csrf
from app.utils import day_name, format_duration, parse_date

router = APIRouter(prefix="/imports", tags=["imports"])
MAX_UPLOAD_BYTES = 5 * 1024 * 1024


def _uploads_dir() -> Path:
    d = get_settings().db_file.parent / ".uploads"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _raw_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(get_settings().db_file, isolation_level=None)
    conn.execute("PRAGMA busy_timeout=5000")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


@router.post("/historical/preview")
async def historical_preview(
    file: UploadFile = File(...),
    _: User = Depends(require_csrf),
) -> dict[str, Any]:
    name = (file.filename or "").lower()
    if not name.endswith(".json"):
        raise HTTPException(422, detail="Only .json seed files are accepted")
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, detail="File too large (max 5 MB)")
    dest = _uploads_dir() / "pending.json"
    dest.write_bytes(data)
    try:
        doc = loader.read_seed(dest)
    except loader.SeedValidationError as exc:
        dest.unlink(missing_ok=True)
        return {
            "file_hash": None,
            "errors": [f"{e.where}: {e.message}" for e in exc.errors][:100],
            "total": 0,
            "inserted": 0,
            "updated": 0,
            "unchanged": 0,
            "warnings": [],
            "rows": [],
        }
    final = _uploads_dir() / f"{doc.sha256}.json"
    dest.replace(final)
    conn = _raw_conn()
    try:
        p = loader.preview(doc, conn)
    finally:
        conn.close()
    return {
        "file_hash": doc.sha256,
        "filename": file.filename,
        "total": p.total,
        "inserted": p.inserted,
        "updated": p.updated,
        "unchanged": p.unchanged,
        "errors": p.errors,
        "warnings": p.warnings,
        "rows": p.rows,
    }


class CommitBody(BaseModel):
    file_hash: str
    conflict_policy: str = "skip"


@router.post("/historical/commit")
def historical_commit(
    body: CommitBody,
    _: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if body.conflict_policy not in ("skip", "overwrite"):
        raise HTTPException(422, detail="conflict_policy must be skip or overwrite")
    if "/" in body.file_hash or "\\" in body.file_hash or not body.file_hash:
        raise HTTPException(422, detail="invalid file_hash")
    path = _uploads_dir() / f"{body.file_hash}.json"
    if not path.exists():
        raise HTTPException(
            409, detail="No preview found for this file_hash; upload and preview first"
        )
    try:
        doc = loader.read_seed(path)
    except loader.SeedValidationError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    if doc.sha256 != body.file_hash:
        raise HTTPException(422, detail="file_hash mismatch")
    # Release the request session's BEGIN IMMEDIATE lock before the loader opens its own.
    db.rollback()
    conn = _raw_conn()
    try:
        try:
            report = loader.apply(doc, conn, conflict_policy=body.conflict_policy)
        except loader.SeedValidationError as exc:
            raise HTTPException(422, detail=str(exc)) from exc
        except sqlite3.Error as exc:
            raise HTTPException(500, detail=f"Import failed and was rolled back: {exc}") from exc
    finally:
        conn.close()
    return {
        "import_id": report.import_id,
        "status": report.status,
        "total": report.total,
        "inserted": report.inserted,
        "updated": report.updated,
        "unchanged": report.unchanged,
    }


class KekaPreviewBody(BaseModel):
    raw_text: str
    year: int | None = None


class KekaCommitBody(KekaPreviewBody):
    conflict_policy: str = "skip"


def _resolve_keka_year(db: Session, year: int | None) -> int:
    if year is None:
        latest = db.scalars(
            select(WorkYear.calendar_year).order_by(WorkYear.calendar_year.desc()).limit(1)
        ).first()
        return int(latest) if latest is not None else int(utcnow()[:4])
    if year < 2000 or year > 2100:
        raise HTTPException(422, detail="year must be between 2000 and 2100")
    return year


def _keka_differs(log: AttendanceLog, day: keka_raw.ParsedDay, status_id: int) -> bool:
    return (
        log.status_id != status_id
        or log.floor_2_seconds != day.floor_2_seconds
        or log.floor_1_seconds != day.floor_1_seconds
        or log.combined_floor_seconds != day.combined_floor_seconds
        or log.break_outside_seconds != day.break_outside_seconds
        or log.total_span_seconds != day.total_span_seconds
        or log.first_check_in != day.first_check_in
        or log.last_check_out != day.last_check_out
    )


def _keka_row(
    day: keka_raw.ParsedDay,
    existing: AttendanceLog | None,
    status_by_code: dict[str, AttendanceStatus],
) -> dict[str, Any]:
    status = status_by_code.get(day.status_code)
    action = "insert"
    warnings = list(day.warnings)
    if existing is not None:
        if existing.source_kind == "MANUAL":
            action = "skip_manual"
            warnings.append("Existing MANUAL row differs; it will not be overwritten")
        else:
            differs = status is None or _keka_differs(existing, day, status.status_id)
            action = "update" if differs else "unchanged"
    return {
        "log_date": day.log_date,
        "status_code": day.status_code,
        "status_label": status.display_label if status else day.status_code,
        "floor_2_seconds": day.floor_2_seconds,
        "floor_2_display": format_duration(day.floor_2_seconds),
        "floor_1_seconds": day.floor_1_seconds,
        "floor_1_display": format_duration(day.floor_1_seconds),
        "combined_floor_seconds": day.combined_floor_seconds,
        "combined_floor_display": format_duration(day.combined_floor_seconds),
        "break_outside_seconds": day.break_outside_seconds,
        "break_outside_display": format_duration(day.break_outside_seconds),
        "total_span_seconds": day.total_span_seconds,
        "total_span_display": format_duration(day.total_span_seconds),
        "first_check_in": day.first_check_in,
        "last_check_out": day.last_check_out,
        "flags": day.flags,
        "warnings": warnings,
        "punch_count": len(day.punches),
        "action": action,
        "existing_source": existing.source_kind if existing else None,
    }


def _keka_status_map(db: Session) -> dict[str, AttendanceStatus]:
    rows = db.scalars(select(AttendanceStatus)).all()
    return {s.status_code: s for s in rows}


def _keka_existing(db: Session, dates: list[str]) -> dict[str, AttendanceLog]:
    if not dates:
        return {}
    rows = db.scalars(select(AttendanceLog).where(AttendanceLog.log_date.in_(dates))).all()
    return {r.log_date: r for r in rows}


@router.post("/keka/preview")
def keka_preview(
    body: KekaPreviewBody,
    _: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    year = _resolve_keka_year(db, body.year)
    parsed = keka_raw.parse_keka_text(body.raw_text, year)
    statuses = _keka_status_map(db)
    existing = _keka_existing(db, [d.log_date for d in parsed.days])
    rows = [_keka_row(d, existing.get(d.log_date), statuses) for d in parsed.days]
    errors = list(parsed.errors)
    for code in {d.status_code for d in parsed.days}:
        if code not in statuses:
            errors.append(f"status {code} is not seeded in the database")
    return {
        "year": year,
        "total": len(rows),
        "inserted": sum(1 for r in rows if r["action"] == "insert"),
        "updated": sum(1 for r in rows if r["action"] == "update"),
        "unchanged": sum(1 for r in rows if r["action"] == "unchanged"),
        "skipped": sum(1 for r in rows if r["action"] == "skip_manual"),
        "errors": errors,
        "warnings": list(parsed.warnings),
        "rows": rows,
    }


@router.post("/keka/commit")
def keka_commit(
    body: KekaCommitBody,
    user: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if body.conflict_policy not in ("skip", "overwrite"):
        raise HTTPException(422, detail="conflict_policy must be skip or overwrite")
    year = _resolve_keka_year(db, body.year)
    parsed = keka_raw.parse_keka_text(body.raw_text, year)
    if parsed.errors:
        raise HTTPException(422, detail="Keka parse errors: " + "; ".join(parsed.errors[:10]))
    statuses = _keka_status_map(db)
    for code in {d.status_code for d in parsed.days}:
        if code not in statuses:
            raise HTTPException(422, detail=f"status {code} is not seeded in the database")
    if not parsed.days:
        raise HTTPException(422, detail="No Keka day blocks found")

    now = utcnow()
    file_hash = hashlib.sha256(body.raw_text.encode("utf-8")).hexdigest()
    batch = ImportBatch(
        source_filename=f"keka-raw-paste-{year}.txt",
        file_hash=file_hash,
        source_kind="KEKA_RAW",
        import_started_at=now,
        import_completed_at=None,
        import_status="RUNNING",
        total_rows=len(parsed.days),
        inserted_rows=0,
        updated_rows=0,
        skipped_rows=0,
        error_summary=json.dumps(parsed.warnings) if parsed.warnings else None,
        created_by=user.user_id,
        updated_by=user.user_id,
    )
    db.add(batch)
    inserted = updated = unchanged = skipped = 0
    try:
        db.flush()
        existing = _keka_existing(db, [d.log_date for d in parsed.days])
        years: dict[int, int] = {
            int(y.calendar_year): y.year_id for y in db.scalars(select(WorkYear)).all()
        }
        for day in parsed.days:
            status = statuses[day.status_code]
            log = existing.get(day.log_date)
            if log is not None:
                if log.source_kind == "MANUAL":
                    skipped += 1
                    continue
                if body.conflict_policy == "skip" and _keka_differs(log, day, status.status_id):
                    skipped += 1
                    continue
                if not _keka_differs(log, day, status.status_id):
                    unchanged += 1
                    continue
                log.status_id = status.status_id
                log.floor_2_seconds = day.floor_2_seconds
                log.floor_1_seconds = day.floor_1_seconds
                log.combined_floor_seconds = day.combined_floor_seconds
                log.break_outside_seconds = day.break_outside_seconds
                log.total_span_seconds = day.total_span_seconds
                log.first_check_in = day.first_check_in
                log.last_check_out = day.last_check_out
                log.source_kind = "KEKA_RAW"
                log.source_batch_id = batch.import_id
                log.data_quality_flags = json.dumps(day.flags) if day.flags else None
                log.updated_by = user.user_id
                db.execute(
                    delete(AttendancePunch).where(
                        AttendancePunch.attendance_id == log.attendance_id
                    )
                )
                target = log
                updated += 1
            else:
                log_year = int(day.log_date[:4])
                if log_year not in years:
                    wy = WorkYear(
                        calendar_year=log_year,
                        created_by=user.user_id,
                        updated_by=user.user_id,
                    )
                    db.add(wy)
                    db.flush()
                    years[log_year] = wy.year_id
                target = AttendanceLog(
                    year_id=years[log_year],
                    log_date=day.log_date,
                    day_of_week=day_name(parse_date(day.log_date)),
                    status_id=status.status_id,
                    floor_2_seconds=day.floor_2_seconds,
                    floor_1_seconds=day.floor_1_seconds,
                    combined_floor_seconds=day.combined_floor_seconds,
                    break_outside_seconds=day.break_outside_seconds,
                    total_span_seconds=day.total_span_seconds,
                    first_check_in=day.first_check_in,
                    last_check_out=day.last_check_out,
                    remarks=None,
                    source_kind="KEKA_RAW",
                    source_batch_id=batch.import_id,
                    data_quality_flags=json.dumps(day.flags) if day.flags else None,
                    created_by=user.user_id,
                    updated_by=user.user_id,
                )
                db.add(target)
                db.flush()
                inserted += 1
            for p in day.punches:
                db.add(
                    AttendancePunch(
                        attendance_id=target.attendance_id,
                        zone_name=p["zone_name"],
                        segment_type=p["segment_type"],
                        punch_in_time=p["punch_in_time"],
                        punch_out_time=p["punch_out_time"],
                        is_missing_punch=1 if p["is_missing_punch"] else 0,
                        created_by=user.user_id,
                        updated_by=user.user_id,
                    )
                )
        batch.import_status = "COMPLETED"
        batch.import_completed_at = utcnow()
        batch.inserted_rows = inserted
        batch.updated_rows = updated
        batch.skipped_rows = skipped + unchanged
        batch.updated_by = user.user_id
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {
        "import_id": batch.import_id,
        "status": batch.import_status,
        "total": len(parsed.days),
        "inserted": inserted,
        "updated": updated,
        "unchanged": unchanged,
        "skipped": skipped,
    }


@router.get("")
def list_imports(
    _: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    rows = db.scalars(select(ImportBatch).order_by(ImportBatch.import_id.desc()).limit(100)).all()
    return [
        {
            "import_id": b.import_id,
            "source_filename": b.source_filename,
            "file_hash": b.file_hash,
            "source_kind": b.source_kind,
            "import_started_at": b.import_started_at,
            "import_completed_at": b.import_completed_at,
            "import_status": b.import_status,
            "total_rows": b.total_rows,
            "inserted_rows": b.inserted_rows,
            "updated_rows": b.updated_rows,
            "skipped_rows": b.skipped_rows,
            "error_summary": b.error_summary,
        }
        for b in rows
    ]
