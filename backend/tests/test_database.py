"""Database foundation tests: pragmas, constraints, transactions, migrations."""

from __future__ import annotations

from pathlib import Path

import pytest
from sqlalchemy import event, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import REPO_ROOT, get_settings
from app.database import create_sqlite_engine
from app.models import (
    AttendanceLog,
    AttendanceStatus,
    CategoryBudget,
    Expense,
    ExpenseCategory,
    PaymentMethod,
    User,
    WorkYear,
)


def _status_id(session: Session, code: str) -> int:
    return session.scalars(
        select(AttendanceStatus.status_id).where(AttendanceStatus.status_code == code)
    ).one()


def _year_id(session: Session) -> int:
    wy = WorkYear(calendar_year=2026)
    session.add(wy)
    session.flush()
    return wy.year_id


def test_connection_pragmas(tmp_engine) -> None:  # type: ignore[no-untyped-def]
    with tmp_engine.connect() as conn:
        assert conn.execute(text("PRAGMA journal_mode")).scalar_one().lower() == "wal"
        assert conn.execute(text("PRAGMA foreign_keys")).scalar_one() == 1
        assert conn.execute(text("PRAGMA synchronous")).scalar_one() == 2  # FULL
        assert conn.execute(text("PRAGMA busy_timeout")).scalar_one() == 5000


def test_transactions_begin_immediate(tmp_engine) -> None:  # type: ignore[no-untyped-def]
    statements: list[str] = []

    def capture(conn, cursor, statement, parameters, context, executemany):  # type: ignore[no-untyped-def]
        statements.append(statement)

    event.listen(tmp_engine, "before_cursor_execute", capture)
    try:
        with Session(tmp_engine) as session:
            session.execute(select(1))
            session.commit()
    finally:
        event.remove(tmp_engine, "before_cursor_execute", capture)
    assert any(s.strip().upper() == "BEGIN IMMEDIATE" for s in statements)


def test_foreign_keys_enforced(tmp_engine) -> None:  # type: ignore[no-untyped-def]
    with Session(tmp_engine) as session:
        session.add(
            AttendanceLog(
                year_id=999,
                log_date="2026-10-20",
                status_id=1,
                source_kind="MANUAL",
            )
        )
        with pytest.raises(IntegrityError):
            session.flush()


def test_check_constraints_reject_bad_data(tmp_engine) -> None:  # type: ignore[no-untyped-def]
    with Session(tmp_engine) as session:
        year_id = _year_id(session)
        sid = _status_id(session, "ATTENDANCE")
        session.add(
            AttendanceLog(year_id=year_id, log_date="2026-10-20", status_id=sid, floor_2_seconds=-1)
        )
        with pytest.raises(IntegrityError):
            session.flush()
    with Session(tmp_engine) as session:
        cat = session.scalars(select(ExpenseCategory)).first()
        pm = session.scalars(select(PaymentMethod)).first()
        assert cat is not None and pm is not None
        session.add(
            Expense(
                expense_date="2026-12-01",
                category_id=cat.category_id,
                payment_method_id=pm.payment_method_id,
                title="zero",
                amount_minor=0,
            )
        )
        with pytest.raises(IntegrityError):
            session.flush()
    with Session(tmp_engine) as session:
        cat = session.scalars(select(ExpenseCategory)).first()
        assert cat is not None
        session.add(
            CategoryBudget(
                category_id=cat.category_id,
                budget_year=2026,
                budget_month=13,
                budget_amount_minor=100,
            )
        )
        with pytest.raises(IntegrityError):
            session.flush()


def test_unique_constraints(tmp_engine) -> None:  # type: ignore[no-untyped-def]
    with Session(tmp_engine) as session:
        year_id = _year_id(session)
        sid = _status_id(session, "ATTENDANCE")
        session.add(AttendanceLog(year_id=year_id, log_date="2026-10-20", status_id=sid))
        session.flush()
        session.add(AttendanceLog(year_id=year_id, log_date="2026-10-20", status_id=sid))
        with pytest.raises(IntegrityError):
            session.flush()
    with Session(tmp_engine) as session:
        cat = session.scalars(select(ExpenseCategory)).first()
        assert cat is not None
        for _ in range(2):
            session.add(
                CategoryBudget(
                    category_id=cat.category_id,
                    budget_year=2026,
                    budget_month=1,
                    budget_amount_minor=100,
                )
            )
        with pytest.raises(IntegrityError):
            session.flush()


def test_rollback_discards_changes(tmp_engine) -> None:  # type: ignore[no-untyped-def]
    with Session(tmp_engine) as session:
        year_id = _year_id(session)
        sid = _status_id(session, "ATTENDANCE")
        session.add(AttendanceLog(year_id=year_id, log_date="2026-10-21", status_id=sid))
        session.flush()
        assert session.scalars(
            select(AttendanceLog).where(AttendanceLog.log_date == "2026-10-21")
        ).one()
        session.rollback()
    with Session(tmp_engine) as session:
        assert (
            session.scalars(
                select(AttendanceLog).where(AttendanceLog.log_date == "2026-10-21")
            ).first()
            is None
        )


def test_updated_at_changes_on_update(tmp_engine) -> None:  # type: ignore[no-untyped-def]
    with Session(tmp_engine) as session:
        u = User(
            username="owner",
            password_hash="x",
            display_name="Owner",
            created_at="2000-01-01T00:00:00.000000Z",
            updated_at="2000-01-01T00:00:00.000000Z",
        )
        session.add(u)
        session.commit()
        assert u.created_at == "2000-01-01T00:00:00.000000Z"
        u.display_name = "Owner 2"
        session.commit()
        session.refresh(u)
        assert u.updated_at != "2000-01-01T00:00:00.000000Z"
        assert u.created_at == "2000-01-01T00:00:00.000000Z"


def test_alembic_upgrade_creates_schema_and_seeds(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from alembic import command
    from alembic.config import Config

    db_path = tmp_path / "migrated.db"
    monkeypatch.setenv("MW_DATABASE_PATH", str(db_path))
    get_settings.cache_clear()
    cfg = Config(str(REPO_ROOT / "backend" / "alembic.ini"))
    cfg.set_main_option("script_location", str(REPO_ROOT / "backend" / "migrations"))
    command.upgrade(cfg, "head")
    engine = create_sqlite_engine(db_path)
    try:
        with Session(engine) as session:
            assert len(session.scalars(select(AttendanceStatus)).all()) == 7
            assert len(session.scalars(select(ExpenseCategory)).all()) == 8
            assert len(session.scalars(select(PaymentMethod)).all()) == 6
            assert (
                session.execute(text("select version_num from alembic_version")).scalar_one()
                == "0003_company_expectation"
            )
            # Widened target constraint accepts 9h 15m and rejects 13h.
            session.add(
                User(
                    username="tester",
                    password_hash="x",
                    display_name="T",
                    target_daily_seconds=33300,
                )
            )
            session.commit()
            session.add(
                User(
                    username="tester2",
                    password_hash="x",
                    display_name="T2",
                    target_daily_seconds=46800,
                )
            )
            with pytest.raises(IntegrityError):
                session.commit()
            session.rollback()
    finally:
        engine.dispose()
        get_settings.cache_clear()
