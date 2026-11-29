import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Sparkles,
  Sprout,
} from "lucide-react";
import { knowledge, nodeById, topicCount } from "../../data";
import { Icon } from "../../components/Icon";

interface Props {
  learnedTopics: number;
  recent: string[];
  onNavigate: (id: string) => void;
}

export function JourneyPanel({ learnedTopics, recent, onNavigate }: Props) {
  return (
    <aside className="journey-panel" aria-label="Learning journey">
      <div className="panel-heading">
        <span>
          <Sprout size={16} /> THE LEARNING JOURNEY
        </span>
        <Sparkles size={16} />
      </div>
      <div className="journey-intro">
        <span className="journal-icon">
          <BookOpen size={28} strokeWidth={1.4} />
        </span>
        <h2>
          One concept
          <br />
          at a time.
        </h2>
        <p>
          You don’t need to know everything.
          <br />
          Just be curious about the next thing.
        </p>
      </div>
      <div className="journey-stats">
        <div>
          <strong>{knowledge.length}</strong>
          <span>domains</span>
        </div>
        <div>
          <strong>{topicCount}</strong>
          <span>topics</span>
        </div>
        <div>
          <strong>{learnedTopics.toString().padStart(2, "0")}</strong>
          <span>learned</span>
        </div>
      </div>
      <div className="start-card">
        <span className="eyebrow">A GOOD PLACE TO START</span>
        <div>
          <span className="start-icon">
            <Icon name="cloud" size={23} />
          </span>
          <div>
            <h3>Your first cloud adventure</h3>
            <p>AWS · S3 · Static hosting</p>
          </div>
        </div>
        <button onClick={() => onNavigate("static-website")}>
          Let’s connect the dots <ArrowRight size={16} />
        </button>
      </div>
      <div className="recent-section">
        <h3>
          {recent.length ? "Recently explored" : "Make yourself at home"}{" "}
          <span>↗</span>
        </h3>
        {recent.length ? (
          recent.slice(0, 3).map((id) => {
            const node = nodeById.get(id);
            if (!node) return null;
            return (
              <button key={id} onClick={() => onNavigate(id)}>
                <Icon name={node.icon} size={16} />
                <span>{node.title}</span>
                <ChevronRight size={13} />
              </button>
            );
          })
        ) : (
          <p>Pick a domain, follow a connection, and find something new.</p>
        )}
      </div>
      <div className="quote">
        <span>“</span>
        <p>
          The beautiful thing about learning
          <br />
          is that nobody can take it away.
        </p>
        <small>A LITTLE REMINDER FOR TODAY</small>
      </div>
    </aside>
  );
}
