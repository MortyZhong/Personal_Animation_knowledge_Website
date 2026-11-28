import { useEffect, useState, type FormEvent } from "react";
import { ArrowUp, Bot, Link2, RefreshCw } from "lucide-react";

const apiBase = (import.meta.env.VITE_REVIEW_API_URL?.trim() || "/api").replace(/\/+$/, "");

interface Capabilities {
  chat_ready: boolean;
  access_required: boolean;
  import_ready: boolean;
}

interface ImportJob {
  state: "running" | "complete" | "failed";
  messages_in_share?: number;
  already_stored?: number;
  new_messages?: number;
  knowledge_items?: number;
  review_cards?: number;
  error?: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  sources?: { question: string; url: string }[];
  toolsUsed?: string[];
}

interface SelectedCard {
  id: string;
  chinese: string;
  english: string;
}

function authorization(accessCode: string): HeadersInit {
  return accessCode ? { Authorization: `Bearer ${accessCode}` } : {};
}

async function readResponse(response: Response): Promise<Record<string, unknown>> {
  const value: unknown = await response.json();
  if (!value || typeof value !== "object") throw new Error("The server returned an invalid response.");
  const data = value as Record<string, unknown>;
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "The request failed.");
  return data;
}

export function useLearningCapabilities() {
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [connectionError, setConnectionError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${apiBase}/capabilities`, { cache: "no-store", signal: controller.signal })
      .then(readResponse)
      .then((data) => {
        if (
          typeof data.chat_ready !== "boolean" ||
          typeof data.access_required !== "boolean" ||
          typeof data.import_ready !== "boolean"
        ) throw new Error("Invalid capabilities");
        setCapabilities(data as unknown as Capabilities);
        setConnectionError(false);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setConnectionError(true);
      });
    return () => controller.abort();
  }, []);
  return { capabilities, connectionError };
}

export function ReviewShareImport({
  capabilities,
  connectionError,
  accessCode,
  onAccessCodeChange,
}: {
  capabilities: Capabilities | null;
  connectionError: boolean;
  accessCode: string;
  onAccessCodeChange: (value: string) => void;
}) {
  const [shareUrl, setShareUrl] = useState("");
  const [jobId, setJobId] = useState("");
  const [status, setStatus] = useState("");
  const canImport = Boolean(capabilities?.import_ready &&
    (!capabilities.access_required || accessCode.trim()));

  useEffect(() => {
    if (!jobId) return;
    let stopped = false;
    let timer = 0;
    const poll = async () => {
      try {
        const response = await fetch(`${apiBase}/import-share/${jobId}`, {
          cache: "no-store",
          headers: authorization(accessCode),
        });
        const job = await readResponse(response) as unknown as ImportJob;
        if (stopped) return;
        if (job.state === "complete") {
          setStatus(`Share checked: ${job.messages_in_share} messages, ${job.new_messages} newly imported. Learning history has ${job.knowledge_items} merged entries and ${job.review_cards} review cards.`);
          setJobId("");
          setShareUrl("");
          return;
        }
        if (job.state === "failed") {
          setStatus(job.error || "The import failed.");
          setJobId("");
          return;
        }
      } catch {
        if (stopped) return;
        setStatus("Checking import progress…");
      }
      timer = window.setTimeout(poll, 2000);
    };
    timer = window.setTimeout(poll, 1000);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [jobId, accessCode]);

  async function submitShare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (jobId) return;
    try {
      const parsed = new URL(shareUrl.trim());
      if (parsed.protocol !== "https:" || parsed.hostname !== "chatgpt.com" ||
          !/^\/share\/[0-9a-f-]+\/?$/i.test(parsed.pathname)) {
        throw new Error("Paste a public https://chatgpt.com/share/... link.");
      }
      setStatus("Starting import…");
      const response = await fetch(`${apiBase}/import-share`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authorization(accessCode) },
        body: JSON.stringify({ url: shareUrl.trim() }),
      });
      const data = await readResponse(response);
      if (typeof data.job_id !== "string") throw new Error("The server did not start the import.");
      setJobId(data.job_id);
      setStatus("Importing new messages and refreshing learning history and review cards…");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The import could not start.");
    }
  }

  return (
    <div className="review-share">
      <div className="review-share-copy">
        <Link2 size={16} aria-hidden="true" />
        <p>Have an updated ChatGPT share link? Paste it here to update your learning history and review cards.</p>
      </div>
      <form onSubmit={submitShare}>
        <label className="sr-only" htmlFor="review-share-url">ChatGPT share link</label>
        <input
          id="review-share-url"
          type="url"
          value={shareUrl}
          onChange={(event) => setShareUrl(event.target.value)}
          placeholder="https://chatgpt.com/share/..."
          autoComplete="url"
          required
          disabled={!canImport || Boolean(jobId)}
        />
        <button type="submit" disabled={!canImport || Boolean(jobId)}>
          {jobId ? <RefreshCw size={14} className="is-spinning" /> : <ArrowUp size={14} />}
          {jobId ? "Updating" : "Update"}
        </button>
      </form>
      {capabilities?.access_required && (
        <>
          <label className="sr-only" htmlFor="review-access-code">Owner access code</label>
          <input
            id="review-access-code"
            className="review-access-code"
            type="password"
            value={accessCode}
            onChange={(event) => onAccessCodeChange(event.target.value)}
            placeholder="Owner access code"
            autoComplete="off"
          />
        </>
      )}
      <p className="review-share-status" role="status" aria-live="polite">
        {status || (connectionError ? "The learning API is unavailable." :
          capabilities && !capabilities.import_ready ? "Share imports need an owner-enabled backend." : "")}
      </p>
    </div>
  );
}

export function ReviewChat({
  capabilities,
  connectionError,
  accessCode,
  selectedCard,
}: {
  capabilities: Capabilities | null;
  connectionError: boolean;
  accessCode: string;
  selectedCard: SelectedCard | null;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const ready = Boolean(capabilities?.chat_ready &&
    (!capabilities.access_required || accessCode.trim()));

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || !ready || sending) return;
    const history = messages.slice(-8).map(({ role, content }) => ({ role, content }));
    setMessages((current) => [...current, { role: "user", content: message }]);
    setDraft("");
    setSending(true);
    setError("");
    try {
      const response = await fetch(`${apiBase}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authorization(accessCode) },
        body: JSON.stringify({ message, history, card_id: selectedCard?.id ?? null }),
      });
      const data = await readResponse(response);
      if (typeof data.answer !== "string") throw new Error("The assistant returned no answer.");
      const sources = Array.isArray(data.sources)
        ? data.sources.filter((item): item is { question: string; url: string } =>
            Boolean(item && typeof item === "object" &&
              typeof item.question === "string" && typeof item.url === "string"))
        : [];
      const toolsUsed = Array.isArray(data.tools_used)
        ? data.tools_used.filter((name): name is string => typeof name === "string")
        : [];
      setMessages((current) => [...current, { role: "assistant", content: data.answer as string, sources, toolsUsed }]);
    } catch (cause) {
      setMessages((current) => current.slice(0, -1));
      setDraft(message);
      setError(cause instanceof Error ? cause.message : "The assistant is unavailable right now.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="review-chat" aria-label="AI assistant">
      <div className="review-chat-head">
        <span className="review-chat-icon"><Bot size={21} aria-hidden="true" /></span>
        <div>
          <span className="eyebrow">ASK THE ASSISTANT</span>
          <h2>AI Assistant</h2>
          <p>Ask any question. The assistant can use your saved learning history when it helps.</p>
        </div>
        <span className={`review-chat-state ${ready ? "is-ready" : ""}`}>
          {connectionError ? "Learning API unavailable" :
            capabilities?.access_required && !accessCode.trim() ? "Owner access required" :
            ready ? "Ready" : "Model API key pending"}
        </span>
      </div>
      {selectedCard && (
        <div className="review-chat-context">
          Current expression: <strong>{selectedCard.chinese}</strong>
          <span aria-hidden="true">→</span> {selectedCard.english}
        </div>
      )}
      <div className="review-chat-messages" aria-live="polite">
        {messages.length ? messages.map((item, index) => (
          <div className={`review-chat-message is-${item.role}`} key={index}>
            <span>{item.role === "assistant" ? "Assistant" : "You"}</span>
            <p>{item.content}</p>
            {item.toolsUsed?.length ? (
              <div className="review-chat-tools">Used learning database</div>
            ) : null}
            {item.sources?.length ? (
              <div className="review-chat-sources">
                Cited from your learning history:
                {item.sources.map((source, sourceIndex) => (
                  <a href={source.url} target="_blank" rel="noopener noreferrer" key={sourceIndex}>
                    Source {sourceIndex + 1}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        )) : (
          <p className="review-chat-welcome">
            {connectionError ? "The learning API is unavailable." :
              ready ? "Ask a question, or select a card to discuss it." :
              capabilities?.access_required && !accessCode.trim() ? "Enter the owner access code beside the review heading to use the assistant." :
              "The chat interface is connected to the learning API. Add a model API key on the server to enable replies."}
          </p>
        )}
        {sending && <p className="review-chat-thinking">Thinking about your question…</p>}
      </div>
      <form className="review-chat-form" onSubmit={submitMessage}>
        <label className="sr-only" htmlFor="review-chat-input">Ask the AI assistant</label>
        <textarea
          id="review-chat-input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={ready ? "Ask anything…" : "Chat is available after the API key is configured"}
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
        <button type="submit" disabled={!ready || sending || !draft.trim()} aria-label="Send message">
          <ArrowUp size={19} />
        </button>
      </form>
      <p className="review-chat-error" role="alert">{error}</p>
    </section>
  );
}
