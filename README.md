😋You found my website at a very AI time🕰️ in your life🔥🔥 

Animation is so good💯❗❗

even a devil may cry👿😭💥



## 🌐 Live Website

[Explore My Learning Map](https://MortyZhong.github.io/Personal_Animation_knowledge_Website/)

## 📁 Project Structure

```text
.github/workflows/deploy.yml   # GitHub Pages CI/CD
public/
  ai-agents/graph.html         # Generated interactive AI Agents knowledge graph
  assets/                      # Images and background video
src/
  app/                         # App shell: App, Sidebar, Topbar, Hero, Footer
  assets/fonts/                # Locally hosted Noto Sans SC subset and OFL license
  components/
    Icon.tsx                   # Shared icon names mapped to Lucide icons
  config/                      # Themes and scene backgrounds
  data/
    index.ts                   # Assembled knowledge tree and precomputed lookup maps
    domains/                   # Per-domain knowledge modules (AWS, HPC, ML, etc.)
  features/
    knowledge-map/             # TopicCard, KnowledgeNode, DetailPanel, JourneyPanel, ProgressView
    behavior/                  # BehaviorBoard horizontal question wall
    ai-agents/                 # AgentGraph iframe host and chapter controls
    english-review/            # EnglishReview cards, share import, AI assistant, and API helpers
  hooks/                       # Shared React hooks (learning progress persistence)
  styles/                      # Modular stylesheets imported in cascade order via index.css
  types/                       # TypeScript types
  utils/                       # Tree helper functions
english-rag/                   # Separate PostgreSQL RAG, review API, and MCP backend
  app/                         # Python package: config, db, api, mcp_server, and rag/*
  data/                        # Curated review expression overrides
  migrations/                  # PostgreSQL schema and review-card SQL files
  scripts/                     # Maintenance scripts (font subset builder)
index.html                     # HTML entry point
vite.config.ts                 # Vite configuration and local /api proxy
package.json                   # Dependencies and scripts
```

`src/app/App.tsx` coordinates navigation, search, and layout while delegating domain views to `src/features/`. The files in `src/data/domains/` provide the knowledge content, and `src/styles/` organizes styling across screen sizes.

Heavy domain views with exclusive dependencies are code-split with `React.lazy` and warmed on hover or focus through `domainPreloaders` in `src/app/App.tsx` (wired to the sidebar, overview cards, and top search results). Currently `EnglishReview` (which bundles `react-markdown` and `remark-gfm`) uses this lazy-loading and preloading path so the initial bundle stays smaller without adding a noticeable wait when opening the review page. Future heavy domains can opt in by adding a lazy import and preloader entry in `src/app/App.tsx`.

Daily English Review appears in Learning Domains. Its interface is in English, and its cards start with a Chinese expression and flip to the English translation. The page loads ten random, source-backed translation cards from a separate PostgreSQL-backed API only when its refresh button is clicked. Beside its heading, the owner can paste a public ChatGPT share link to update the searchable learning history and review-card pool. The assistant below the cards retrieves relevant saved examples from PostgreSQL as references for its answers when the backend has an OpenAI API key. A separate local MCP server exposes read-only tools for that database. The static website contains no expressions, database credentials, or model API key. See [the English database guide](english-rag/README.md#daily-english-review-api) for setup and access requirements.

## 💻 Run Locally

Requires Node.js and npm.

```bash
npm ci
npm run dev
```

Open the local URL shown in your terminal.

To preview a production build:

```bash
npm run build
npm run preview
```

## 🚀 Deployment

Hosted on **GitHub Pages** and automatically deployed with **GitHub Actions**.

1. In **Settings → Pages**, select **GitHub Actions** as the source.
2. Push changes to the `master` branch.
3. The workflow builds the website and deploys the generated `dist/` files.

The review page additionally needs a public HTTPS API. Set the repository variable `REVIEW_API_BASE_URL` to its `/api` base before deploying this feature; the local Docker API is reachable only from the local machine.

---

**Have fun! 🎉✨**
