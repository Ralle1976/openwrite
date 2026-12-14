/** Escape HTML special characters in text and attribute values. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CHANGE_RE = /<(ins|del)\b[^>]*>([\s\S]*?)<\/\1>/gi;

/**
 * Whether the HTML carries a tracked change whose text is whitespace only.
 *
 * A deleted space is a change like any other, but the parser collapses a
 * whitespace-only text node away — at the start of a block and behind a text
 * that ends with a space — and the change would be lost on the way into the
 * editor. The import of such a document therefore keeps its whitespace.
 */
export function hasWhitespaceOnlyChange(html: string): boolean {
  for (const match of html.matchAll(CHANGE_RE)) {
    const text = match[2].replace(/<[^>]*>/g, '');
    if (text.length > 0 && text.trim().length === 0) return true;
  }
  return false;
}
