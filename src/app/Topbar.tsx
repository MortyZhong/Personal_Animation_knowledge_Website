import type { RefObject } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Compass,
  Menu,
  Search,
} from "lucide-react";
import { pathById } from "../data";
import type { KnowledgeNode } from "../types/knowledge";
import { Icon } from "../components/Icon";
import type { View } from "./Sidebar";

interface Props {
  domain?: KnowledgeNode;
  view: View;
  isReview: boolean;
  query: string;
  results: KnowledgeNode[];
  searchRef: RefObject<HTMLInputElement>;
  onQueryChange: (value: string) => void;
  onOpenMenu: () => void;
  onNavigate: (id: string) => void;
  onPrefetch?: (id: string) => void;
}

export function Topbar({
  domain,
  view,
  isReview,
  query,
  results,
  searchRef,
  onQueryChange,
  onOpenMenu,
  onNavigate,
  onPrefetch,
}: Props) {
  return (
    <header className="topbar">
      <div className="topbar-location">
        <button
          className="icon-button mobile-menu"
          onClick={onOpenMenu}
          aria-label="Open navigation"
        >
          <Menu size={22} />
        </button>
        <span className="location-icon">
          <Compass size={17} />
        </span>
        <span>
          {domain
            ? domain.title
            : view === "progress"
              ? "My progress"
              : "My workspace"}
        </span>
        <ChevronRight size={14} />
        <span className="muted">
          {isReview ? "Practice" : domain ? "Knowledge map" : "Overview"}
        </span>
      </div>
      <div className="search-wrap">
        <Search size={18} aria-hidden="true" />
        <input
          ref={searchRef}
          type="search"
          aria-label="Search knowledge"
          placeholder="Find a little knowledge…"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        <kbd>⌘ K</kbd>
        {query.trim() && (
          <div
            className="search-results"
            role="region"
            aria-label="Search results"
          >
            <div className="search-caption">
              {results.length} connections found
            </div>
            {results.length ? (
              results.map((node) => {
                const nodePath = pathById.get(node.id) ?? [node];
                return (
                  <button
                    key={node.id}
                    onClick={() => onNavigate(node.id)}
                    onMouseEnter={() => onPrefetch?.(node.id)}
                    onFocus={() => onPrefetch?.(node.id)}
                  >
                    <Icon name={node.icon} size={16} />
                    <span>
                      {node.title}
                      <small>
                        {nodePath.map((item) => item.title).join(" / ")}
                      </small>
                    </span>
                    <ArrowUpRight size={15} />
                  </button>
                );
              })
            ) : (
              <p>No topics yet. Try “S3” or “parallel”.</p>
            )}
          </div>
        )}
      </div>
      <span className="topbar-spark" aria-hidden="true">
        ✧
      </span>
    </header>
  );
}
