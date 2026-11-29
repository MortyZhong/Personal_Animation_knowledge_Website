import type { ReviewCard } from "./types";

export const apiBase = (
  import.meta.env.VITE_REVIEW_API_URL?.trim() || "/api"
).replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function authorization(accessCode: string): HeadersInit {
  return accessCode ? { Authorization: `Bearer ${accessCode}` } : {};
}

export async function readResponse(
  response: Response,
): Promise<Record<string, unknown>> {
  let value: unknown = null;
  try {
    value = await response.json();
  } catch {
    if (!response.ok) {
      throw new ApiError("The request failed.", response.status);
    }
    throw new Error("The server returned an invalid response.");
  }
  if (!value || typeof value !== "object") {
    if (!response.ok) {
      throw new ApiError("The request failed.", response.status);
    }
    throw new Error("The server returned an invalid response.");
  }
  const data = value as Record<string, unknown>;
  if (!response.ok) {
    throw new ApiError(
      typeof data.error === "string" ? data.error : "The request failed.",
      response.status,
    );
  }
  return data;
}

export function isReviewCard(value: unknown): value is ReviewCard {
  if (!value || typeof value !== "object") return false;
  const card = value as Record<string, unknown>;
  return (
    typeof card.id === "string" &&
    typeof card.chinese === "string" &&
    typeof card.english === "string" &&
    card.chinese.trim().length > 0 &&
    card.english.trim().length > 0
  );
}
