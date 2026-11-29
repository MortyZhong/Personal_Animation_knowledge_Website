#!/usr/bin/env python3
"""Expose the English-learning PostgreSQL data as read-only MCP tools over stdio."""

from __future__ import annotations

from mcp.server import MCPServer
from psycopg.rows import dict_row

from app.db import connect
from app.rag.search import get_item, search


mcp = MCPServer("English Learning Database")


@mcp.tool()
def search_learning_history(
    query: str, limit: int = 5, min_score: float = 0.58
) -> list[dict]:
    """Find relevant past English questions and answers with similarity and share links."""
    if not isinstance(query, str) or not query.strip() or len(query) > 600:
        raise ValueError("Query must contain 1 to 600 characters")
    if not 1 <= limit <= 10 or not 0 <= min_score <= 1:
        raise ValueError("Limit must be 1 to 10 and min_score must be 0 to 1")
    matches = search(query.strip(), limit=limit, min_score=min_score)
    return [
        {
            "item_id": match["item_id"],
            "score": match["score"],
            "question": match["question"][:500],
            "answer_excerpt": match["answer"][:1200],
            "source_count": match["source_count"],
            "sources": [
                {
                    "share_url": source["share_url"],
                    "user_position": source["user_position"],
                    "assistant_position": source["assistant_position"],
                    "match_kind": source["match_kind"],
                }
                for source in match["sources"][:5]
            ],
        }
        for match in matches
    ]


@mcp.tool()
def get_learning_item(item_id: str) -> dict:
    """Read one merged Q&A entry and its original source questions and answers."""
    item = get_item(item_id)
    return {"found": item is not None, "item": item}


@mcp.tool()
def random_review_cards(limit: int = 10) -> list[dict]:
    """Get random Chinese and English review expressions with their share links."""
    if not 1 <= limit <= 20:
        raise ValueError("Limit must be between 1 and 20")
    with connect() as db:
        with db.cursor(row_factory=dict_row) as cursor:
            cursor.execute(
                """SELECT r.source_user_message_id, r.chinese, r.english,
                          c.share_url
                   FROM review_cards r
                   JOIN conversations c
                     ON c.conversation_id = r.source_conversation_id
                   ORDER BY random() LIMIT %s""",
                (limit,),
            )
            return [
                {
                    "card_id": str(row["source_user_message_id"]),
                    "chinese": row["chinese"],
                    "english": row["english"],
                    "share_url": row["share_url"],
                }
                for row in cursor.fetchall()
            ]


@mcp.tool()
def learning_database_stats() -> dict:
    """Count imported conversations, messages, merged Q&A, and review cards."""
    with connect() as db:
        with db.cursor(row_factory=dict_row) as cursor:
            cursor.execute("""SELECT
                (SELECT count(*) FROM conversations) AS conversations,
                (SELECT count(*) FROM messages) AS messages,
                (SELECT count(*) FROM knowledge_items) AS knowledge_items,
                (SELECT count(*) FROM review_cards) AS review_cards""")
            return cursor.fetchone()


if __name__ == "__main__":
    mcp.run(transport="stdio")
