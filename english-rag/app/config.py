"""Shared paths, environment settings, and database connection parameters."""

from __future__ import annotations

import os
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
MIGRATIONS_DIR = BASE_DIR / "migrations"
RUNTIME_DIR = BASE_DIR / ".runtime"

DB_NAME = "english_rag"
DB_USER = "english_rag"
DB_PORT = 55432


def local_setting(name: str) -> str | None:
    if os.environ.get(name):
        return os.environ[name]
    config = BASE_DIR / ".env"
    if config.exists():
        for line in config.read_text(encoding="utf-8").splitlines():
            if line.startswith(name + "="):
                return line.partition("=")[2].strip()
    return None


def database_connection() -> dict:
    password_file = Path(
        local_setting("DB_PASSWORD_FILE") or BASE_DIR / "db_password.txt"
    )
    if not password_file.exists():
        raise RuntimeError(
            f"Docker database password file is missing: {password_file}"
        )
    return {
        "host": local_setting("DB_HOST") or "127.0.0.1",
        "port": int(local_setting("DB_PORT") or DB_PORT),
        "user": DB_USER,
        "password": password_file.read_text(encoding="utf-8").strip(),
    }
