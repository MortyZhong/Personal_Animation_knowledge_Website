import { ArrowRight, ArrowUpRight, Check, Sprout } from "lucide-react";
import { nodeById, pathById, topicCount } from "../../data";

interface Props {
  learned: string[];
  learnedTopics: number;
  onNavigate: (id: string) => void;
}

export function ProgressView({ learned, learnedTopics, onNavigate }: Props) {
  const ratio = topicCount > 0 ? (learnedTopics / topicCount) * 100 : 0;
  return (
    <div className="progress-page">
      <div className="progress-summary">
        <span className="progress-big">
          {learnedTopics}
          <small> / {topicCount}</small>
        </span>
        <h3>connections made</h3>
        <p>Every idea you understand is another step forward.</p>
        <div className="progress-track">
          <span style={{ width: `${ratio}%` }} />
        </div>
      </div>
      {learned.length ? (
        <div className="learned-list">
          {learned.map((id) => {
            const node = nodeById.get(id);
            if (!node) return null;
            const nodePath = pathById.get(id) ?? [node];
            return (
              <button key={id} onClick={() => onNavigate(id)}>
                <span className="learned-check">
                  <Check size={16} />
                </span>
                <span>
                  {node.title}
                  <small>
                    {nodePath.map((item) => item.title).join(" / ")}
                  </small>
                </span>
                <ArrowUpRight size={16} />
              </button>
            );
          })}
        </div>
      ) : (
        <div className="empty-progress">
          <Sprout size={35} />
          <h3>Your journey starts with one idea.</h3>
          <p>Explore a topic and mark it as learned to see it here.</p>
          <button
            className="primary-button"
            onClick={() => onNavigate("static-website")}
          >
            Discover S3 hosting <ArrowRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
