"""Historical data loader routes (preview / commit) and import history."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.etl import historical_seed as loader
from app.models import ImportBatch, User
from app.security import get_current_user, require_csrf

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
