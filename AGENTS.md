# Agent Guide

Write every README and other explanatory documentation file entirely in English, including headings, examples, and notes. Translate existing Chinese documentation when editing it. This rule does not apply to application UI text or stored learning data.

## 1. Project overview

This repository is a personal learning map built with React, TypeScript, and Vite. It is a static website deployed to GitHub Pages. Keep learning content clear, concise, and useful to a reader exploring connections between topics.

## 2. Where things live

- `src/app/` contains the application shell (`App.tsx`, `Sidebar.tsx`, `Topbar.tsx`, `Hero.tsx`, `Footer.tsx`) handling navigation, top search, and page layout. `src/hooks/useLearningProgress.ts` manages browser-stored learning progress.
- `src/data/domains/` defines each knowledge domain, its nodes, and question content. `src/data/index.ts` assembles the exported knowledge tree and lookup maps.
- `src/features/` organizes domain UIs: `knowledge-map/`, `behavior/`, `ai-agents/` (`AgentGraph.tsx` embeds the graph and connects chapter buttons to it), and `english-review/`. `src/components/Icon.tsx` holds shared icon mapping.
- `src/config/` contains themes and other presentation settings; `src/styles/` contains modular layout, theme, feature, and responsive styles imported via `src/styles/index.css`.
- `public/` contains static files copied into the production build. The AI Agents graph is `public/ai-agents/graph.html`.
- `english-rag/` contains the separate backend package (`app/`, `data/`, `migrations/`, `scripts/`).

## 3. AI Agents knowledge graph

- AI Agents is a separate learning domain in `src/data/domains/agents.ts`, with six chapters. Its interactive graph is a generated static HTML file embedded through an iframe. GitHub Pages serves that file; Graphify does not run on the deployed website.
- The local review document, graph generator, and Graphify output under `knowledge/` are ignored by Git. They may be absent from a fresh clone. Do not commit them or assume they are part of the deployed site. Commit the generated HTML when an approved graph change needs to be published.
- Preserve the learner's original questions in the graph details, while keeping node labels and explanations short. Split crowded ideas into meaningful linked concepts. Keep cross-chapter relationships navigable and preserve the graph's Back and Forward history.
- Do not display conversation round numbers as graph labels. The direct API versus MCP comparison should explain saved integration work and how a focused tool interface can help a model with limited context.

## 4. English learning services

- Daily English Review is part of the static site, but its cards, share imports, and chat are served by the separate `english-rag/` API and PostgreSQL database. The browser never stores the expression pool or database credentials. GitHub Pages alone cannot serve the local API.
- The MCP database server uses stdio. A client launches it and exchanges messages over the process's standard input and output; it does not listen on a port. Check the API's actual model request before claiming that the model can discover or choose MCP tools. Backend calls to MCP and model-selected tool calls are different behaviors.
- Imports identify previously stored messages by message UUID. Preserve the Docker database volume. Run `migrations/001_initial_schema.sql` only when required objects are absent, and use explicit migrations for later schema changes. Do not write a fixed message or card count into instructions.
- Review cards must be backed by stored translation Q&A, remain in PostgreSQL, and have no more than 100 counted words on either displayed side. Count each Han character individually. Keep passwords, API keys, conversation exports, and model caches out of Git and command output.

## 5. Interaction conventions

- The top search in `src/app/App.tsx` and `src/app/Topbar.tsx` performs a case-insensitive substring match against knowledge-node titles and descriptions. It is separate from the graph's own node search and does not search every question inside the graph.
- The graph supports overview, chapter, and question views. Chapter buttons communicate with the iframe through same-origin `postMessage`; keep that navigation and its history working when changing the graph.
- Keep search suggestions above the homepage video and check responsive layouts when changing stacking or positioning. Learning progress is stored in the visitor's browser.

## 6. Development and change workflow

- Use `npm ci` to install dependencies, `npm run dev` for local development, and `npm run build` to verify a production build. The GitHub Pages workflow uses Node.js 22, builds on pushes to `master`, and deploys `dist/`.
- Keep the Vite `base` set to `"/"` in `vite.config.ts` so assets work at the custom GitHub Pages domain `https://learn.morty.win/`.
- Follow the user's current authorization before changing the website. Ask first when a proposed website change has not already been approved. Explain material content or interaction changes before making them.
- Never stage or commit temporary artifacts, including local review notes, scratch files, logs, screenshots, caches, test reports, and build output. Check the staged files before every commit and keep temporary work ignored or outside the repository. The published `public/ai-agents/graph.html` is a website asset, not a temporary artifact.
- Keep existing test files read-only. Make focused changes, check the relevant behavior, and do not push to `master` without authorization because a push triggers deployment.

## 7. Local agent team wakeup

- When the user asks to wake up the project's agent team, first verify that this session is running inside Herdr (`HERDR_ENV=1`) and that the Herdr server is running (`herdr status`).
- If the Herdr server is running and the local gitignored `agent-team/AGENTS.md` exists, read `agent-team/AGENTS.md` and follow its wakeup playbook to start all offline project employees in the `Personal_Animation_knowledge_Website` Herdr workspace without disturbing other workspaces, then report their live status.
- If the Herdr server is not running, the session is outside Herdr, or `agent-team/AGENTS.md` is absent (for example, in a fresh clone), report the missing prerequisite to the user and stop.
