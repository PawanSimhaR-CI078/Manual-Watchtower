"""Calendar events (to-dos) per date.

Revision ID: 0004_calendar_events
Revises: 0003_company_expectation
Create Date: 2026-12-17
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from app.models import CalendarEvent

revision: str = "0004_calendar_events"
down_revision: str | None = "0003_company_expectation"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    if "calendar_events" not in sa.inspect(bind).get_table_names():
        CalendarEvent.__table__.create(bind)


def downgrade() -> None:
    bind = op.get_bind()
    if "calendar_events" in sa.inspect(bind).get_table_names():
        op.drop_table("calendar_events")
