import type { CSSProperties } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, GitBranch, Languages } from "lucide-react";
import type { KnowledgeNode } from "../../types/knowledge";
import { getTheme } from "../../config/themes";
import { flatten } from "../../utils/knowledge";
import { Icon } from "../../components/Icon";

export function TopicCard({
  node,
  index,
  learned,
  onSelect,
  onPrefetch,
}: {
  node: KnowledgeNode;
  index: number;
  learned: string[];
  onSelect: (id: string) => void;
  onPrefetch?: (id: string) => void;
}) {
  const theme = getTheme(node.id);
  const isReview = node.id === "english-review";
  const topics = flatten(node.children ?? []);
  const count = topics.filter((topic) => learned.includes(topic.id)).length;
  return (
    <motion.button
      className="topic-card"
      style={
        {
          "--card-accent": theme.accent,
          "--card-wash": theme.wash,
        } as CSSProperties
      }
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.045, duration: 0.25 }}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.985 }}
      onClick={() => onSelect(node.id)}
      onMouseEnter={() => onPrefetch?.(node.id)}
      onFocus={() => onPrefetch?.(node.id)}
      aria-label={`Explore ${node.title}${theme.characterName ? ` with ${theme.characterName}` : ""}`}
    >
      <div className="topic-card-tilt">
        <div className={`card-visual visual-${node.id}`}>
          <span className="card-number">
            {String(index + 1).padStart(2, "0")} / EXPLORE
          </span>
          {theme.background && (
            <img
              className="card-scene"
              src={theme.background}
              alt=""
              aria-hidden="true"
              draggable={false}
            />
          )}
          <span className="card-domain-icon">
            <Icon name={node.icon} size={15} />
          </span>
          {isReview && (
            <span className="review-visual-icon" aria-hidden="true">
              <Languages size={56} strokeWidth={1.2} />
            </span>
          )}
          {theme.characterName && (
            <span className="character-name">{theme.characterName}</span>
          )}
          <span className="visual-spark">✦</span>
          <span className="visual-symbol">
            {node.id === "haskell" ? "λ" : node.id === "ml" ? "✧" : "+"}
          </span>
        </div>
        <div className="card-content">
          <div className="card-title">
            <h3>{node.title}</h3>
            <ArrowUpRight size={18} />
          </div>
          <p>{node.subtitle}</p>
          <div className="card-meta">
            <span>
              {isReview ? <Languages size={13} /> : <GitBranch size={13} />}
              {isReview ? "10 random expressions" : `${topics.length} topics`}
            </span>
            <span>
              {isReview
                ? "Ready to practice"
                : count
                  ? `${count} learned`
                  : "Ready to explore"}
              <i className={count ? "started" : ""} />
            </span>
          </div>
          {!isReview && (
            <div className="progress-track">
              <span
                style={{
                  width: `${topics.length ? (count / topics.length) * 100 : 0}%`,
                }}
              />
            </div>
          )}
        </div>
      </div>
    </motion.button>
  );
}
