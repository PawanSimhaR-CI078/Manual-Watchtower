"""Initial schema: all application tables + reference seed data.

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-17
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from app.models import Base
from app.seeds import seed_reference_data

revision: str = "0001_initial"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind)
    from sqlalchemy.orm import Session

    session = Session(bind=bind)
    try:
        seed_reference_data(session)
    finally:
        session.close()


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind())
