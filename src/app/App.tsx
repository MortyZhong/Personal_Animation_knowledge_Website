import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  LayoutGrid,
  Map,
  Sparkles,
  X,
} from "lucide-react";
import { allNodes, knowledge, pathById } from "../data";
import { getTheme } from "../config/themes";
import { useLearningProgress } from "../hooks/useLearningProgress";
import { AgentGraph } from "../features/ai-agents/AgentGraph";
import { BehaviorBoard } from "../features/behavior/BehaviorBoard";
import { DetailPanel } from "../features/knowledge-map/DetailPanel";
import { JourneyPanel } from "../features/knowledge-map/JourneyPanel";
import { KnowledgeNode } from "../features/knowledge-map/KnowledgeNode";
import { ProgressView } from "../features/knowledge-map/ProgressView";
import { TopicCard } from "../features/knowledge-map/TopicCard";
import { Footer } from "./Footer";
import { Hero } from "./Hero";
import { Sidebar, type View } from "./Sidebar";
import { Topbar } from "./Topbar";

let englishReviewModule: Promise<
  typeof import("../features/english-review/EnglishReview")
> | null = null;

function loadEnglishReview() {
  if (!englishReviewModule) {
    englishReviewModule = import(
      "../features/english-review/EnglishReview"
    ).catch((error) => {
      englishReviewModule = null;
      throw error;
    });
  }
  return englishReviewModule;
}

const EnglishReview = lazy(() =>
  loadEnglishReview().then((module) => ({ default: module.EnglishReview })),
);

const domainPreloaders: Record<string, () => void> = {
  "english-review": () => {
    void loadEnglishReview().catch(() => {
      /* Retry occurs on navigation if preloading fails offline. */
    });
  },
};

function prefetchDomain(id: string) {
  const rootId = pathById.get(id)?.[0]?.id ?? id;
  domainPreloaders[rootId]?.();
}

export default function App() {
  const [selectedId, setSelectedId] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>("explore");
  const [menuOpen, setMenuOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [videoMuted, setVideoMuted] = useState(true);
  const searchRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const {
    progress,
    learnedTopics,
    storageUnavailable,
    recordVisit,
    toggleLearned,
  } = useLearningProgress();

  const path = useMemo(() => pathById.get(selectedId) ?? [], [selectedId]);
  const domain = path[0];
  const selected = path[path.length - 1];
  const isReview = domain?.id === "english-review";
  const theme = getTheme(domain?.id);

  const results = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return trimmed
      ? allNodes.filter((node) =>
          `${node.title} ${node.description}`.toLowerCase().includes(trimmed),
        )
      : [];
  }, [query]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === "Escape") {
        setQuery("");
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  function navigate(id: string, toggle = false) {
    const newPath = pathById.get(id);
    if (!newPath?.length) return;
    const node = newPath[newPath.length - 1];
    setExpanded((previous) => {
      const next = new Set(previous);
      newPath.slice(0, -1).forEach((parent) => next.add(parent.id));
      if (node.children) {
        if (toggle && next.has(id)) next.delete(id);
        else next.add(id);
      }
      return [...next];
    });
    setSelectedId(id);
    setView("explore");
    setPanelOpen(true);
    setQuery("");
    setMenuOpen(false);
    setVideoMuted(true);
    recordVisit(id);
  }

  function home(nextView: View = "explore") {
    setSelectedId("");
    setView(nextView);
    setMenuOpen(false);
    setQuery("");
    setVideoMuted(true);
  }

  async function toggleVideoSound() {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setVideoMuted(nextMuted);
    if (video.paused) {
      try {
        await video.play();
      } catch {
        video.muted = true;
        setVideoMuted(true);
      }
    }
  }

  return (
    <div
      className={`app ${!domain && view === "explore" ? "overview-active" : ""}`}
      style={
        {
          "--accent": theme.accent,
          "--theme-wash": theme.wash,
        } as CSSProperties
      }
    >
      {menuOpen && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <Sidebar
        domain={domain}
        view={view}
        learnedTopics={learnedTopics}
        menuOpen={menuOpen}
        onHome={home}
        onNavigate={navigate}
        onPrefetch={prefetchDomain}
      />
      <div className="main-shell">
        <Topbar
          domain={domain}
          view={view}
          isReview={isReview}
          query={query}
          results={results}
          searchRef={searchRef}
          onQueryChange={setQuery}
          onOpenMenu={() => setMenuOpen(true)}
          onNavigate={navigate}
          onPrefetch={prefetchDomain}
        />
        <main id="main-content">
          <Hero
            domain={domain}
            view={view}
            isReview={isReview}
            theme={theme}
            learnedTopics={learnedTopics}
            videoMuted={videoMuted}
            videoRef={videoRef}
            onToggleVideoSound={toggleVideoSound}
          />
          <div
            className={`workspace-grid ${domain?.id === "behavior" ? "behavior-workspace" : ""} ${domain?.id === "agents" ? "agents-workspace" : ""} ${isReview ? "review-workspace" : ""}`}
            id="learning-content"
          >
            {isReview ? (
              <Suspense
                fallback={
                  <section
                    className="review-main"
                    aria-label="Loading Daily English Review"
                  >
                    <div className="review-empty" role="status" aria-live="polite">
                      <p>Loading Daily English Review…</p>
                    </div>
                  </section>
                }
              >
                <EnglishReview />
              </Suspense>
            ) : (
              <>
                <section
                  className="map-area"
                  aria-label={domain ? "Knowledge map" : "Learning domains"}
                >
                  <div className="section-heading">
                    <div>
                      <span className="eyebrow">
                        {domain
                          ? "FOLLOW THE CONNECTIONS"
                          : view === "progress"
                            ? "LOOK HOW FAR YOU’VE COME"
                            : "CHOOSE YOUR NEXT ADVENTURE"}
                      </span>
                      <h2>
                        {domain
                          ? domain.id === "agents"
                            ? "AI Agents knowledge graph"
                            : "Your knowledge map"
                          : view === "progress"
                            ? "My learning progress"
                            : "Learning domains"}
                        <span>
                          {domain
                            ? "LIVE MAP"
                            : String(knowledge.length).padStart(2, "0")}
                        </span>
                      </h2>
                    </div>
                    {domain ? (
                      <button className="text-button" onClick={() => home()}>
                        <ArrowLeft size={14} /> All domains
                      </button>
                    ) : (
                      <span className="view-indicator">
                        <LayoutGrid size={15} /> Overview
                      </span>
                    )}
                  </div>
                  {domain ? (
                    <>
                      <nav className="breadcrumb" aria-label="Breadcrumb">
                        <button
                          onClick={() => home()}
                          aria-label="Back to overview"
                        >
                          <Map size={15} />
                        </button>
                        {path.map((node, index) => (
                          <span key={node.id}>
                            <ChevronRight size={12} />
                            <button
                              onClick={() => navigate(node.id)}
                              aria-current={
                                index === path.length - 1 ? "page" : undefined
                              }
                            >
                              {node.title}
                            </button>
                          </span>
                        ))}
                      </nav>
                      {domain.id === "agents" ? (
                        <AgentGraph
                          chapters={domain.children ?? []}
                          selected={selectedId}
                          onSelect={navigate}
                        />
                      ) : domain.id === "behavior" ? (
                        <BehaviorBoard
                          questions={domain.children ?? []}
                          selected={selectedId}
                          onSelect={navigate}
                        />
                      ) : (
                        <div className="tree-canvas">
                          <div className="canvas-label">
                            <span /> EXPLORE THE CONNECTIONS
                          </div>
                          <ul className="knowledge-tree">
                            <KnowledgeNode
                              node={domain}
                              selected={selectedId}
                              expanded={expanded}
                              learned={progress.learned}
                              onSelect={(id) => navigate(id, true)}
                            />
                          </ul>
                          <div className="canvas-footer">
                            <span>
                              <span className="legend-dot" /> Selected topic
                            </span>
                            <span>
                              Click a node to explore <ArrowUpRight size={12} />
                            </span>
                          </div>
                        </div>
                      )}
                      {domain.id !== "agents" && (
                        <div className="map-hint">
                          <Sparkles size={16} />
                          <span>
                            Every connection makes the bigger picture a little
                            clearer.
                          </span>
                          {!panelOpen && (
                            <button
                              className="text-button"
                              onClick={() => setPanelOpen(true)}
                            >
                              Open notes <BookOpen size={14} />
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  ) : view === "explore" ? (
                    <div className="topic-grid">
                      {knowledge.map((node, index) => (
                        <TopicCard
                          key={node.id}
                          node={node}
                          index={index}
                          learned={progress.learned}
                          onSelect={navigate}
                          onPrefetch={prefetchDomain}
                        />
                      ))}
                    </div>
                  ) : (
                    <ProgressView
                      learned={progress.learned}
                      learnedTopics={learnedTopics}
                      onNavigate={navigate}
                    />
                  )}
                  {domain?.id !== "agents" && (
                    <div className="bottom-note">
                      <span>✧</span> Not everything is connected yet. That’s the
                      fun of learning.
                    </div>
                  )}
                </section>
                {domain?.id === "agents" ? null : selected && panelOpen ? (
                  <DetailPanel
                    node={selected}
                    theme={theme}
                    learned={progress.learned.includes(selected.id)}
                    onToggle={() => toggleLearned(selected.id)}
                    onClose={() => setPanelOpen(false)}
                  />
                ) : (
                  <JourneyPanel
                    learnedTopics={learnedTopics}
                    recent={progress.recent}
                    onNavigate={navigate}
                  />
                )}
              </>
            )}
          </div>
          <Footer storageUnavailable={storageUnavailable} />
        </main>
      </div>
      <nav aria-label="Skip navigation">
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
      </nav>
      {query && (
        <button
          className="search-dismiss"
          onClick={() => setQuery("")}
          aria-label="Close search"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
