import { useState, type FormEvent } from "react";
import { KeyRound, Lock, ShieldCheck } from "lucide-react";
import { ApiError, apiBase, readResponse } from "./api";
import type { Capabilities } from "./types";

const INVALID_TOKEN_MESSAGE = "密码/token错误，更新只能由owner进行";

export function ReviewOwnerAuth({
  capabilities,
  onAuthenticatedChange,
  refreshCapabilities,
}: {
  capabilities: Capabilities | null;
  onAuthenticatedChange: (authenticated: boolean) => void;
  refreshCapabilities: () => Promise<void>;
}) {
  const [accessCode, setAccessCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  if (!capabilities?.access_required) return null;

  const authenticated = Boolean(capabilities.authenticated);
  const ttl = capabilities.session_ttl_seconds ?? 7200;
  const sessionLabel =
    ttl % 3600 === 0 ? `${ttl / 3600}h session` : `${Math.ceil(ttl / 60)}m session`;

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !accessCode.trim()) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`${apiBase}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_code: accessCode }),
      });
      const data = await readResponse(response);
      if (data.authenticated !== true) {
        throw new Error("Owner access could not be verified.");
      }
      setAccessCode("");
      onAuthenticatedChange(true);
      void refreshCapabilities();
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 403
          ? INVALID_TOKEN_MESSAGE
          : cause instanceof Error
            ? cause.message
            : "Owner access could not be verified.",
      );
    } finally {
      setPending(false);
    }
  }

  async function logout() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`${apiBase}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
      await readResponse(response);
      onAuthenticatedChange(false);
      void refreshCapabilities();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not lock Owner Access.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="review-owner-auth" aria-label="Owner Access">
      {authenticated ? (
        <div className="review-owner-verified">
          <ShieldCheck size={19} aria-hidden="true" />
          <div>
            <strong>Owner verified</strong>
            <span>{sessionLabel}</span>
          </div>
          <button type="button" onClick={() => void logout()} disabled={pending}>
            <Lock size={14} aria-hidden="true" />
            Lock
          </button>
        </div>
      ) : (
        <>
          <div className="review-owner-heading">
            <KeyRound size={17} aria-hidden="true" />
            <strong>Owner Access</strong>
          </div>
          <form onSubmit={login}>
            <label className="sr-only" htmlFor="review-owner-access-code">
              Owner access code
            </label>
            <input
              id="review-owner-access-code"
              type="password"
              value={accessCode}
              onChange={(event) => {
                setAccessCode(event.target.value);
                setError("");
              }}
              placeholder="Access code"
              autoComplete="off"
              disabled={pending}
            />
            <button type="submit" disabled={pending || !accessCode.trim()}>
              Verify
            </button>
          </form>
        </>
      )}
      <p className="review-owner-error" role="alert">
        {error}
      </p>
    </div>
  );
}
