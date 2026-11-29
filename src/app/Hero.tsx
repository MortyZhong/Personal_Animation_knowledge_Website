import type { RefObject } from "react";
import { ArrowDown, GitBranch, Volume2, VolumeX } from "lucide-react";
import { knowledge, topicCount } from "../data";
import type { ThemeConfig } from "../config/themes";
import type { KnowledgeNode } from "../types/knowledge";
import { flatten } from "../utils/knowledge";
import type { View } from "./Sidebar";

interface Props {
  domain?: KnowledgeNode;
  view: View;
  isReview: boolean;
  theme: ThemeConfig;
  learnedTopics: number;
  videoMuted: boolean;
  videoRef: RefObject<HTMLVideoElement>;
  onToggleVideoSound: () => void;
}

export function Hero({
  domain,
  view,
  isReview,
  theme,
  learnedTopics,
  videoMuted,
  videoRef,
  onToggleVideoSound,
}: Props) {
  if (!domain && view === "explore") {
    return (
      <section className="overview-cinema" aria-label="Overview video">
        <video
          ref={videoRef}
          autoPlay
          muted={videoMuted}
          loop
          playsInline
          preload="metadata"
        >
          <source
            src={`${import.meta.env.BASE_URL}assets/video/site-background.mp4`}
            type="video/mp4"
          />
        </video>
        <div className="cinema-shade" />
        <div className="cinema-copy">
          <div className="hero-kicker">
            <span /> A LITTLE FURTHER, EVERY DAY
          </div>
          <h1>
            Explore what
            <br />I have <em>learned.</em>
          </h1>
          <p>
            A little universe of ideas, discoveries, and connections.
            <br />
            Welcome to my computer science journey.
          </p>
          <div className="hero-bottom">
            <span>
              <GitBranch size={14} /> {topicCount} topics to discover
            </span>
            <span className="tiny-dot" />
            <span>Always a work in progress</span>
          </div>
        </div>
        <button
          className="sound-toggle"
          type="button"
          onClick={onToggleVideoSound}
          aria-label={videoMuted ? "Turn video sound on" : "Mute video"}
        >
          {videoMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          {videoMuted ? "Sound on" : "Mute"}
        </button>
        <a className="scroll-cue" href="#learning-content">
          <span>SCROLL TO EXPLORE</span>
          <ArrowDown size={16} />
        </a>
      </section>
    );
  }

  return (
    <section className={`hero ${domain ? "domain-hero" : ""}`}>
      {domain && theme.background && (
        <img
          className="domain-scene-background"
          src={theme.background}
          style={{ objectPosition: theme.backgroundPosition }}
          alt=""
          aria-hidden="true"
        />
      )}
      <div className="hero-grid" />
      <span className="hero-orbit" />
      <span className="hero-star star-one">✦</span>
      <div className="hero-copy">
        <div className="hero-kicker">
          <span />
          {isReview
            ? "DAILY ENGLISH PRACTICE"
            : domain
              ? `CHAPTER ${String(knowledge.indexOf(domain) + 1).padStart(2, "0")} · ${theme.name.toUpperCase()}`
              : "YOUR LEARNING JOURNEY"}
        </div>
        <h1>
          {isReview ? (
            <>
              Daily English
              <span>Expression review.</span>
            </>
          ) : domain ? (
            <>
              {domain.title}
              <span>{domain.subtitle}.</span>
            </>
          ) : (
            <>See how far you have come.</>
          )}
        </h1>
        <p>
          {domain
            ? domain.description
            : "Every saved topic is another connection in your learning map."}
        </p>
        <div className="hero-bottom">
          <span>
            <GitBranch size={14} />
            {isReview
              ? "10 random expressions"
              : `${domain ? flatten(domain.children ?? []).length : learnedTopics} ${domain ? "topics to discover" : "connections made"}`}
          </span>
          <span className="tiny-dot" />
          <span>{domain ? theme.label : "Keep going"}</span>
        </div>
      </div>
      <span className="hero-side-text">LEARN · CONNECT · GROW</span>
    </section>
  );
}
