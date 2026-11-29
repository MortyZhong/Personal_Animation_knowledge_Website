#!/usr/bin/env python3
"""Retrieve deduplicated, source-backed English-learning Q&A; print JSON."""

from __future__ import annotations

import argparse
import json
import uuid

import numpy as np
import psycopg
from psycopg.rows import dict_row

from app.config import DB_NAME, database_connection
from app.rag.knowledge import MODEL_NAME, embed


def source_rows(cursor, item_id: uuid.UUID) -> list[dict]:
    cursor.execute(
        """SELECT s.question, s.answer, s.match_kind,
                  s.user_position, s.assistant_position,
                  c.share_url
           FROM knowledge_sources s
           JOIN conversations c USING (conversation_id)
           WHERE s.item_id = %s
           ORDER BY c.created_at NULLS LAST, s.user_position""",
        (item_id,),
    )
    return cursor.fetchall()


def search(query: str, limit: int = 5, min_score: float = 0.7) -> list[dict]:
    if not query.strip() or not 1 <= limit <= 20 or not 0 <= min_score <= 1:
        raise ValueError(
            "Enter a query, a limit from 1 to 20, and a score from 0 to 1"
        )
    vector = embed([query])[0]
    with psycopg.connect(dbname=DB_NAME, **database_connection()) as db:
        with db.cursor(row_factory=dict_row) as cursor:
            cursor.execute("""SELECT item_id, question, answer, source_count,
                                     embedding_model, embedding
                              FROM rag_documents""")
            rows = cursor.fetchall()
            if not rows:
                return []
            if any(row["embedding_model"] != MODEL_NAME for row in rows):
                raise RuntimeError(
                    "Stored embeddings use a different model; rerun python -m app.rag.knowledge"
                )
            vectors = np.asarray(
                [row["embedding"] for row in rows], dtype=np.float32
            )
            scores = vectors @ vector
            indices = np.argsort(scores)[::-1][:limit]
            results = []
            for index in indices:
                if scores[index] < min_score:
                    continue
                row = rows[int(index)]
                results.append(
                    {
                        "item_id": str(row["item_id"]),
                        "score": round(float(scores[index]), 4),
                        "question": row["question"],
                        "answer": row["answer"],
                        "source_count": row["source_count"],
                        "sources": source_rows(cursor, row["item_id"]),
                    }
                )
            return results


def get_item(item_id: str) -> dict | None:
    try:
        identifier = uuid.UUID(item_id)
    except (ValueError, AttributeError) as exc:
        raise ValueError("Invalid knowledge item ID") from exc
    with psycopg.connect(dbname=DB_NAME, **database_connection()) as db:
        with db.cursor(row_factory=dict_row) as cursor:
            cursor.execute(
                """SELECT item_id, question, answer, source_count
                   FROM rag_documents WHERE item_id = %s""",
                (identifier,),
            )
            row = cursor.fetchone()
            if row is None:
                return None
            return {
                "item_id": str(row["item_id"]),
                "question": row["question"],
                "answer": row["answer"],
                "source_count": row["source_count"],
                "sources": source_rows(cursor, identifier),
            }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("query", help="Question or topic to retrieve")
    parser.add_argument(
        "--limit", type=int, default=5, choices=range(1, 21), metavar="1..20"
    )
    parser.add_argument(
        "--min-score",
        type=float,
        default=0.7,
        help="Minimum cosine score (default: 0.7)",
    )
    args = parser.parse_args()
    if not 0 <= args.min_score <= 1:
        parser.error("--min-score must be between 0 and 1")
    print(
        json.dumps(
            search(args.query, args.limit, args.min_score),
            ensure_ascii=False,
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
