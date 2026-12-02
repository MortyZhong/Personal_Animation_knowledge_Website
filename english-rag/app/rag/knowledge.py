#!/usr/bin/env python3
"""Build deduplicated English-learning Q&A from preserved conversation messages."""

from __future__ import annotations

import argparse
import os
import re
import threading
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
_MODEL_LOCK = threading.Lock()
_EMBEDDING_MODEL = None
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


def get_embedding_model():
    global _EMBEDDING_MODEL
    if _EMBEDDING_MODEL is None:
        with _MODEL_LOCK:
            if _EMBEDDING_MODEL is None:
                os.environ.setdefault("HF_HOME", str(RUNTIME_DIR / "hf-cache"))
                from fastembed import TextEmbedding

                _EMBEDDING_MODEL = TextEmbedding(
                    model_name=MODEL_NAME,
                    cache_dir=str(RUNTIME_DIR / "model-cache"),
                    threads=4,
                )
    return _EMBEDDING_MODEL


def warm_embedding_model() -> None:
    get_embedding_model()


def embed(questions: list[str]):
    import numpy as np

    if not questions:
        return np.empty((0, 384), dtype=np.float32)
    model = get_embedding_model()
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


def refresh_knowledge_incremental(
    db, conversation_ids: set[uuid.UUID] | None = None
) -> dict:
    """Add newly paired sources without rebuilding stable derived knowledge."""
    import numpy as np
    from psycopg.rows import dict_row

    def full_rebuild() -> dict:
        return {
            **refresh_knowledge(db),
            "full_rebuild": True,
            "new_sources": [],
            "question_vectors": {},
        }

    def counts() -> dict[str, int]:
        with db.cursor() as cursor:
            cursor.execute("""SELECT (SELECT count(*) FROM knowledge_sources),
                                     (SELECT count(*) FROM knowledge_items),
                                     (SELECT count(*) FROM knowledge_sources
                                      WHERE match_kind = 'exact'),
                                     (SELECT count(*) FROM knowledge_sources
                                      WHERE match_kind = 'semantic')""")
            pairs, items, exact, semantic = cursor.fetchone()
        return {"pairs": pairs, "items": items, "exact": exact, "semantic": semantic}

    with db.cursor(row_factory=dict_row) as cursor:
        cursor.execute("""SELECT item_id, normalized_question, embedding_model, embedding
                          FROM knowledge_items ORDER BY item_id""")
        existing_items = cursor.fetchall()
        if not existing_items or any(
            item["embedding_model"] != MODEL_NAME for item in existing_items
        ):
            return full_rebuild()

        if conversation_ids is None:
            cursor.execute("""SELECT conversation_id, message_id, position, role, channel,
                                     recipient, created_at, text
                              FROM messages ORDER BY conversation_id, position""")
            message_rows = cursor.fetchall()
            cursor.execute("""SELECT conversation_id, user_message_id,
                                     assistant_message_id
                              FROM knowledge_sources""")
        else:
            identifiers = list(conversation_ids)
            cursor.execute("""SELECT conversation_id, message_id, position, role, channel,
                                     recipient, created_at, text
                              FROM messages WHERE conversation_id = ANY(%s::uuid[])
                              ORDER BY conversation_id, position""", (identifiers,))
            message_rows = cursor.fetchall()
            cursor.execute("""SELECT conversation_id, user_message_id,
                                     assistant_message_id
                              FROM knowledge_sources
                              WHERE conversation_id = ANY(%s::uuid[])""", (identifiers,))
        existing_sources = {
            (row["conversation_id"], row["user_message_id"]):
                row["assistant_message_id"]
            for row in cursor.fetchall()
        }

    pairs = extract_pairs(message_rows)
    current_pairs = {
        (pair.conversation_id, pair.user_message_id): pair for pair in pairs
    }
    if any(
        key not in current_pairs or current_pairs[key].assistant_message_id != assistant_id
        for key, assistant_id in existing_sources.items()
    ):
        return full_rebuild()

    new_pairs = [
        pair for pair in pairs
        if (pair.conversation_id, pair.user_message_id) not in existing_sources
    ]
    if not new_pairs:
        return {
            **counts(), "full_rebuild": False,
            "new_sources": [], "question_vectors": {},
        }

    by_question: dict[str, list[Pair]] = {}
    for pair in new_pairs:
        by_question.setdefault(normalized_question(pair.question), []).append(pair)
    for occurrences in by_question.values():
        occurrences.sort(key=lambda pair: (
            str(pair.created_at or ""), str(pair.conversation_id), pair.user_position
        ))
    keys = sorted(by_question, key=lambda key: (
        str(by_question[key][0].created_at or ""),
        str(by_question[key][0].conversation_id),
        by_question[key][0].user_position,
        key,
    ))
    vectors = embed(keys)
    loaded_vectors = np.asarray(
        [item["embedding"] for item in existing_items], dtype=np.float32
    )
    exact_items = {
        item["normalized_question"]: item["item_id"] for item in existing_items
    }
    new_items: list[tuple] = []
    new_canonicals: list[tuple[uuid.UUID, str, np.ndarray]] = []
    source_rows: list[tuple] = []
    new_sources: list[dict] = []
    question_vectors: dict[tuple[uuid.UUID, uuid.UUID], np.ndarray] = {}
    deltas: dict[uuid.UUID, int] = {}

    for key, vector in zip(keys, vectors):
        occurrences = by_question[key]
        item_id = exact_items.get(key)
        match_kind = "exact" if item_id is not None else "canonical"
        similarity = 1.0
        if item_id is None:
            candidates = []
            scores = loaded_vectors @ vector
            for index in np.flatnonzero(scores >= MIN_SIMILARITY):
                item = existing_items[int(index)]
                candidates.append((
                    float(scores[index]), item["item_id"],
                    item["normalized_question"],
                ))
            for candidate_id, candidate_key, candidate_vector in new_canonicals:
                score = float(candidate_vector @ vector)
                if score >= MIN_SIMILARITY:
                    candidates.append((score, candidate_id, candidate_key))
            for score, candidate_id, candidate_key in sorted(candidates, reverse=True):
                if compatible(key, candidate_key):
                    item_id = candidate_id
                    match_kind = "semantic"
                    similarity = min(1.0, score)
                    break
        if item_id is None:
            canonical = occurrences[0]
            item_id = uuid.uuid5(
                ITEM_NAMESPACE, f"{canonical.conversation_id}:{canonical.user_message_id}"
            )
            new_items.append((
                item_id, canonical.question, canonical.answer, key, MODEL_NAME,
                vector.tolist(), len(occurrences),
            ))
            new_canonicals.append((item_id, key, vector))
            exact_items[key] = item_id
        else:
            deltas[item_id] = deltas.get(item_id, 0) + len(occurrences)

        for index, pair in enumerate(occurrences):
            kind = "exact" if match_kind == "canonical" and index else match_kind
            score = 1.0 if kind != "semantic" else similarity
            source_rows.append((
                pair.conversation_id, pair.user_message_id, pair.assistant_message_id,
                item_id, pair.user_position, pair.assistant_position,
                pair.question, pair.answer, kind, score,
            ))
            new_sources.append({
                "conversation_id": pair.conversation_id,
                "user_message_id": pair.user_message_id,
                "question": pair.question,
                "answer": pair.answer,
            })
            question_vectors[(pair.conversation_id, pair.user_message_id)] = vector

    with db.cursor() as cursor:
        cursor.executemany(
            """INSERT INTO knowledge_items
               (item_id, question, answer, normalized_question, embedding_model, embedding, source_count)
               VALUES (%s, %s, %s, %s, %s, %s, %s)""", new_items,
        )
        cursor.executemany(
            """UPDATE knowledge_items
               SET source_count = source_count + %s, refreshed_at = now()
               WHERE item_id = %s""",
            [(delta, item_id) for item_id, delta in deltas.items()],
        )
        cursor.executemany(
            """INSERT INTO knowledge_sources
               (conversation_id, user_message_id, assistant_message_id, item_id,
                user_position, assistant_position, question, answer, match_kind, similarity)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""", source_rows,
        )
    return {
        **counts(),
        "full_rebuild": False,
        "new_sources": new_sources,
        "question_vectors": question_vectors,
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
