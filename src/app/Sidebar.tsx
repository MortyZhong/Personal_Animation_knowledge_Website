import {
  ChevronRight,
  Compass,
  GraduationCap,
  Map,
  Sparkles,
  Sprout,
} from "lucide-react";
import { knowledge } from "../data";
import { getTheme } from "../config/themes";
import type { KnowledgeNode } from "../types/knowledge";
import { Icon } from "../components/Icon";

export type View = "explore" | "progress";

interface Props {
  domain?: KnowledgeNode;
  view: View;
  learnedTopics: number;
  menuOpen: boolean;
  onHome: (nextView?: View) => void;
  onNavigate: (id: string) => void;
  onPrefetch?: (id: string) => void;
}

export function Sidebar({
  domain,
  view,
  learnedTopics,
  menuOpen,
  onHome,
  onNavigate,
  onPrefetch,
}: Props) {
  return (
    <aside
      className={`sidebar ${menuOpen ? "mobile-open" : ""}`}
      aria-label="Workspace navigation"
    >
      <button className="brand" onClick={() => onHome()}>
        <span className="brand-icon">
          <Map size={22} />
        </span>
        <span>
          My Learning Map<small>A SPACE TO GROW</small>
        </span>
      </button>
      <div className="sidebar-label">YOUR WORKSPACE</div>
      <nav aria-label="Main navigation">
        <button
          className={
            !domain && view === "explore" ? "nav-item active" : "nav-item"
          }
          onClick={() => onHome()}
        >
          <Compass size={18} /> Overview
          <span className="nav-dot" />
        </button>
        <button
          className={view === "progress" ? "nav-item active" : "nav-item"}
          onClick={() => onHome("progress")}
        >
          <GraduationCap size={18} /> My progress
          <span className="nav-count">{learnedTopics}</span>
        </button>
      </nav>
      <div className="sidebar-label domains-label">
        LEARNING DOMAINS <span>{knowledge.length}</span>
      </div>
      <nav className="domain-nav" aria-label="Learning domains">
        {knowledge.map((node) => (
          <button
            className={`nav-item ${domain?.id === node.id ? "domain-active" : ""}`}
            onClick={() => onNavigate(node.id)}
            onMouseEnter={() => onPrefetch?.(node.id)}
            onFocus={() => onPrefetch?.(node.id)}
            key={node.id}
          >
            <span style={{ color: getTheme(node.id).accent }}>
              <Icon name={node.icon} size={18} />
            </span>
            {node.title}
            <ChevronRight size={13} />
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="growth-card">
          <Sprout size={23} />
          <p>
            Small steps.
            <br />
            <strong>Endless possibilities.</strong>
          </p>
          <span>Your next discovery is one click away.</span>
        </div>
        <div className="profile">
          <span className="avatar">
            me
            <span />
          </span>
          <div>
            My little universe<small>Forever a student</small>
          </div>
          <Sparkles size={16} />
        </div>
      </div>
    </aside>
  );
}
