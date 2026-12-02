import { useEffect, useState, type FormEvent } from "react";
import { ArrowUp, Link2, RefreshCw } from "lucide-react";
import { ApiError, apiBase, authorization, readResponse } from "./api";
import type { Capabilities, ImportJob } from "./types";

const MAX_CONSECUTIVE_POLL_ERRORS = 5;
const MAX_POLL_DURATION_MS = 5 * 60 * 1000;
const INVALID_TOKEN_MESSAGE = "密码/token错误，更新只能由owner进行";
const IMPORT_FALLBACK_STATUS =
  "Importing new messages and refreshing learning history and review cards…";
const IMPORT_STAGE_STATUS: Record<string, string> = {
  fetching_share: "Fetching the shared conversation…",
  parsing_messages: "Parsing messages from the share…",
  updating_knowledge: "Updating learning history…",
  updating_cards: "Updating review cards…",
};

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
  const canImport = Boolean(
    capabilities?.import_ready &&
      (!capabilities.access_required || accessCode.trim()),
  );

  useEffect(() => {
    if (!jobId) return;
    let stopped = false;
    let timer = 0;
    let consecutiveErrors = 0;
    const startedAt = Date.now();
    let activeController: AbortController | null = null;

    const poll = async () => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      try {
        const response = await fetch(`${apiBase}/import-share/${jobId}`, {
          cache: "no-store",
          headers: authorization(accessCode),
          signal: controller.signal,
        });
        const job = (await readResponse(response)) as unknown as ImportJob;
        if (stopped) return;
        consecutiveErrors = 0;
        if (job.state === "complete") {
          setStatus(
            `Share checked: ${job.messages_in_share} messages, ${job.new_messages} newly imported. Learning history has ${job.knowledge_items} merged entries and ${job.review_cards} review cards.`,
          );
          setJobId("");
          setShareUrl("");
          return;
        }
        if (job.state === "failed") {
          setStatus(job.error || "The import failed.");
          setJobId("");
          return;
        }
        if (job.state === "running") {
          setStatus(IMPORT_STAGE_STATUS[job.stage ?? ""] ?? IMPORT_FALLBACK_STATUS);
        }
      } catch (cause) {
        if (
          stopped ||
          (cause instanceof DOMException && cause.name === "AbortError")
        ) {
          return;
        }
        if (
          cause instanceof ApiError &&
          (cause.status === 404 ||
            cause.status === 403 ||
            cause.status === 400)
        ) {
          if (cause.status === 404) {
            setStatus(
              "This import job is no longer available (the API may have restarted). Paste the share link to try again.",
            );
          } else if (cause.status === 403) {
            setStatus(INVALID_TOKEN_MESSAGE);
          } else {
            setStatus(cause.message || "The import could not be checked.");
          }
          setJobId("");
          return;
        }
        consecutiveErrors += 1;
        if (consecutiveErrors >= MAX_CONSECUTIVE_POLL_ERRORS) {
          setStatus(
            "Lost connection while checking import progress. You can safely retry submitting the share link.",
          );
          setJobId("");
          return;
        }
        setStatus("Checking import progress…");
      }
      if (Date.now() - startedAt >= MAX_POLL_DURATION_MS) {
        setStatus(
          "Import timed out while waiting for a result. You can safely retry submitting the share link.",
        );
        setJobId("");
        return;
      }
      timer = window.setTimeout(poll, 2000);
    };

    timer = window.setTimeout(poll, 1000);
    return () => {
      stopped = true;
      activeController?.abort();
      window.clearTimeout(timer);
    };
  }, [jobId, accessCode]);

  async function submitShare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (jobId) return;
    try {
      const parsed = new URL(shareUrl.trim());
      if (
        parsed.protocol !== "https:" ||
        parsed.hostname !== "chatgpt.com" ||
        !/^\/share\/[0-9a-f-]+\/?$/i.test(parsed.pathname)
      ) {
        throw new Error("Paste a public https://chatgpt.com/share/... link.");
      }
      setStatus("Starting import…");
      const response = await fetch(`${apiBase}/import-share`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authorization(accessCode),
        },
        body: JSON.stringify({ url: shareUrl.trim() }),
      });
      const data = await readResponse(response);
      if (typeof data.job_id !== "string") {
        throw new Error("The server did not start the import.");
      }
      setJobId(data.job_id);
      setStatus(IMPORT_FALLBACK_STATUS);
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setStatus(INVALID_TOKEN_MESSAGE);
      } else {
        setStatus(
          error instanceof Error ? error.message : "The import could not start.",
        );
      }
    }
  }

  return (
    <div className="review-share">
      <div className="review-share-copy">
        <Link2 size={16} aria-hidden="true" />
        <p>
          Have an updated ChatGPT share link? Paste it here to update your
          learning history and review cards.
        </p>
      </div>
      <form onSubmit={submitShare}>
        <label className="sr-only" htmlFor="review-share-url">
          ChatGPT share link
        </label>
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
          {jobId ? (
            <RefreshCw size={14} className="is-spinning" />
          ) : (
            <ArrowUp size={14} />
          )}
          {jobId ? "Updating" : "Update"}
        </button>
      </form>
      {capabilities?.access_required && (
        <>
          <label className="sr-only" htmlFor="review-access-code">
            Owner access code
          </label>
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
        {status ||
          (connectionError
            ? "The learning API is unavailable."
            : capabilities && !capabilities.import_ready
              ? "Share imports need an owner-enabled backend."
              : "")}
      </p>
    </div>
  );
}
