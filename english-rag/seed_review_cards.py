#!/usr/bin/env python3
"""Build source-backed review cards from translation Q&A in PostgreSQL."""

from __future__ import annotations

import argparse
import re
from pathlib import Path

import numpy as np
import psycopg

from ingest_share import DB_NAME, database_connection
from knowledge import embed


# These are source question / answer excerpts selected for direct expression review.
# The script refuses to seed a card unless both texts still exist in the database.
EXPRESSIONS = {
    "我还以为你很忙呢": "I thought you were really busy.",
    "我会出席这个活动": "I will attend this event.",
    "他出席了这次活动": "He attended the event.",
    "配送员": "delivery driver",
    "线下课": "in-person class",
    "我会保留我的国籍": "I will retain my nationality.",
    "我修改后的版本已经上传至云端": "I’ve uploaded the updated version to the cloud.",
    "他让我们放假": "He gave us the day off.",
    "盒子和棍子一样长，可能更长一点": "The box is as long as the stick, maybe a little longer.",
    "我留着肚子吃自助呢": "I’m saving my appetite for the buffet.",
    "履行责任": "fulfil / fulfill one’s responsibilities",
    "我花了一百块买它，而现在它的价格已经涨到500了": "I bought it for 100, and now the price has gone up to 500.",
    "没人比我更懂他": "No one knows him better than I do.",
    "我需要三十分钟给手机充满电": "I need 30 minutes to fully charge my phone.",
    "你是想问这个还是那个": "Are you asking about this or that?",
    "可能我的手势让你误会了": "Maybe my gesture gave you the wrong impression.",
    "这件事让我感到很无力": "This makes me feel helpless.",
    "还发生过一些事情": "Some other things happened as well.",
    "这波我站他": "I'm on his side this time.",
    "前期，中期，后期": "early stage, middle stage, late stage",
    "你需要这张还没用过的纸吗": "Do you need this unused piece of paper?",
    "我想等它出完再看": "I want to wait until it’s finished before watching it.",
    "做个身体检查": "get a check-up",
    "好的文化需要传承发扬": "Good cultural traditions should be preserved and passed on.",
    "跟那节课在同一天晚些时间": "Later the same day as that class.",
    "我有没有挡到你的视线": "Am I blocking your view?",
    "整理一下文件": "Organize the files.",
    "反派": "villain",
    "你是他的高中同学对吧": "You’re his high school classmate, right?",
    "健身": "work out",
    "那不是正好": "Isn’t that perfect then?",
    "平台会推送一些内容": "The platform recommends some content to you.",
    "我要去找别人": "I’m going to find someone else.",
    "在下午的时候尤为明显": "It’s especially noticeable in the afternoon.",
    "终究还是到来了": "It finally happened.",
    "前台": "front desk",
    "代驾": "designated driver",
    "误触": "accidental touch",
    "我想交卷": "I’d like to hand in my paper.",
    "他通知我说我不用来了": "He told me I didn’t need to come in anymore.",
    "厚度": "thickness",
    "接受了他的采访": "I agreed to be interviewed by him.",
    "他要退役了": "He’s going to retire.",
    "我能借用一下你的厕所吗": "Could I use your toilet for a moment?",
    "这个公司成立多久了": "How long has this company been around?",
    "网吧": "Internet café",
    "给予他一个职位": "offer him a position",
    "它消耗了我太多精力": "It took too much of my energy.",
    "我搞错积分卡了": "I used the wrong loyalty card.",
    "这和预期的时间一致": "This matches the expected timing.",
    "带我去": "Take me there.",
    "我还没决定": "I haven't decided yet.",
    "我只有明天晚上和周末有空": "I’m only available tomorrow evening and on the weekend.",
    "我不想再拖下去了": "I don’t want to drag this out anymore.",
    "如果事情按预期发展": "If things go as expected, ...",
    "我偶然发现": "I happened to find...",
    "省下餐钱": "save money on meals",
    "这是个小储藏室": "It’s a small storage room.",
    "我早就料到这一点": "I saw this coming.",
    "你要逐渐习惯": "You'll get used to it.",
    "某种程度上这只是在逃避责任": "To some extent, this is just a way of avoiding responsibility.",
    "有些错误，无法挽回": "Some mistakes can't be undone.",
    "快速瞄一眼": "take a quick look",
    "我点错了": "I clicked the wrong thing.",
    "我持有不同意见": "I have a different opinion.",
    "性价比": "value for money",
    "省流": "TL;DR",
    "你和他关系真好": "You two are really close.",
    "我能拿一张传单吗": "Could I have a brochure, please?",
    "连续七年第一": "No. 1 for seven consecutive years",
    "给大家普及一下工作强度": "Just giving everyone an idea of what the workload is like.",
    "逝世": "pass away",
    "我时而理性时而感性": "Sometimes I'm rational, and sometimes I'm emotional.",
}


HAN = re.compile(r"[\u4e00-\u9fff]")
LATIN = re.compile(r"[A-Za-z]")
BOLD = re.compile(r"\*\*(.+?)\*\*", re.S)
WRITING = re.compile(r":::writing\{[^\n]*\}\s*(.*?)\s*:::", re.S)
QUOTED = re.compile(r'[“\"]([^“”\"]{2,})[”\"]')
META_QUESTION = re.compile(
    r"为什么|什么是|什么意思|词根|发音|怎么读|区别|差别|语法|用法|怎么用|如何使用|解释一下|对吗|正确吗|可以吗"
)
DIRECT_TRANSLATION = re.compile(r"怎么说|怎么表达|翻译|英文|英语怎么|帮我优化|润色|改写")
ANSWER_CUE = re.compile(r"英语|英文|翻译|可以这样说|可以这样表达|自然表达|最自然|推荐|可以说")
BAD_CUE = re.compile(r"(?:❌|错误|不自然|不要|别说|不推荐|直译).{0,35}$", re.S)
WORD = re.compile(r"[A-Za-z]+(?:['’][A-Za-z]+)*|\d+(?:[.,]\d+)*|[\u4e00-\u9fff]")
MAX_CARD_WORDS = 100
MIN_SIMILARITY = 0.44
MIN_CUED_SIMILARITY = 0.36


def within_card_limit(chinese: str, english: str) -> bool:
    return (len(WORD.findall(chinese)) <= MAX_CARD_WORDS
            and len(WORD.findall(english)) <= MAX_CARD_WORDS)


def clean_english(value: str) -> str | None:
    text = re.sub(r"\s+", " ", value.strip().strip("\"'“”‘’` "))
    text = text.removeprefix("> ").strip()
    if (not text or not LATIN.search(text) or HAN.search(text)
            or re.search(r"[\ue000-\uf8ff]", text) or ":::" in text):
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
        if BAD_CUE.search(answer[max(0, match.start() - 45):match.start()]):
            continue
        candidate = clean_english(match.group(1))
        if candidate:
            return candidate
    for line in answer.splitlines():
        if line.lstrip().startswith(">"):
            candidate = clean_english(line.lstrip().lstrip("> ").replace("**", ""))
            if candidate:
                return candidate
    for match in QUOTED.finditer(answer[:1000]):
        candidate = clean_english(match.group(1))
        if candidate:
            return candidate
    return None


def prepare_cards(db) -> tuple[list[tuple], dict[str, int]]:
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
        if META_QUESTION.search(question) and not DIRECT_TRANSLATION.search(question):
            continue
        english = english_from_answer(answer)
        if english and within_card_limit(question, english):
            cued = bool(DIRECT_TRANSLATION.search(question)
                         or ANSWER_CUE.search(answer[:180]))
            candidates.append((conversation_id, user_message_id, question, english, cued))
    selected = {}
    if candidates:
        vectors = embed([candidate[2] for candidate in candidates]
                        + [candidate[3] for candidate in candidates])
        scores = np.sum(vectors[:len(candidates)] * vectors[len(candidates):], axis=1)
        for candidate, score in zip(candidates, scores):
            conversation_id, user_message_id, question, english, cued = candidate
            if score >= (MIN_CUED_SIMILARITY if cued else MIN_SIMILARITY):
                selected[(conversation_id, user_message_id)] = (
                    conversation_id, user_message_id, question, english,
                )
    curated = 0
    for question, english in EXPRESSIONS.items():
        source = next((row for row in rows if row[2] == question and english in row[3]), None)
        if source and within_card_limit(question, english):
            selected[(source[0], source[1])] = (source[0], source[1], question, english)
            curated += 1
    return list(selected.values()), {
        "sources": len(rows), "candidates": len(candidates),
        "automatic": len(selected), "curated": curated,
    }


def refresh_review_cards(db, *, dry_run: bool = False) -> dict[str, int]:
    cards, counts = prepare_cards(db)
    counts["selected"] = len(cards)
    if dry_run:
        return counts
    with db.cursor() as cursor:
        cursor.execute("SELECT to_regclass('public.review_cards')")
        if cursor.fetchone()[0] is None:
            migration = (Path(__file__).resolve().parent / "review_cards.sql").read_text(encoding="utf-8")
            cursor.execute(migration)
        cursor.execute("""SELECT source_conversation_id, source_user_message_id
                          FROM review_cards""")
        selected_sources = {(conversation_id, message_id)
                            for conversation_id, message_id, _, _ in cards}
        ineligible = [(conversation_id, message_id)
                      for conversation_id, message_id in cursor.fetchall()
                      if (conversation_id, message_id) not in selected_sources]
        cursor.executemany("""DELETE FROM review_cards
                              WHERE source_conversation_id = %s
                                AND source_user_message_id = %s""", ineligible)
        counts["removed_ineligible"] = len(ineligible)
        cursor.executemany("""INSERT INTO review_cards
            (source_conversation_id, source_user_message_id, chinese, english)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (source_conversation_id, source_user_message_id)
            DO UPDATE SET chinese = EXCLUDED.chinese, english = EXCLUDED.english""", cards)
    return counts


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="Count candidates without writing cards")
    args = parser.parse_args()
    with psycopg.connect(dbname=DB_NAME, **database_connection()) as db:
        counts = refresh_review_cards(db, dry_run=args.dry_run)
    action = "Would seed" if args.dry_run else "Seeded"
    print(f"{action} {counts['selected']} source-backed review cards from "
          f"{counts['sources']} Q&A sources ({counts['curated']} curated overrides)")
    if counts.get("removed_ineligible"):
        print(f"Removed {counts['removed_ineligible']} cards no longer eligible for review")


if __name__ == "__main__":
    main()
