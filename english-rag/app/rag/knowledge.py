#!/usr/bin/env python3
"""Build deduplicated English-learning Q&A from preserved conversation messages."""

from __future__ import annotations

import argparse
import os
import re
import unicodedata
import uuid
from dataclasses import dataclass
from difflib import SequenceMatcher

from app.config import DB_NAME, RUNTIME_DIR, database_connection
from app.db import initialize_schema_if_missing


MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
MIN_SIMILARITY = 0.93
MIN_TEXT_OVERLAP = 0.35
ITEM_NAMESPACE = uuid.UUID("4c2a9c89-4785-4f6f-a4b0-bcb3c7d0044f")
NEGATION = re.compile(
    r"不|没|無|无|非|别|勿|不能|不会|不想|\b(?:not|no|never|without|cannot|can't|don't|won't)\b",
    re.I,
)
NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
ENGLISH_WORD = re.compile(r"[a-z]{3,}", re.I)
COMMON_WORDS = {
    "the", "and", "for", "with", "that", "this", "what", "how", "say",
    "english", "translate", "you", "your", "are", "was", "were", "have",
    "has", "had", "can", "could", "would", "should", "from", "about",
    "into", "like", "really", "found", "it's", "why",
}


@dataclass(frozen=True)
class Pair:
    conversation_id: uuid.UUID
    user_message_id: uuid.UUID
    assistant_message_id: uuid.UUID
    user_position: int
    assistant_position: int
    question: str
    answer: str
    created_at: object


def normalized_question(text: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split())


def extract_pairs(rows: list[dict]) -> list[Pair]:
    pairs = []
    pending = None
    candidates = []

    def finish() -> None:
        if pending is None or not candidates:
            return
        chosen = next(
            (row for row in reversed(candidates) if row["channel"] == "final"),
            candidates[-1],
        )
        pairs.append(
            Pair(
                pending["conversation_id"],
                pending["message_id"],
                chosen["message_id"],
                pending["position"],
                chosen["position"],
                pending["text"].strip(),
                chosen["text"].strip(),
                pending["created_at"],
            )
        )

    current_conversation = None
    for row in rows:
        if row["conversation_id"] != current_conversation:
            finish()
            pending = None
            candidates = []
            current_conversation = row["conversation_id"]
        if row["role"] == "user":
            finish()
            pending = row if row["text"] and row["text"].strip() else None
            candidates = []
        elif (
            pending is not None
            and row["role"] == "assistant"
            and row["text"]
            and row["text"].strip()
        ):
            if row["channel"] in (None, "final") and row["recipient"] in (None, "all"):
                candidates.append(row)
    finish()
    return pairs


def compatible(a: str, b: str) -> bool:
    if NUMBER.findall(a) != NUMBER.findall(b):
        return False
    if bool(NEGATION.search(a)) != bool(NEGATION.search(b)):
        return False
    if SequenceMatcher(None, a, b).ratio() < MIN_TEXT_OVERLAP:
        return False
    a_words = set(ENGLISH_WORD.findall(a)) - COMMON_WORDS
    b_words = set(ENGLISH_WORD.findall(b)) - COMMON_WORDS
    if a_words and b_words and not a_words.intersection(b_words):
        return False
    return True


def embed(questions: list[str]):
    os.environ.setdefault("HF_HOME", str(RUNTIME_DIR / "hf-cache"))
    import numpy as np
    from fastembed import TextEmbedding

    model = TextEmbedding(
        model_name=MODEL_NAME,
        cache_dir=str(RUNTIME_DIR / "model-cache"),
        threads=4,
    )
    vectors = np.asarray(list(model.embed(questions, batch_size=32)), dtype=np.float32)
    if len(vectors):
        vectors /= np.linalg.norm(vectors, axis=1)[:, None]
    return vectors


def build_groups(pairs: list[Pair]):
    """Complete-link clusters keep every member close to every other member."""
    import numpy as np

    by_question: dict[str, list[Pair]] = {}
    for pair in pairs:
        by_question.setdefault(normalized_question(pair.question), []).append(pair)
    for occurrences in by_question.values():
        occurrences.sort(
            key=lambda pair: (
                str(pair.created_at or ""),
                str(pair.conversation_id),
                pair.user_position,
            )
        )
    keys = sorted(
        by_question,
        key=lambda key: (
            (
                str(by_question[key][0].created_at or ""),
                str(by_question[key][0].conversation_id),
                by_question[key][0].user_position,
            ),
            key,
        ),
    )
    if not keys:
        return [], by_question, np.empty((0, 384), dtype=np.float32)
    vectors = embed(keys)
    similarity = vectors @ vectors.T
    groups: list[list[int]] = []
    for index, key in enumerate(keys):
        choice = None
        best = MIN_SIMILARITY
        for group_index, group in enumerate(groups):
            scores = [float(similarity[index, member]) for member in group]
            if all(
                score >= MIN_SIMILARITY and compatible(key, keys[member])
                for score, member in zip(scores, group)
            ):
                score = min(scores)
                if score > best:
                    choice, best = group_index, score
        if choice is None:
            groups.append([index])
        else:
            groups[choice].append(index)
    return [(keys, group, vectors, similarity) for group in groups], by_question, vectors


def refresh_knowledge(db) -> dict[str, int]:
    from psycopg.rows import dict_row

    with db.cursor(row_factory=dict_row) as cursor:
        cursor.execute("""SELECT conversation_id, message_id, position, role, channel,
                                 recipient, created_at, text
                          FROM messages ORDER BY conversation_id, position""")
        pairs = extract_pairs(cursor.fetchall())
    groups, by_question, _ = build_groups(pairs)
    # Compute the complete new snapshot before replacing either derived table.
    items = []
    sources = []
    semantic_count = 0
    exact_count = 0
    for keys, group, vectors, similarity in groups:
        canonical_key = keys[group[0]]
        canonical = by_question[canonical_key][0]
        item_id = uuid.uuid5(
            ITEM_NAMESPACE, f"{canonical.conversation_id}:{canonical.user_message_id}"
        )
        source_count = sum(len(by_question[keys[index]]) for index in group)
        items.append(
            (
                item_id,
                canonical.question,
                canonical.answer,
                canonical_key,
                MODEL_NAME,
                vectors[group[0]].tolist(),
                source_count,
            )
        )
        for index in group:
            key = keys[index]
            for pair in by_question[key]:
                kind = (
                    "canonical"
                    if pair == canonical
                    else ("exact" if index == group[0] else "semantic")
                )
                score = (
                    1.0
                    if index == group[0]
                    else min(1.0, float(similarity[group[0], index]))
                )
                exact_count += kind == "exact"
                semantic_count += kind == "semantic"
                sources.append(
                    (
                        pair.conversation_id,
                        pair.user_message_id,
                        pair.assistant_message_id,
                        item_id,
                        pair.user_position,
                        pair.assistant_position,
                        pair.question,
                        pair.answer,
                        kind,
                        score,
                    )
                )
    with db.cursor() as cursor:
        cursor.execute("DELETE FROM knowledge_sources")
        cursor.execute("DELETE FROM knowledge_items")
        cursor.executemany(
            """INSERT INTO knowledge_items
            (item_id, question, answer, normalized_question, embedding_model, embedding, source_count)
            VALUES (%s, %s, %s, %s, %s, %s, %s)""",
            items,
        )
        cursor.executemany(
            """INSERT INTO knowledge_sources
            (conversation_id, user_message_id, assistant_message_id, item_id,
             user_position, assistant_position, question, answer, match_kind, similarity)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            sources,
        )
    return {
        "pairs": len(pairs),
        "items": len(items),
        "exact": exact_count,
        "semantic": semantic_count,
    }


def main() -> int:
    import psycopg

    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    with psycopg.connect(dbname=DB_NAME, **database_connection()) as db:
        with db.cursor() as cursor:
            initialize_schema_if_missing(cursor)
        result = refresh_knowledge(db)
    print(
        f"Knowledge: {result['items']} items from {result['pairs']} Q&A pairs; "
        f"{result['exact']} exact and {result['semantic']} semantic duplicates merged"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
