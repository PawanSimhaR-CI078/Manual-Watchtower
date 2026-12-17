"""Application configuration loaded from environment / .env."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="MW_", env_file=REPO_ROOT / ".env", extra="ignore")

    env: str = "development"
    host: str = "127.0.0.1"
    port: int = 8000
    database_path: str = "backend/data/manual_watchtower.db"
    jwt_secret: str = "dev-only-change-me"
    session_ttl_minutes: int = 480
    cookie_secure: bool = False
    login_max_attempts: int = 5
    login_window_seconds: int = 300
    backup_dir: str = "backend/data/backups"
    backup_retention: int = 14
    dev_origin: str = "http://127.0.0.1:5173"

    @property
    def db_file(self) -> Path:
        p = Path(self.database_path)
        return p if p.is_absolute() else REPO_ROOT / p

    @property
    def backup_path(self) -> Path:
        p = Path(self.backup_dir)
        return p if p.is_absolute() else REPO_ROOT / p

    @property
    def database_url(self) -> str:
        return f"sqlite:///{self.db_file.as_posix()}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
