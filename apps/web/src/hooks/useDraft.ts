import { useCallback, useState } from "react";

const STORAGE_PREFIX = "kan_draft:";
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

interface StoredDraft {
  value: string;
  updatedAt: number;
}

/** Editor output that contains no actual text (e.g. "<p></p>"). */
export const isEmptyDraft = (value: string) =>
  value.replace(/<[^>]*>|&nbsp;|\s/g, "").length === 0 &&
  !value.includes("data-type=");

export const readDraft = (key: string, now = Date.now()): string => {
  if (typeof window === "undefined") return "";
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return "";
    const draft = JSON.parse(raw) as Partial<StoredDraft>;
    if (
      typeof draft.value !== "string" ||
      typeof draft.updatedAt !== "number" ||
      now - draft.updatedAt > MAX_AGE_MS
    ) {
      window.localStorage.removeItem(STORAGE_PREFIX + key);
      return "";
    }
    return draft.value;
  } catch {
    return "";
  }
};

export const writeDraft = (key: string, value: string) => {
  if (typeof window === "undefined") return;
  try {
    if (isEmptyDraft(value)) {
      window.localStorage.removeItem(STORAGE_PREFIX + key);
      return;
    }
    const draft: StoredDraft = { value, updatedAt: Date.now() };
    window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(draft));
  } catch {
    // Storage may be full or disabled; drafts are best-effort
  }
};

/**
 * Keeps unsent text (e.g. a comment) in localStorage so it survives
 * navigating away and coming back.
 */
export function useDraft(key: string) {
  const [initialValue] = useState(() => readDraft(key));

  const save = useCallback((value: string) => writeDraft(key, value), [key]);
  const clear = useCallback(() => writeDraft(key, ""), [key]);

  return { initialValue, save, clear };
}
