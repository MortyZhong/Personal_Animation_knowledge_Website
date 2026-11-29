#!/usr/bin/env python3
"""Build a small, locally hosted Chinese font subset for the review page."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path
import sys
from urllib.request import Request, urlopen

import psycopg
from fontTools.subset import Subsetter
from fontTools.ttLib import TTFont

ENGLISH_RAG_DIR = Path(__file__).resolve().parent.parent
if str(ENGLISH_RAG_DIR) not in sys.path:
    sys.path.insert(0, str(ENGLISH_RAG_DIR))

from app.config import DB_NAME, database_connection
from app.rag.review_cards import EXPRESSIONS


ROOT = ENGLISH_RAG_DIR.parent
FONT_DIR = ROOT / "src" / "assets" / "fonts"
FONT_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf"
USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
)


def read_url(url: str) -> bytes:
    request = Request(url, headers={"User-Agent": USER_AGENT})
    with urlopen(request, timeout=30) as response:
        return response.read()


def main() -> None:
    sources = list(EXPRESSIONS) + list(EXPRESSIONS.values())
    with psycopg.connect(dbname=DB_NAME, **database_connection()) as db:
        for chinese, english in db.execute(
            "SELECT chinese, english FROM review_cards"
        ):
            sources.extend((chinese, english))
    sources.extend(
        (ROOT / path).read_text(encoding="utf-8")
        for path in (
            "src/app/App.tsx",
            "src/features/english-review/EnglishReview.tsx",
        )
    )
    characters = "".join(
        sorted(
            {
                char
                for source in sources
                for char in source
                if " " <= char <= "~"
                or "\u2000" <= char <= "\u206f"
                or "\u4e00" <= char <= "\u9fff"
                or "\u3000" <= char <= "\u303f"
                or "\uff00" <= char <= "\uffef"
                or char == "…"
            }
        )
    )
    font = TTFont(BytesIO(read_url(FONT_URL)))
    subsetter = Subsetter()
    subsetter.populate(text=characters)
    subsetter.subset(font)
    font.flavor = "woff2"
    license_text = read_url(
        "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/OFL.txt"
    )
    if b"SIL OPEN FONT LICENSE" not in license_text:
        raise RuntimeError("Downloaded font license was not recognized")
    FONT_DIR.mkdir(parents=True, exist_ok=True)
    font_path = FONT_DIR / "review-noto-sc-600.woff2"
    font.save(font_path)
    (FONT_DIR / "OFL.txt").write_bytes(license_text)
    print(
        f"Wrote {font_path.stat().st_size} font bytes for {len(characters)} review characters"
    )


if __name__ == "__main__":
    main()
