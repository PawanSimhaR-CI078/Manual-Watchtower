"""SQLite engine, pragmas and session management.

Every connection gets WAL, foreign_keys=ON, synchronous=FULL, busy_timeout=5000.
All transactions are opened with BEGIN IMMEDIATE via the ``begin`` event so write locks are
acquired up front (single-owner local app; see documents/architecture.md).
"""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings

PRAGMAS = (
    "PRAGMA journal_mode=WAL",
    "PRAGMA foreign_keys=ON",
    "PRAGMA synchronous=FULL",
    "PRAGMA busy_timeout=5000",
)


def create_sqlite_engine(path: Path, *, immediate: bool = True, readonly: bool = False) -> Engine:
    url = f"sqlite:///{path.as_posix()}"
    if readonly:
        url = f"sqlite:///file:{path.as_posix()}?mode=ro&uri=true"
    engine = create_engine(
        url,
        connect_args={"check_same_thread": False, "timeout": 5},
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_conn, _record):  # type: ignore[no-untyped-def]
        dbapi_conn.isolation_level = None
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA busy_timeout=5000")
        cur.execute("PRAGMA foreign_keys=ON")
        if not readonly:
            cur.execute("PRAGMA journal_mode=WAL")
            cur.execute("PRAGMA synchronous=FULL")
        cur.close()

    if immediate:

        @event.listens_for(engine, "begin")
        def _on_begin(conn):  # type: ignore[no-untyped-def]
            conn.exec_driver_sql("BEGIN IMMEDIATE")

    return engine


_settings = get_settings()
engine: Engine = create_sqlite_engine(_settings.db_file)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, class_=Session)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
