"""Shared PostgreSQL connection and schema initialization helpers."""

from __future__ import annotations

import psycopg

from app.config import DB_NAME, MIGRATIONS_DIR, database_connection


def connect(*, connect_timeout: int | None = 5) -> psycopg.Connection:
    params = database_connection()
    if connect_timeout is not None:
        params["connect_timeout"] = connect_timeout
    return psycopg.connect(dbname=DB_NAME, **params)


def initialize_schema_if_missing(cursor) -> bool:
    cursor.execute("""SELECT to_regclass('public.conversations'),
                             to_regclass('public.messages'),
                             to_regclass('public.knowledge_items'),
                             to_regclass('public.knowledge_sources'),
                             to_regclass('public.rag_messages'),
                             to_regclass('public.rag_documents')""")
    if all(cursor.fetchone()):
        return False
    schema = (MIGRATIONS_DIR / "001_initial_schema.sql").read_text(encoding="utf-8")
    for statement in schema.split(";"):
        if statement.strip():
            cursor.execute(statement)
    return True
