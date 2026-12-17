"""Backup, verify, restore and app info (SQLite Online Backup API)."""

from __future__ import annotations

import hashlib
import re
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import text

from app.config import get_settings
from app.database import engine
from app.models import User
from app.security import get_current_user, require_csrf

router = APIRouter(prefix="/maintenance", tags=["maintenance"])
BACKUP_RE = re.compile(r"^mw-backup-\d{8}-\d{6}\.db$")


def _backup_dir() -> Path:
    d = get_settings().backup_path
    d.mkdir(parents=True, exist_ok=True)
    return d


def _sqlite_ro(path: Path) -> sqlite3.Connection:
    return sqlite3.connect(f"file:{path.as_posix()}?mode=ro", uri=True)


def _integrity(path: Path) -> str:
    conn = _sqlite_ro(path)
    try:
        res = conn.execute("PRAGMA integrity_check").fetchone()
        return str(res[0]) if res else "unknown"
    except sqlite3.Error:
        return "corrupt"
    finally:
        conn.close()


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _make_backup(prefix: str = "mw-backup") -> Path:
    settings = get_settings()
    _backup_dir()
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    name = f"{prefix}-{stamp}.db"
    target = _backup_dir() / name
    src = sqlite3.connect(settings.db_file)
    dst = sqlite3.connect(target)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    return target


def _safe_backup_path(filename: str) -> Path:
    if not BACKUP_RE.match(filename):
        raise HTTPException(422, detail="Invalid backup filename")
    path = (_backup_dir() / filename).resolve()
    if path.parent != _backup_dir().resolve() or not path.exists():
        raise HTTPException(404, detail="Backup not found")
    return path


@router.get("/backups")
def list_backups(_: User = Depends(get_current_user)) -> list[dict[str, Any]]:
    out = []
    for p in sorted(_backup_dir().glob("mw-backup-*.db"), reverse=True):
        if not BACKUP_RE.match(p.name):
            continue
        out.append(
            {
                "filename": p.name,
                "size_bytes": p.stat().st_size,
                "created_at": datetime.fromtimestamp(p.stat().st_mtime).strftime(
                    "%Y-%m-%dT%H:%M:%S"
                ),
                "integrity": _integrity(p),
            }
        )
    return out


@router.post("/backups", status_code=201)
def create_backup(_: User = Depends(require_csrf)) -> dict[str, Any]:
    target = _make_backup()
    integrity = _integrity(target)
    if integrity != "ok":
        raise HTTPException(500, detail=f"Backup integrity check failed: {integrity}")
    return {"filename": target.name, "size_bytes": target.stat().st_size, "sha256": _sha256(target)}


@router.post("/backups/{filename}/verify")
def verify_backup(filename: str, _: User = Depends(require_csrf)) -> dict[str, Any]:
    path = _safe_backup_path(filename)
    return {"filename": filename, "integrity": _integrity(path), "sha256": _sha256(path)}


class RestoreBody(BaseModel):
    filename: str
    confirm: str


@router.post("/restore")
def restore(body: RestoreBody, _: User = Depends(require_csrf)) -> dict[str, Any]:
    if body.confirm != "RESTORE":
        raise HTTPException(422, detail='confirm must be exactly "RESTORE"')
    path = _safe_backup_path(body.filename)
    if _integrity(path) != "ok":
        raise HTTPException(422, detail="Backup failed integrity check; refusing to restore")
    settings = get_settings()
    safety = _make_backup(prefix="mw-prerestore")
    engine.dispose()
    src = sqlite3.connect(path)
    dst = sqlite3.connect(settings.db_file)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    for suffix in ("-wal", "-shm"):
        p = Path(str(settings.db_file) + suffix)
        if p.exists():
            p.unlink()
    integrity = _integrity(settings.db_file)
    if integrity != "ok":
        raise HTTPException(500, detail=f"Restored database failed integrity check: {integrity}")
    return {"restored_from": body.filename, "safety_backup": safety.name, "integrity": integrity}


@router.get("/info")
def info(_: User = Depends(get_current_user)) -> dict[str, Any]:
    settings = get_settings()
    size = settings.db_file.stat().st_size if settings.db_file.exists() else 0
    backups = sorted(_backup_dir().glob("mw-backup-*.db"), reverse=True)
    return {
        "app": "Manual Watchtower",
        "version": "0.1.0",
        "environment": settings.env,
        "database": settings.database_path,
        "database_size_bytes": size,
        "last_backup": backups[0].name if backups else None,
    }


@router.post("/checkpoint")
def checkpoint(_: User = Depends(require_csrf)) -> dict[str, Any]:
    with engine.connect() as conn:
        res = conn.execute(text("PRAGMA wal_checkpoint(TRUNCATE)")).first()
    return {"result": list(res) if res else None}
