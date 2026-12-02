import { useState, type FormEvent } from "react";
import { ArrowUp, Bot } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { ApiError, apiBase, readResponse } from "./api";
import type {
  Capabilities,
  ChatMessage,
  ChatSource,
  ReviewCard,
} from "./types";

function safeHref(href?: string): string | null {
  if (!href) return null;
  try {
    const parsed = new URL(href);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

const markdownComponents: Components = {
  a({ href, children }) {
    const valid = safeHref(href);
    if (!valid) return <>{children}</>;
    return (
      <a href={valid} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
};

export function ReviewChat({
  capabilities,
  connectionError,
  isOwnerAuthenticated,
  onSessionExpired,
  selectedCard,
}: {
  capabilities: Capabilities | null;
  connectionError: boolean;
  isOwnerAuthenticated: boolean;
  onSessionExpired: () => void;
  selectedCard: ReviewCard | null;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const ready = Boolean(
    capabilities?.chat_ready &&
      (!capabilities.access_required || isOwnerAuthenticated),
  );

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || !ready || sending) return;
    const history = messages
      .slice(-8)
      .map(({ role, content }) => ({ role, content }));
    setMessages((current) => [...current, { role: "user", content: message }]);
    setDraft("");
    setSending(true);
    setError("");
    try {
      const response = await fetch(`${apiBase}/chat`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          history,
          card_id: selectedCard?.id ?? null,
        }),
      });
      const data = await readResponse(response);
      if (typeof data.answer !== "string") {
        throw new Error("The assistant returned no answer.");
      }
      const sources = Array.isArray(data.sources)
        ? data.sources.filter(
            (item): item is ChatSource =>
              Boolean(
                item &&
                  typeof item === "object" &&
                  typeof item.question === "string" &&
                  typeof item.url === "string",
              ),
          )
        : [];
      const toolsUsed = Array.isArray(data.tools_used)
        ? data.tools_used.filter(
            (name): name is string => typeof name === "string",
          )
        : [];
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.answer as string,
          sources,
          toolsUsed,
        },
      ]);
    } catch (cause) {
      setMessages((current) => current.slice(0, -1));
      setDraft(message);
      if (cause instanceof ApiError && cause.status === 403) {
        onSessionExpired();
        setError("Owner session expired. Verify again in the Owner Access card above.");
        return;
      }
      setError(
        cause instanceof Error
          ? cause.message
          : "The assistant is unavailable right now.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="review-chat" aria-label="AI assistant">
      <div className="review-chat-head">
        <span className="review-chat-icon">
          <Bot size={21} aria-hidden="true" />
        </span>
        <div>
          <span className="eyebrow">ASK THE ASSISTANT</span>
          <h2>AI Assistant</h2>
          <p>
            Ask any question. The assistant can use your saved learning history
            when it helps.
          </p>
        </div>
        <span className={`review-chat-state ${ready ? "is-ready" : ""}`}>
          {connectionError
            ? "Learning API unavailable"
            : capabilities?.access_required && !isOwnerAuthenticated
              ? "Verify Owner Access above"
              : ready
                ? "Ready"
                : "Model API key pending"}
        </span>
      </div>
      {selectedCard && (
        <div className="review-chat-context">
          Current expression: <strong>{selectedCard.chinese}</strong>
          <span aria-hidden="true">→</span> {selectedCard.english}
        </div>
      )}
      <div className="review-chat-messages" aria-live="polite">
        {messages.length ? (
          messages.map((item, index) => (
            <div className={`review-chat-message is-${item.role}`} key={index}>
              <span>{item.role === "assistant" ? "Assistant" : "You"}</span>
              {item.role === "assistant" ? (
                <div className="review-chat-markdown">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={markdownComponents}
                  >
                    {item.content}
                  </ReactMarkdown>
                </div>
              ) : (
                <p>{item.content}</p>
              )}
              {item.toolsUsed?.length ? (
                <div className="review-chat-tools">Used learning database</div>
              ) : null}
              {item.sources?.length ? (
                <div className="review-chat-sources">
                  Cited from your learning history:
                  {item.sources.map((source, sourceIndex) => (
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      key={sourceIndex}
                    >
                      Source {sourceIndex + 1}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          ))
        ) : (
          <p className="review-chat-welcome">
            {connectionError
              ? "The learning API is unavailable."
              : ready
                ? "Ask a question, or select a card to discuss it."
                : capabilities?.access_required && !isOwnerAuthenticated
                  ? "Verify in the Owner Access card above to use the assistant."
                  : "The chat interface is connected to the learning API. Add a model API key on the server to enable replies."}
          </p>
        )}
        {sending && (
          <p className="review-chat-thinking">Thinking about your question…</p>
        )}
      </div>
      <form className="review-chat-form" onSubmit={submitMessage}>
        <label className="sr-only" htmlFor="review-chat-input">
          Ask the AI assistant
        </label>
        <textarea
          id="review-chat-input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={
            ready
              ? "Ask anything…"
              : capabilities?.access_required && !isOwnerAuthenticated
                ? "Verify Owner Access above to chat"
                : "Chat is available after the API key is configured"
          }
          maxLength={2000}
          rows={2}
          disabled={!ready || sending}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button
          type="submit"
          disabled={!ready || sending || !draft.trim()}
          aria-label="Send message"
        >
          <ArrowUp size={19} />
        </button>
      </form>
      <p className="review-chat-error" role="alert">
        {error}
      </p>
    </section>
  );
}
