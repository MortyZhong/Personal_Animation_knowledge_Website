---
name: english-rag-share-sync
description: Import a newly provided public ChatGPT share into this project's English-learning PostgreSQL database, merge duplicate and semantically similar questions, and verify RAG records and sources. Use only when the user asks to update this database.
---

# Update the English learning database

Run from the project root containing `english-rag/app/rag/ingest.py`. Follow the project's `AGENTS.md` first. This skill updates the local database only; it does not change the website or deployed assets.

## When a new share URL arrives

1. Confirm the URL has the form `https://chatgpt.com/share/<id>`. A private `/c/` conversation cannot be read by this workflow; ask for a public share URL. Use the URL supplied by the user. Do not overwrite the default URL in `.env` or write conversation HTML, JSON, passwords, or model caches into Git.
2. Run `docker compose -f english-rag/compose.yaml ps`. If Docker Engine is running but the container is stopped, run `docker compose -f english-rag/compose.yaml up -d` and confirm it is healthy. If Docker Desktop is not running, ask the user to start it and then continue. Do not create a replacement database or delete the named volume.
3. Confirm that `english-rag/.venv/bin/python` and the existing local `english-rag/db_password.txt` are available. If the Python environment is missing, follow `english-rag/README.md` to install dependencies and Chromium. If the database password file is missing, stop and explain the issue; do not guess, print, or reset the password.
4. Run `PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.ingest '<user-provided-share-URL>'`. The importer reads the complete share in source order but uses message UUIDs already stored in PostgreSQL as its progress record. It inserts only unseen messages; do not hard-code the previous message count in a file. It executes `migrations/001_initial_schema.sql` only if a required table or view is missing. It also removes legacy cross-link duplicate copies and creates a global unique message-ID index when needed. When new messages are inserted or legacy copies removed, it rebuilds `knowledge_items`, `knowledge_sources`, and `rag_documents`, then refreshes source-backed translation cards. Previously stored messages retain the source of their first import. Do not manually delete messages by text.

## Verify and report

- Read the importer's share message count, already-stored count, newly imported count, legacy copies removed, question-and-answer count, knowledge item count, exact merge count, and semantic merge count. Clearly distinguish messages present in the share from messages newly imported. Never report success after a failed import.
- Use `psql` to confirm that `messages.message_id` values are unique and that the `knowledge_sources` row count equals the sum of `knowledge_items.source_count`. Check source rows for the new share; they should correspond only to newly imported questions. Inspect semantic matches by joining `knowledge_sources` where `match_kind = 'semantic'` to `knowledge_items`. Pay particular attention to short words, negation, numbers, and different English terms. If a clearly incorrect merge appears, fix `english-rag/app/rag/knowledge.py`, run `PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.knowledge`, and verify again.
- If useful, run `PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.search '<query>' --limit 3` to verify retrieval and provenance. Report actual import and merge results and any unresolved issue. Do not expose the password or an entire private conversation.
- Confirm the review-card count after an import with `SELECT count(*) FROM review_cards;` and compare it with `PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.review_cards --dry-run`. New translation Q&A is selected automatically from source-backed text when both displayed card sides contain at most 100 counted words; Han characters count individually. Confirm that stored cards still have source messages and spot-check new or questionable cards against their source. `english-rag/data/curated_expressions.json` supplies verified corrections. The static font asset is updated separately for website releases, not during a database-only import.

Reimporting the same share should report zero newly imported messages because existing message IDs are skipped. Do not commit, push, or change the GitHub Pages website for this workflow unless the user asks for that separately.
