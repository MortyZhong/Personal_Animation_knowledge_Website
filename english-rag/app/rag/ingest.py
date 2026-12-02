#!/usr/bin/env python3
"""Read a public ChatGPT share directly into the local PostgreSQL database.

Install: python3 -m pip install -r english-rag/requirements.txt
Example: PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.ingest

The page's linear_conversation array defines the order. Message UUIDs are retained
as stable keys and imported once across all share links, never sorted
lexicographically. The sibling password file and .env connect this program to
the Docker PostgreSQL container.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable
from urllib.parse import urlparse

from app.config import DB_NAME, RUNTIME_DIR, database_connection, local_setting
from app.db import initialize_schema_if_missing
from app.rag.knowledge import refresh_knowledge, refresh_knowledge_incremental
from app.rag.review_cards import refresh_review_cards, refresh_review_cards_incremental


def share_id_from_url(url: str) -> str:
    parsed = urlparse(url)
    parts = parsed.path.strip("/").split("/")
    if (
        parsed.scheme != "https"
        or parsed.hostname != "chatgpt.com"
        or len(parts) != 2
        or parts[0] != "share"
        or not parts[1]
    ):
        raise ValueError("Expected an https://chatgpt.com/share/<id> URL")
    return parts[1]


def utc_time(value: object) -> str | None:
    if not isinstance(value, (int, float)):
        return None
    return datetime.fromtimestamp(value, timezone.utc).isoformat()


def plain_text(content: object) -> str | None:
    if not isinstance(content, dict):
        return None
    parts = content.get("parts")
    if not isinstance(parts, list):
        return None
    text = []
    for part in parts:
        if isinstance(part, str):
            text.append(part)
        elif isinstance(part, dict) and isinstance(part.get("text"), str):
            text.append(part["text"])
    return "\n".join(text) if text else None


def fetch_share(url: str, timeout_ms: int, headed: bool) -> dict:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise RuntimeError(
            "Install Playwright: python3 -m pip install playwright && python3 -m playwright install chromium"
        ) from exc

    share_id = share_id_from_url(url)
    browser_libs = RUNTIME_DIR / "browser-libs"
    if browser_libs.is_dir():
        os.environ["LD_LIBRARY_PATH"] = str(browser_libs) + (
            ":" + os.environ["LD_LIBRARY_PATH"]
            if os.environ.get("LD_LIBRARY_PATH")
            else ""
        )
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=not headed)
        try:
            page = browser.new_page()

            def route_request(route) -> None:
                if route.request.resource_type in {"image", "media", "font", "stylesheet"}:
                    route.abort()
                else:
                    route.continue_()

            page.route("**/*", route_request)
            response = page.goto(
                url, wait_until="domcontentloaded", timeout=timeout_ms
            )
            if response is not None and response.status >= 400:
                raise RuntimeError(
                    f"Share page returned HTTP {response.status}: {page.title()}"
                )
            page.wait_for_function(
                """shareId => Object.values(window.__reactRouterContext?.state?.loaderData ?? {})
                    .some(route => route?.sharedConversationId === shareId &&
                        Array.isArray(route?.serverResponse?.data?.linear_conversation))""",
                arg=share_id,
                timeout=timeout_ms,
            )
            data = page.evaluate(
                """shareId => {
                    const route = Object.values(window.__reactRouterContext.state.loaderData)
                        .find(item => item?.sharedConversationId === shareId);
                    return route.serverResponse.data;
                }""",
                share_id,
            )
            return data
        finally:
            browser.close()


def normalize(data: dict, url: str) -> list[dict]:
    share_id = share_id_from_url(url)
    nodes = data.get("linear_conversation")
    mapping = data.get("mapping")
    if (
        data.get("conversation_id") != share_id
        or not isinstance(nodes, list)
        or not isinstance(mapping, dict)
    ):
        raise ValueError(
            "Share data lacks the expected conversation ID, linear order, or mapping"
        )

    records = []
    seen = set()
    previous_id = None
    for position, node in enumerate(nodes):
        if not isinstance(node, dict) or not isinstance(node.get("id"), str):
            raise ValueError(f"Invalid node at position {position}")
        node_id = node["id"]
        if node_id in seen or node_id not in mapping:
            raise ValueError(
                f"Duplicate or unmapped node at position {position}: {node_id}"
            )
        if position and node.get("parent") != previous_id:
            raise ValueError(
                f"Broken parent chain at position {position}: {node_id}"
            )
        seen.add(node_id)
        previous_id = node_id

        message = node.get("message")
        if not isinstance(message, dict):  # The initial root node has no message.
            continue
        if message.get("id") != node_id:
            raise ValueError(f"Message ID differs from node ID: {node_id}")
        author = message.get("author") or {}
        content = message.get("content") or {}
        metadata = message.get("metadata") or {}
        records.append(
            {
                "conversation_id": share_id,
                "backing_conversation_id": data.get("backing_conversation_id"),
                "share_url": url,
                "position": position,
                "message_id": node_id,
                "parent_id": node.get("parent"),
                "role": author.get("role"),
                "author_name": author.get("name"),
                "recipient": message.get("recipient"),
                "channel": message.get("channel") or metadata.get("channel"),
                "created_at": utc_time(message.get("create_time")),
                "updated_at": utc_time(message.get("update_time")),
                "content_type": content.get("content_type"),
                "text": plain_text(content),
                "content": content,
                "status": message.get("status"),
                "model": metadata.get("model_slug")
                or metadata.get("resolved_model_slug"),
                "raw_message": message,
            }
        )
    return records


def knowledge_counts(cursor) -> dict[str, int]:
    cursor.execute("""SELECT (SELECT count(*) FROM knowledge_sources),
                             (SELECT count(*) FROM knowledge_items),
                             (SELECT count(*) FROM knowledge_sources WHERE match_kind = 'exact'),
                             (SELECT count(*) FROM knowledge_sources WHERE match_kind = 'semantic')""")
    pairs, items, exact, semantic = cursor.fetchone()
    return {"pairs": pairs, "items": items, "exact": exact, "semantic": semantic}


def write_postgres(
    data: dict, records: list[dict], url: str, *,
    on_stage: Callable[[str], None] | None = None,
) -> tuple[dict[str, int], dict[str, int]]:
    try:
        import psycopg
        from psycopg.types.json import Jsonb
    except ImportError as exc:
        raise RuntimeError(
            "Install dependencies: python3 -m pip install -r english-rag/requirements.txt"
        ) from exc

    connection = database_connection()
    with psycopg.connect(
        dbname="postgres",
        autocommit=True,
        **connection,
    ) as admin:
        exists = admin.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s", (DB_NAME,)
        ).fetchone()
        if not exists:
            admin.execute("CREATE DATABASE english_rag")
    with psycopg.connect(
        dbname=DB_NAME,
        **connection,
    ) as db:
        with db.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(71944612039371850)")
            initialize_schema_if_missing(cursor)
            cursor.execute("SELECT to_regclass('messages_global_id_idx')")
            duplicates_removed = 0
            if cursor.fetchone()[0] is None:
                # Older imports keyed messages by (conversation_id, message_id).
                # Keep the first imported copy before adding the global guard.
                cursor.execute("""DELETE FROM messages AS message
                                  USING (
                                      SELECT conversation_id, message_id
                                      FROM (
                                          SELECT m.conversation_id, m.message_id,
                                                 row_number() OVER (
                                                     PARTITION BY m.message_id
                                                     ORDER BY c.fetched_at, m.conversation_id
                                                 ) AS copy_number
                                          FROM messages AS m
                                          JOIN conversations AS c USING (conversation_id)
                                      ) AS copies
                                      WHERE copy_number > 1
                                  ) AS duplicate
                                  WHERE message.conversation_id = duplicate.conversation_id
                                    AND message.message_id = duplicate.message_id""")
                duplicates_removed = cursor.rowcount
                cursor.execute("""CREATE UNIQUE INDEX messages_global_id_idx
                                  ON messages (message_id)""")
            cursor.execute(
                """INSERT INTO conversations
                   (conversation_id, backing_conversation_id, share_url, title,
                    created_at, updated_at, fetched_at)
                   VALUES (%s, %s, %s, %s, %s, %s, now())
                   ON CONFLICT (conversation_id) DO UPDATE SET
                   backing_conversation_id=EXCLUDED.backing_conversation_id,
                   share_url=EXCLUDED.share_url, title=EXCLUDED.title,
                   created_at=EXCLUDED.created_at, updated_at=EXCLUDED.updated_at,
                   fetched_at=EXCLUDED.fetched_at""",
                (
                    data["conversation_id"],
                    data.get("backing_conversation_id"),
                    url,
                    data.get("title"),
                    utc_time(data.get("create_time")),
                    utc_time(data.get("update_time")),
                ),
            )
            cursor.execute(
                "SELECT message_id FROM messages WHERE message_id = ANY(%s::uuid[])",
                ([row["message_id"] for row in records],),
            )
            existing_ids = {str(row[0]) for row in cursor.fetchall()}
            new_records = [
                row for row in records if row["message_id"] not in existing_ids
            ]
            cursor.executemany(
                """INSERT INTO messages
                   (conversation_id, message_id, position, parent_id, role,
                    author_name, recipient, channel, created_at, updated_at,
                    content_type, text, content, status, model, raw_message)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                [
                    (
                        row["conversation_id"],
                        row["message_id"],
                        row["position"],
                        row["parent_id"],
                        row["role"],
                        row["author_name"],
                        row["recipient"],
                        row["channel"],
                        row["created_at"],
                        row["updated_at"],
                        row["content_type"],
                        row["text"],
                        Jsonb(row["content"]),
                        row["status"],
                        row["model"],
                        Jsonb(row["raw_message"]),
                    )
                    for row in new_records
                ],
            )
        if duplicates_removed > 0:
            if on_stage:
                on_stage("updating_knowledge")
            knowledge = refresh_knowledge(db)
            if on_stage:
                on_stage("updating_cards")
            refresh_review_cards(db)
        elif new_records:
            if on_stage:
                on_stage("updating_knowledge")
            knowledge = refresh_knowledge_incremental(
                db, {uuid.UUID(data["conversation_id"])}
            )
            if on_stage:
                on_stage("updating_cards")
            if knowledge["full_rebuild"]:
                refresh_review_cards(db)
            else:
                refresh_review_cards_incremental(
                    db, knowledge["new_sources"], knowledge["question_vectors"]
                )
        else:
            with db.cursor() as cursor:
                knowledge = knowledge_counts(cursor)
        with db.cursor() as cursor:
            cursor.execute("SELECT to_regclass('public.review_cards')")
            if cursor.fetchone()[0] is not None:
                cursor.execute("SELECT count(*) FROM review_cards")
                knowledge["review_cards"] = cursor.fetchone()[0]
            else:
                knowledge["review_cards"] = 0
        return {
            "seen": len(records),
            "already_stored": len(existing_ids),
            "new": len(new_records),
            "duplicates_removed": duplicates_removed,
        }, knowledge


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "url",
        nargs="?",
        default=local_setting("SHARE_URL"),
        help="Public share URL (defaults to SHARE_URL in sibling .env)",
    )
    parser.add_argument(
        "--input-json",
        type=Path,
        help="Read saved share page data instead of opening a browser",
    )
    parser.add_argument(
        "--timeout", type=int, default=60, help="Page timeout in seconds"
    )
    parser.add_argument(
        "--headed", action="store_true", help="Show browser for troubleshooting"
    )
    args = parser.parse_args()
    if not args.url:
        parser.error("Provide a share URL or set SHARE_URL in english-rag/.env")
    try:
        data = (
            json.loads(args.input_json.read_text(encoding="utf-8"))
            if args.input_json
            else fetch_share(args.url, args.timeout * 1000, args.headed)
        )
        records = normalize(data, args.url)
        import_counts, knowledge = write_postgres(data, records, args.url)
    except Exception as exc:
        print(f"Import failed: {exc}", file=sys.stderr)
        return 1
    print(
        f"Share {data['conversation_id']}: {import_counts['seen']} messages in source order; "
        f"{import_counts['already_stored']} already stored, {import_counts['new']} newly imported"
    )
    if import_counts["duplicates_removed"]:
        print(
            f"Removed {import_counts['duplicates_removed']} overlapping copies from earlier imports"
        )
    print(
        f"Knowledge: {knowledge['items']} items from {knowledge['pairs']} Q&A pairs; "
        f"{knowledge['exact']} exact and {knowledge['semantic']} semantic duplicates merged"
    )
    print(f"Database: {DB_NAME} via {database_connection()['host']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
