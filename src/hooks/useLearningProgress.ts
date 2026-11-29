import { useEffect, useState } from "react";
import { domainIds, nodeById } from "../data";

const storageKey = "my-learning-map-v1";

export interface LearningProgress {
  learned: string[];
  recent: string[];
}

function loadProgress(): LearningProgress {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    const valid = (value: unknown) =>
      Array.isArray(value)
        ? value.filter(
            (id): id is string => typeof id === "string" && nodeById.has(id),
          )
        : [];
    if (saved && typeof saved === "object") {
      return {
        learned: valid((saved as Record<string, unknown>).learned),
        recent: valid((saved as Record<string, unknown>).recent).slice(0, 4),
      };
    }
  } catch {
    /* Storage is optional in private or restricted browsers. */
  }
  return { learned: [], recent: [] };
}

export function useLearningProgress() {
  const [progress, setProgress] = useState<LearningProgress>(loadProgress);
  const [storageUnavailable, setStorageUnavailable] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(progress));
    } catch {
      setStorageUnavailable(true);
    }
  }, [progress]);

  const learnedTopics = progress.learned.filter(
    (id) => !domainIds.has(id),
  ).length;

  function recordVisit(id: string) {
    setProgress((previous) => ({
      ...previous,
      recent: [id, ...previous.recent.filter((item) => item !== id)].slice(
        0,
        4,
      ),
    }));
  }

  function toggleLearned(id: string) {
    setProgress((previous) => ({
      ...previous,
      learned: previous.learned.includes(id)
        ? previous.learned.filter((item) => item !== id)
        : [...previous.learned, id],
    }));
  }

  return {
    progress,
    learnedTopics,
    storageUnavailable,
    recordVisit,
    toggleLearned,
  };
}
