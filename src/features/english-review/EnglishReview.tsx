import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Languages, RefreshCw, Sparkles } from "lucide-react";
import { apiBase, isReviewCard } from "./api";
import { ReviewChat } from "./ReviewChat";
import { ReviewOwnerAuth } from "./ReviewOwnerAuth";
import { ReviewShareImport } from "./ReviewShareImport";
import type { ReviewCard } from "./types";
import { useLearningCapabilities } from "./useLearningCapabilities";

export function EnglishReview() {
  const [cards, setCards] = useState<ReviewCard[]>([]);
  const [flipped, setFlipped] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cardWidths, setCardWidths] = useState<Record<string, number>>({});
  const [selectedCard, setSelectedCard] = useState<ReviewCard | null>(null);
  const { capabilities, connectionError, refreshCapabilities, setAuthenticated } =
    useLearningCapabilities();
  const isOwnerAuthenticated = Boolean(
    !capabilities?.access_required || capabilities?.authenticated,
  );
  const handleSessionExpired = useCallback(
    () => setAuthenticated(false),
    [setAuthenticated],
  );
  const activeRequest = useRef<AbortController | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);
  useLayoutEffect(() => {
    const grid = gridRef.current;
    const face = grid?.querySelector<HTMLElement>(".review-card-face");
    if (!grid || !face || !cards.length) return;
    const updateWidths = () => {
      const columnWidth = Number.parseFloat(
        getComputedStyle(grid).gridTemplateColumns,
      );
      const faceStyle = getComputedStyle(face);
      const context = document.createElement("canvas").getContext("2d");
      if (!context || !Number.isFinite(columnWidth)) return;
      context.font = faceStyle.font;
      const extraWidth =
        Number.parseFloat(faceStyle.paddingLeft) +
        Number.parseFloat(faceStyle.paddingRight) +
        Number.parseFloat(faceStyle.borderLeftWidth) +
        Number.parseFloat(faceStyle.borderRightWidth);
      const measured = Object.fromEntries(
        cards.map((card) => {
          const longest = Math.max(
            ...[card.chinese, card.english].flatMap((text) =>
              text.split("\n").map((line) => context.measureText(line).width),
            ),
          );
          return [
            card.id,
            Math.min(columnWidth, Math.max(112, Math.ceil(longest + extraWidth))),
          ];
        }),
      );
      setCardWidths(measured);
    };
    updateWidths();
    const observer = new ResizeObserver(updateWidths);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [cards]);

  async function refreshCards() {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${apiBase}/review-cards`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Review API request failed");
      const payload: unknown = await response.json();
      const nextCards =
        payload && typeof payload === "object"
          ? (payload as Record<string, unknown>).cards
          : null;
      if (
        !Array.isArray(nextCards) ||
        nextCards.length !== 10 ||
        !nextCards.every(isReviewCard) ||
        new Set(nextCards.map((card) => card.id)).size !== 10
      ) {
        throw new Error("Review API returned invalid cards");
      }
      setCards(nextCards);
      setFlipped(new Set());
      setSelectedCard(null);
      if (connectionError || !capabilities) {
        void refreshCapabilities();
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setError("Expressions are unavailable right now. Please try again later.");
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setLoading(false);
      }
    }
  }

  function flipCard(id: string) {
    setSelectedCard(cards.find((card) => card.id === id) ?? null);
    setFlipped((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      <section
        className="review-main"
        aria-label="Daily English expression review"
      >
        <div className="section-heading review-section-heading">
          <div>
            <span className="eyebrow">A LITTLE PRACTICE, EVERY DAY</span>
            <h2>
              Daily English Review <span>10 CARDS</span>
            </h2>
          </div>
          <div
            className={`review-header-actions ${capabilities?.access_required ? "" : "is-share-only"}`}
          >
            <ReviewOwnerAuth
              capabilities={capabilities}
              onAuthenticatedChange={setAuthenticated}
              refreshCapabilities={refreshCapabilities}
            />
            <ReviewShareImport
              capabilities={capabilities}
              connectionError={connectionError}
              isOwnerAuthenticated={isOwnerAuthenticated}
              onSessionExpired={handleSessionExpired}
            />
          </div>
        </div>
        {cards.length ? (
          <div className="review-grid" aria-label="Expression cards" ref={gridRef}>
            {cards.map((card, index) => {
              const showingEnglish = flipped.has(card.id);
              return (
                <button
                  className={`review-card ${showingEnglish ? "is-flipped" : ""}`}
                  type="button"
                  key={card.id}
                  onClick={() => flipCard(card.id)}
                  style={{
                    width: cardWidths[card.id]
                      ? `${cardWidths[card.id]}px`
                      : undefined,
                  }}
                  aria-label={`Card ${index + 1}, ${showingEnglish ? "English" : "Chinese"}: ${showingEnglish ? card.english : card.chinese}`}
                  aria-pressed={showingEnglish}
                >
                  <span className="review-card-inner">
                    <span
                      className="review-card-face review-card-front"
                      aria-hidden={showingEnglish}
                    >
                      {card.chinese}
                    </span>
                    <span
                      className="review-card-face review-card-back"
                      aria-hidden={!showingEnglish}
                    >
                      {card.english}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="review-empty" aria-label="No cards loaded yet">
            <Languages size={34} strokeWidth={1.4} aria-hidden="true" />
            <p>Use the button on the right to start reviewing.</p>
          </div>
        )}
      </section>
      <aside className="review-controls" aria-label="Review controls">
        <div className="review-controls-heading">
          <Sparkles size={17} /> TODAY'S PRACTICE
        </div>
        <div className="review-controls-body">
          <span className="review-controls-icon">
            <Languages size={27} strokeWidth={1.5} />
          </span>
          <h2>
            Think in Chinese.
            <br />
            Reveal the English.
          </h2>
          <p>
            Get 10 random expressions each time. Flip a card to see the English,
            then flip it back.
          </p>
          <button
            className="review-refresh"
            type="button"
            onClick={refreshCards}
            disabled={loading}
          >
            <RefreshCw size={17} className={loading ? "is-spinning" : ""} />
            Refresh 10 random expressions
          </button>
          <p className="review-feedback" role="status" aria-live="polite">
            {error ||
              (loading
                ? "Finding 10 expressions…"
                : cards.length
                  ? "10 expressions ready"
                  : "")}
          </p>
        </div>
      </aside>
      <ReviewChat
        capabilities={capabilities}
        connectionError={connectionError}
        isOwnerAuthenticated={isOwnerAuthenticated}
        onSessionExpired={handleSessionExpired}
        selectedCard={selectedCard}
      />
    </>
  );
}
