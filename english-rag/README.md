# English Learning Database

This directory contains the Docker Compose configuration, public share importer, knowledge deduplication package, PostgreSQL schema migrations, HTTP review API, and stdio MCP server. Database data lives in the Docker named volume `english-rag_english_rag_pgdata`, outside Git. The `messages` table stores imported messages, while the `rag_documents` view exposes searchable, merged question-and-answer entries.

## Directory layout

```text
english-rag/
  app/
    config.py                  # Shared paths, env settings, and DB connection parameters
    db.py                      # PostgreSQL connection and schema initialization helpers
    api.py                     # HTTP API for review cards, share imports, and AI chat
    mcp_server.py              # Read-only stdio MCP server exposing database tools
    rag/
      ingest.py                # Playwright share fetcher and incremental importer
      knowledge.py             # Multilingual embeddings and Q&A deduplication
      search.py                # Vector retrieval and source lookup
      review_cards.py          # Source-backed review card selection and refresh
  data/
    curated_expressions.json   # Manually verified review-card overrides
  migrations/
    001_initial_schema.sql     # Core conversations, messages, and knowledge tables/views
    002_review_cards.sql       # Review cards table definition
  scripts/
    build_review_font.py       # Subsets Noto Sans SC for current review cards
    start_tunnel.py            # Starts a named or quick Cloudflare Tunnel and updates root .env.local
  .env.example                 # Environment variable template
  compose.yaml                 # PostgreSQL, review API, and tunnel Docker Compose services
  Dockerfile.review-api        # Container image for the review API and MCP server
  requirements.txt             # Runtime Python dependencies
  requirements-font.txt        # Optional font subsetting dependencies
```

## Run the database

Start Docker Desktop on Windows and enable WSL integration for this distribution. Copy `.env.example` to `.env` if setting up a new machine, create `db_password.txt`, then run these commands from the project root:

```bash
docker compose -f english-rag/compose.yaml up -d
docker compose -f english-rag/compose.yaml ps
```

PostgreSQL is available at `127.0.0.1:55432`. To stop or restart the container:

```bash
docker compose -f english-rag/compose.yaml stop
docker compose -f english-rag/compose.yaml start
```

## Import and search

The Git-ignored `.env` stores the default share URL and database host. `db_password.txt` stores the database password. The importer reads a public share in `linear_conversation` order and uses each message UUID to identify records already present anywhere in the database. It must read the full share to find the difference, but inserts only unseen messages. Existing messages retain the content and share URL from their first import. The database itself tracks progress, so no message count needs to be maintained in this file or the skill. The importer runs `migrations/001_initial_schema.sql` only when a required table or view is missing. Restarting Docker does not require schema initialization because the named volume retains the database. Apply future structural schema changes through an explicit migration. New messages update knowledge sources and review cards incrementally. An empty knowledge layer, an embedding-model change, changed source pairing, or legacy duplicate cleanup triggers a safe full rebuild. Repeating a share import should report zero newly imported messages.

```bash
PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.ingest
PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.ingest https://chatgpt.com/share/SHARE_ID
docker compose -f english-rag/compose.yaml exec postgres psql -U english_rag -d english_rag
```

In `psql`, `SELECT count(*) FROM messages;` shows the number of distinct imported messages. `SELECT question, source_count FROM rag_documents ORDER BY source_count DESC LIMIT 10;` shows merged entries. On the first run of the updated importer, it keeps the earliest imported copy of each message, removes overlapping copies created by the old importer, and creates a database-wide unique index on message ID. The output distinguishes the number of messages in the share from the number newly imported.

`knowledge_sources` retains each imported question, answer, source conversation, and message position. Its `match_kind` records whether the question is canonical, an exact duplicate, or a semantic duplicate. Semantic matching uses a local multilingual embedding model and checks text overlap, negation, numbers, and English terms. Its strict threshold can still miss or incorrectly merge some questions. Knowledge merging does not remove the first imported copy of an original question or answer.

To rebuild the knowledge layer or search locally without saving output files:

```bash
PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.knowledge
PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.search 'badminton racket stringing' --limit 3
```

The review API warms the embedding model in a background thread at startup, so API startup does not wait for model loading. A manual full rebuild runs `PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.knowledge` followed by `PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.review_cards` from the project root.

The vectors and question-and-answer entries in `rag_documents` support both the MCP server and the website assistant. GitHub Pages cannot connect directly to a local Docker container; the browser calls the separate learning API.

## MCP database tools

Start the review API container with the command below, then configure a trusted local MCP client to launch the stdio server through Docker. Use the absolute path to this repository's `compose.yaml` in the client's command arguments.

```bash
docker compose -f english-rag/compose.yaml --profile review up -d --build review-api
docker compose -f /absolute/path/to/english-rag/compose.yaml --profile review exec -T review-api python -m app.mcp_server
```

The second command waits for an MCP client to communicate over standard input and output; running it alone in a terminal does not display a web page. In an MCP client, set the executable to `docker` and pass the remaining words as separate arguments. The client must be able to run Docker locally. The server exposes four read-only tools: `search_learning_history`, `get_learning_item`, `random_review_cards`, and `learning_database_stats`. Search results include similarity scores and source share links; the item tool returns the original source questions and answers. The MCP server opens no network port and does not require the OpenAI API key. Connect it only to clients you trust with your saved learning history.

## Daily English review API

The review page uses a separate `review_cards` table containing Chinese source questions and English expressions extracted from source-backed translation Q&A. Each displayed side is limited to 100 counted words; Han characters count individually because Chinese text has no spaces. Longer questions or extracted English expressions are skipped, and previously stored cards that no longer qualify are removed when the seed script runs. The API does not return raw conversation JSON or the full explanatory answer. `app.rag.review_cards` selects translation candidates with source-text checks and multilingual similarity, then applies curated overrides from `data/curated_expressions.json`. It applies `migrations/002_review_cards.sql` only if the table is missing. Use `--dry-run` to preview the count without writing. Review the resulting pool before exposing the API publicly because source questions may contain personal details.

```bash
PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.review_cards --dry-run
PYTHONPATH=english-rag english-rag/.venv/bin/python -m app.rag.review_cards
docker compose -f english-rag/compose.yaml --profile review up -d --build review-api
curl http://127.0.0.1:8000/api/health
```

The API queries PostgreSQL with `ORDER BY random() LIMIT 10` on each refresh. It sends only ten card IDs and their Chinese and English text, with `Cache-Control: no-store`. The static website contains no expression data or database credentials. For local website development, Vite proxies `/api` to `127.0.0.1:8000`.

The share-link form beside the review heading calls `POST /api/import-share`. The API validates a public ChatGPT share URL, starts the existing Playwright importer in the background, and exposes progress through `GET /api/import-share/<job_id>`. Existing message UUIDs are skipped. New messages refresh both the merged knowledge records and the source-backed review-card pool. The form reports the share's total message count, the number newly imported, and the current review-card count.

The assistant below the cards calls `POST /api/chat`. For each chat request, the API launches the local stdio MCP server (`python -m app.mcp_server`), discovers its four read-only database tools, and passes their names, descriptions, and input schemas to the OpenAI Responses API as function tools. The model decides whether to call a tool based on the user's question. The API executes requested calls through MCP, returns their results to the model, and includes only cited source links in the chat response. A selected review card is optional context, not a translation instruction. The assistant answers general questions directly; it does not query the database on every turn. If MCP is unavailable, chat can still answer without database tools. The browser connects only to the API; it does not run an MCP client. Chat turns remain in the page's memory and are not saved in the static site or database. Until `OPENAI_API_KEY` is set on the backend, the chat composer explains that the model key is pending. The default model is `gpt-6-luna`; set `OPENAI_MODEL` to choose another supported model. Set the key in the server's environment or a Compose environment file, then restart the API container. Never put it in a Vite variable or commit it.

The API container uses `8.8.8.8` and `1.1.1.1` as external DNS upstreams, avoiding the default Docker Desktop upstream path that intermittently failed on this machine. Docker's internal resolver still handles the `postgres` service name. If a network blocks either public resolver, set `REVIEW_DNS_PRIMARY` and `REVIEW_DNS_SECONDARY` to reachable DNS servers before starting Compose. The chat request also retries temporary DNS lookup failures.

Share imports and chat require owner access. On the local Vite origin, the localhost-only API accepts them without a separate code. On a public API host, set a strong `REVIEW_ACCESS_TOKEN` on the backend. The separate Owner Access card verifies that code through `POST /api/auth/login`, then the API sets a signed `HttpOnly` session cookie for Share Import and AI Assistant requests. The cookie lasts two hours by default; set `REVIEW_SESSION_TTL_SECONDS` to change its lifetime. A page refresh restores access through `GET /api/capabilities`, and the card's Lock button calls `POST /api/auth/logout` to revoke the session. The code is not stored in the browser, and existing Bearer-token clients continue to work. Without a backend token, public imports and chat remain unavailable. The container includes Chromium and the local embedding model dependencies, and caches model files under the ignored `.runtime/` directory.

The Compose service binds the API to localhost. Before exposing it through either tunnel, set a strong `REVIEW_ACCESS_TOKEN` in `english-rag/.env` and rebuild or restart `review-api` if that setting changed. The Cloudflare hostname must route to `http://review-api:8000` on the Docker Compose network. A tunnel only forwards requests while the local host and its containers are running.

### Named Tunnel for GitHub Pages

Create a Cloudflare Named Tunnel and configure its public hostname in Cloudflare. Put its connector token in `CLOUDFLARE_TUNNEL_TOKEN` in the Git-ignored `english-rag/.env`; keep the token out of command arguments and Git. Set `CLOUDFLARE_TUNNEL_URL` to that hostname, such as `https://api.example.com`, replacing the example value with the real hostname. The URL can also end in `/api`; the helper normalizes it to the public base URL. If you do not yet have a hostname, leave `CLOUDFLARE_TUNNEL_URL` empty and the helper will start the tunnel without changing `.env.local` or checking public health. You can provide the hostname later with `--public-url`.

From the repository root, start the named tunnel with:

```bash
python3 english-rag/scripts/start_tunnel.py --mode named
python3 english-rag/scripts/start_tunnel.py --mode named --skip-up --public-url https://api.example.com
```

The first command starts PostgreSQL, `review-api`, and `cloudflared` with the `review` and `tunnel` profiles. The second command is an example of configuring an already-running tunnel with an explicit public URL; use your own hostname. When a public URL is available, the helper writes `VITE_REVIEW_API_URL=https://api.example.com/api` to the Git-ignored root `.env.local` and checks `/api/health` through the tunnel. Restart `npm run dev` after `.env.local` changes. With `VITE_REVIEW_API_URL` set, Vite sends browser requests through the public HTTPS API instead of its local `/api` proxy.

For the deployed GitHub Pages site, also set the GitHub repository variable `REVIEW_API_BASE_URL` to the public API URL ending in `/api`, such as `https://api.example.com/api`, and rebuild the site through its normal deployment workflow. The Pages workflow passes this value to Vite at build time. Set `REVIEW_ALLOWED_ORIGINS` on the API host if the website origin differs from the default GitHub Pages origin. Stop only the named connector with:

```bash
docker compose -f english-rag/compose.yaml --profile review --profile tunnel stop cloudflared
```

### Quick Tunnel for temporary testing

Quick Tunnel creates a temporary `https://*.trycloudflare.com` hostname and needs no real Cloudflare token. Run `python3 english-rag/scripts/start_tunnel.py --mode quick` to start PostgreSQL, `review-api`, and `cloudflared-quick` with the `review` and `quick-tunnel` profiles. The helper reads the URL from `cloudflared-quick` logs, writes its `/api` URL to `.env.local`, and checks `/api/health`. The default `--mode auto` chooses Named Tunnel when a token is set in `english-rag/.env` or the process environment, otherwise Quick Tunnel. Use `--skip-up` to reuse an already-running connector.

To stop only the Quick Tunnel connector:

```bash
docker compose -f english-rag/compose.yaml --profile review --profile quick-tunnel stop cloudflared-quick
```

A local Docker database cannot serve the public page while the host is offline.

When a new import adds card text with characters absent from the bundled font, regenerate the font before the next website build. Install the separate font tooling with `english-rag/.venv/bin/pip install -r english-rag/requirements-font.txt`, then run `english-rag/.venv/bin/python english-rag/scripts/build_review_font.py`. The generator reads all current cards and subsets Noto Sans SC into `src/assets/fonts/review-noto-sc-600.woff2` alongside its `OFL.txt` license. The PostgreSQL expressions remain on the backend. Add an entry to `data/curated_expressions.json` only when an automatic extraction needs a verified manual correction.

On a new machine, create the environment with `python3 -m venv english-rag/.venv`, install packages with `english-rag/.venv/bin/pip install -r english-rag/requirements.txt`, and install Chromium with `english-rag/.venv/bin/python -m playwright install chromium`. The first knowledge build downloads an approximately 220 MB embedding model into the Git-ignored `.runtime/` directory. The local `.runtime/browser-libs/` directory contains shared libraries needed by Chromium and is also Git-ignored.
