import { useCallback, useEffect, useRef, useState } from "react";
import { apiBase, readResponse } from "./api";
import type { Capabilities } from "./types";

const BACKOFF_MS = [3000, 6000, 12000, 30000] as const;
const FOCUS_THROTTLE_MS = 1500;

export function useLearningCapabilities() {
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [connectionError, setConnectionError] = useState(false);
  const activeController = useRef<AbortController | null>(null);
  const lastCheckAt = useRef(0);

  const refreshCapabilities = useCallback(async () => {
    activeController.current?.abort();
    const controller = new AbortController();
    activeController.current = controller;
    lastCheckAt.current = Date.now();
    try {
      const response = await fetch(`${apiBase}/capabilities`, {
        cache: "no-store",
        credentials: "include",
        signal: controller.signal,
      });
      const data = await readResponse(response);
      if (
        typeof data.chat_ready !== "boolean" ||
        typeof data.access_required !== "boolean" ||
        typeof data.import_ready !== "boolean"
      ) {
        throw new Error("Invalid capabilities");
      }
      if (activeController.current === controller) {
        setCapabilities(data as unknown as Capabilities);
        setConnectionError(false);
      }
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      if (activeController.current === controller) {
        setConnectionError(true);
      }
    } finally {
      if (activeController.current === controller) {
        activeController.current = null;
      }
    }
  }, []);

  const setAuthenticated = useCallback((authenticated: boolean) => {
    activeController.current?.abort();
    activeController.current = null;
    setCapabilities((current) =>
      current ? { ...current, authenticated } : current,
    );
  }, []);

  useEffect(() => {
    void refreshCapabilities();
    return () => activeController.current?.abort();
  }, [refreshCapabilities]);

  const needsRecovery =
    connectionError ||
    !capabilities ||
    !capabilities.chat_ready ||
    !capabilities.import_ready;

  useEffect(() => {
    if (!needsRecovery) return;
    let cancelled = false;
    let timer = 0;
    let attempt = 0;

    const scheduleNext = () => {
      window.clearTimeout(timer);
      if (cancelled || document.visibilityState !== "visible") return;
      const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
      timer = window.setTimeout(() => {
        attempt += 1;
        void refreshCapabilities().finally(scheduleNext);
      }, delay);
    };

    const handleResume = () => {
      if (cancelled || document.visibilityState !== "visible") return;
      attempt = 0;
      window.clearTimeout(timer);
      if (Date.now() - lastCheckAt.current >= FOCUS_THROTTLE_MS) {
        void refreshCapabilities().finally(scheduleNext);
      } else {
        scheduleNext();
      }
    };

    scheduleNext();
    window.addEventListener("focus", handleResume);
    window.addEventListener("online", handleResume);
    document.addEventListener("visibilitychange", handleResume);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("focus", handleResume);
      window.removeEventListener("online", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
    };
  }, [needsRecovery, refreshCapabilities]);

  return { capabilities, connectionError, refreshCapabilities, setAuthenticated };
}
