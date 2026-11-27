/**
 * Checklist item titles are plain text. Member mentions inside them are stored
 * as tokens: `@[Display Name](memberPublicId)`.
 */
const CHECKLIST_MENTION_PATTERN =
  /@\[([^\]\n]{1,100})\]\(([A-Za-z0-9_-]{12})\)/g;

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Builds the stored token for a mention. */
export function checklistMentionToken(id: string, label: string): string {
  const safeLabel = label.replace(/[[\]\n]/g, "").trim() || id;
  return `@[${safeLabel}](${id})`;
}

/** Returns the unique member public IDs mentioned in a checklist title. */
export function parseChecklistMentions(text: string): string[] {
  if (!text) return [];
  const ids = Array.from(text.matchAll(CHECKLIST_MENTION_PATTERN)).map(
    (match) => match[2] ?? "",
  );
  return Array.from(new Set(ids.filter(Boolean)));
}

/** Replaces mention tokens with "@Display Name" for plain-text display. */
export function formatChecklistMentions(text: string): string {
  if (!text) return text;
  return text.replace(
    CHECKLIST_MENTION_PATTERN,
    (_match, label: string) => `@${label}`,
  );
}

/**
 * Converts a checklist title to HTML where mention tokens become mention spans
 * (the format used by the rich-text editor and mention notifications).
 */
export function checklistTextToHtml(text: string): string {
  if (!text) return "";
  let html = "";
  let lastIndex = 0;
  for (const match of text.matchAll(CHECKLIST_MENTION_PATTERN)) {
    const [token, label = "", id = ""] = match;
    const start = match.index;
    html += escapeHtml(text.slice(lastIndex, start));
    html += `<span data-type="mention" data-id="${escapeHtml(id)}" data-label="${escapeHtml(label)}">@${escapeHtml(label)}</span>`;
    lastIndex = start + token.length;
  }
  html += escapeHtml(text.slice(lastIndex));
  return html;
}
