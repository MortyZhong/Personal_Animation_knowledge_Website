---
name: english-review-bot-maintenance
description: Maintain the website chat assistant's MCP database tools, model tool-calling loop, and source-backed replies. Use when changing or troubleshooting the English review bot; use english-rag-share-sync for share imports instead.
---

# Maintain the review bot

Work from the project root and follow `AGENTS.md`. The React page calls `POST /api/chat` on the separate `english-rag/app/api.py` service. The database MCP server is `english-rag/app/mcp_server.py`; it uses stdio, so the API launches a local subprocess (`python -m app.mcp_server`). The browser does not connect to MCP or PostgreSQL.

## Trace the actual tool path

- Inspect the MCP tools and their input schemas, the API's MCP client, and the Responses API request. Distinguish an API-selected MCP call from a model-selected tool call. Do not claim that the model sees tools unless their definitions are present in its request and tool results are relayed back to it.
- Keep database credentials on the backend. The stdio subprocess needs the database host, port, and password-file path; it does not need the OpenAI API key. Check tool names, argument validation, timeouts, and result parsing when changing the client or server.
- Keep the assistant general purpose. It should answer the user's actual question and use database tools when relevant, without treating every message as a translation request. A selected review card is context for that turn, not a standing instruction.

## Verify behavior

- After a backend change, rebuild the `review-api` Compose service and check `/api/health`. Test the MCP tool path through a real chat request about saved learning history, including source attribution. Test a general question that should be answered without a database call. Check how the bot behaves if MCP is unavailable.
- If the page changes, run `npm run build` and check that the chat labels and selected-card behavior still match the backend. Keep explanatory documentation in English. Do not commit credentials, temporary artifacts, or generated caches, and do not push to `master` without authorization.
