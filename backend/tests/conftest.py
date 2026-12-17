"""Shared pytest fixtures: fresh temp SQLite database per test, never the real app DB."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import create_sqlite_engine
from app.models import Base
from app.seeds import seed_reference_data


@pytest.fixture
def tmp_db_path(tmp_path: Path) -> Path:
    return tmp_path / "test.db"


@pytest.fixture
def tmp_engine(tmp_db_path: Path):  # type: ignore[no-untyped-def]
    engine = create_sqlite_engine(tmp_db_path)
    Base.metadata.create_all(engine)
    with Session(engine) as s:
        seed_reference_data(s)
    yield engine
    engine.dispose()


@pytest.fixture
def db_session(tmp_engine) -> Iterator[Session]:  # type: ignore[no-untyped-def]
    with Session(tmp_engine) as session:
        yield session


@pytest.fixture(autouse=True)
def _isolate_settings(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, tmp_db_path: Path
) -> Iterator[None]:
    """Point app settings at a temp DB/backup dir and clear the settings cache."""
    monkeypatch.setenv("MW_DATABASE_PATH", str(tmp_db_path))
    monkeypatch.setenv("MW_BACKUP_DIR", str(tmp_path / "backups"))
    monkeypatch.setenv("MW_JWT_SECRET", "test-secret-not-for-production")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
