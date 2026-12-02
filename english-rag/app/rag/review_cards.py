#!/usr/bin/env python3
"""Build source-backed review cards from translation Q&A in PostgreSQL."""

from __future__ import annotations

import argparse
import json
import re

import numpy as np
import psycopg

from app.config import DATA_DIR, DB_NAME, MIGRATIONS_DIR, database_connection
from app.rag.knowledge import embed


def load_curated_expressions() -> dict[str, str]:
    path = DATA_DIR / "curated_expressions.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"Expected a JSON object in {path}")
    return data


# Source question / answer excerpts selected for direct expression review.
# The script refuses to seed a card unless both texts still exist in the database.
EXPRESSIONS: dict[str, str] = load_curated_expressions()

HAN = re.compile(r"[\u4e00-\u9fff]")
LATIN = re.compile(r"[A-Za-z]")
BOLD = re.compile(r"\*\*(.+?)\*\*", re.S)
WRITING = re.compile(r":::writing\{[^\n]*\}\s*(.*?)\s*:::", re.S)
QUOTED = re.compile(r'[“\"]([^“”\"]{2,})[”\"]')
META_QUESTION = re.compile(
    r"为什么|什么是|什么意思|词根|发音|怎么读|区别|差别|语法|用法|怎么用|如何使用|解释一下|对吗|正确吗|可以吗"
)
DIRECT_TRANSLATION = re.compile(
    r"怎么说|怎么表达|翻译|英文|英语怎么|帮我优化|润色|改写"
)
ANSWER_CUE = re.compile(
    r"英语|英文|翻译|可以这样说|可以这样表达|自然表达|最自然|推荐|可以说"
)
BAD_CUE = re.compile(r"(?:❌|错误|不自然|不要|别说|不推荐|直译).{0,35}$", re.S)
WORD = re.compile(r"[A-Za-z]+(?:['’][A-Za-z]+)*|\d+(?:[.,]\d+)*|[\u4e00-\u9fff]")
MAX_CARD_WORDS = 100
MIN_SIMILARITY = 0.44
MIN_CUED_SIMILARITY = 0.36


def within_card_limit(chinese: str, english: str) -> bool:
    return (
        len(WORD.findall(chinese)) <= MAX_CARD_WORDS
        and len(WORD.findall(english)) <= MAX_CARD_WORDS
    )


def clean_english(value: str) -> str | None:
    text = re.sub(r"\s+", " ", value.strip().strip("\"'“”‘’` "))
    text = text.removeprefix("> ").strip()
    if (
        not text
        or not LATIN.search(text)
        or HAN.search(text)
        or re.search(r"[\ue000-\uf8ff]", text)
        or ":::" in text
    ):
        return None
    if text.lower().startswith(("http://", "https://")):
        return None
    return text


def english_from_answer(answer: str) -> str | None:
    for match in WRITING.finditer(answer):
        candidate = clean_english(match.group(1))
        if candidate:
            return candidate
    for match in BOLD.finditer(answer):
        if BAD_CUE.search(answer[max(0, match.start() - 45) : match.start()]):
            continue
        candidate = clean_english(match.group(1))
        if candidate:
            return candidate
    for line in answer.splitlines():
        if line.lstrip().startswith(">"):
            candidate = clean_english(
                line.lstrip().lstrip("> ").replace("**", "")
            )
            if candidate:
                return candidate
    for match in QUOTED.finditer(answer[:1000]):
        candidate = clean_english(match.group(1))
        if candidate:
            return candidate
    return None


def prepare_cards(
    db, *, rows: list[tuple] | None = None, question_vectors: dict | None = None
) -> tuple[list[tuple], dict[str, int]]:
    if rows is None:
        rows = db.execute("""SELECT conversation_id, user_message_id, question, answer
                             FROM knowledge_sources
                             ORDER BY conversation_id, user_position""").fetchall()
    candidates = []
    for conversation_id, user_message_id, question, answer in rows:
        if len(WORD.findall(question)) > MAX_CARD_WORDS:
            continue
        han_count = len(HAN.findall(question))
        latin_count = len(LATIN.findall(question))
        if not han_count or han_count / (han_count + latin_count) < 0.35:
            continue
        if META_QUESTION.search(question) and not DIRECT_TRANSLATION.search(
            question
        ):
            continue
        english = english_from_answer(answer)
        if english and within_card_limit(question, english):
            cued = bool(
                DIRECT_TRANSLATION.search(question)
                or ANSWER_CUE.search(answer[:180])
            )
            candidates.append(
                (conversation_id, user_message_id, question, english, cued)
            )
    selected = {}
    if candidates:
        if question_vectors is None:
            vectors = embed(
                [candidate[2] for candidate in candidates]
                + [candidate[3] for candidate in candidates]
            )
            question_embeddings = vectors[: len(candidates)]
            english_embeddings = vectors[len(candidates) :]
        else:
            missing = [
                candidate for candidate in candidates
                if (candidate[0], candidate[1]) not in question_vectors
            ]
            vectors = embed(
                [candidate[2] for candidate in missing]
                + [candidate[3] for candidate in candidates]
            )
            missing_vectors = {
                (candidate[0], candidate[1]): vector
                for candidate, vector in zip(missing, vectors[: len(missing)])
            }
            available_vectors = {**missing_vectors, **question_vectors}
            question_embeddings = np.asarray(
                [
                    available_vectors[(candidate[0], candidate[1])]
                    for candidate in candidates
                ],
                dtype=np.float32,
            )
            english_embeddings = vectors[len(missing) :]
        scores = np.sum(question_embeddings * english_embeddings, axis=1)
        for candidate, score in zip(candidates, scores):
            conversation_id, user_message_id, question, english, cued = candidate
            if score >= (MIN_CUED_SIMILARITY if cued else MIN_SIMILARITY):
                selected[(conversation_id, user_message_id)] = (
                    conversation_id,
                    user_message_id,
                    question,
                    english,
                )
    curated = 0
    for question, english in EXPRESSIONS.items():
        source = next(
            (row for row in rows if row[2] == question and english in row[3]),
            None,
        )
        if source and within_card_limit(question, english):
            selected[(source[0], source[1])] = (
                source[0],
                source[1],
                question,
                english,
            )
            curated += 1
    return list(selected.values()), {
        "sources": len(rows),
        "candidates": len(candidates),
        "automatic": len(selected),
        "curated": curated,
    }


def refresh_review_cards(db, *, dry_run: bool = False) -> dict[str, int]:
    cards, counts = prepare_cards(db)
    counts["selected"] = len(cards)
    if dry_run:
        return counts
    with db.cursor() as cursor:
        cursor.execute("SELECT to_regclass('public.review_cards')")
        if cursor.fetchone()[0] is None:
            migration = (MIGRATIONS_DIR / "002_review_cards.sql").read_text(
                encoding="utf-8"
            )
            cursor.execute(migration)
        cursor.execute("""SELECT source_conversation_id, source_user_message_id
                          FROM review_cards""")
        selected_sources = {
            (conversation_id, message_id)
            for conversation_id, message_id, _, _ in cards
        }
        ineligible = [
            (conversation_id, message_id)
            for conversation_id, message_id in cursor.fetchall()
            if (conversation_id, message_id) not in selected_sources
        ]
        cursor.executemany(
            """DELETE FROM review_cards
               WHERE source_conversation_id = %s
                 AND source_user_message_id = %s""",
            ineligible,
        )
        counts["removed_ineligible"] = len(ineligible)
        cursor.executemany(
            """INSERT INTO review_cards
               (source_conversation_id, source_user_message_id, chinese, english)
               VALUES (%s, %s, %s, %s)
               ON CONFLICT (source_conversation_id, source_user_message_id)
               DO UPDATE SET chinese = EXCLUDED.chinese, english = EXCLUDED.english""",
            cards,
        )
    return counts


def refresh_review_cards_incremental(
    db, new_sources: list[dict], question_vectors: dict | None = None
) -> dict[str, int]:
    """Upsert cards from new Q&A sources while retaining existing cards."""
    with db.cursor() as cursor:
        cursor.execute("SELECT to_regclass('public.review_cards')")
        if cursor.fetchone()[0] is None:
            return refresh_review_cards(db)
        if not new_sources:
            cursor.execute("SELECT count(*) FROM review_cards")
            return {
                "sources": 0, "candidates": 0, "automatic": 0,
                "curated": 0, "upserted": 0, "selected": cursor.fetchone()[0],
            }

    rows = [
        (
            source["conversation_id"], source["user_message_id"],
            source["question"], source["answer"],
        )
        for source in new_sources
    ]
    cards, counts = prepare_cards(db, rows=rows, question_vectors=question_vectors)
    with db.cursor() as cursor:
        cursor.executemany(
            """INSERT INTO review_cards
               (source_conversation_id, source_user_message_id, chinese, english)
               VALUES (%s, %s, %s, %s)
               ON CONFLICT (source_conversation_id, source_user_message_id)
               DO UPDATE SET chinese = EXCLUDED.chinese, english = EXCLUDED.english""",
            cards,
        )
        cursor.execute("SELECT count(*) FROM review_cards")
        counts["selected"] = cursor.fetchone()[0]
    counts["upserted"] = len(cards)
    return counts


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Count candidates without writing cards",
    )
    args = parser.parse_args()
    with psycopg.connect(dbname=DB_NAME, **database_connection()) as db:
        counts = refresh_review_cards(db, dry_run=args.dry_run)
    action = "Would seed" if args.dry_run else "Seeded"
    print(
        f"{action} {counts['selected']} source-backed review cards from "
        f"{counts['sources']} Q&A sources ({counts['curated']} curated overrides)"
    )
    if counts.get("removed_ineligible"):
        print(
            f"Removed {counts['removed_ineligible']} cards no longer eligible for review"
        )


if __name__ == "__main__":
    main()
