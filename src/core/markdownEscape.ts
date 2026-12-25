/**
 * Plain text as Markdown writes it.
 *
 * A text the writer typed must come back as the same text when the file is
 * read again, so every character that would start a formatting of its own is
 * escaped. The importer reads the escapes back; nothing here decides what a
 * document means.
 */

/** The characters that would turn plain text into Markdown formatting. */
const INLINE_MARKDOWN = /[\\`*_[\]~<]/g;

/** Escape the inline syntax characters of a text. */
function escapeInlineMarkdown(text: string): string {
  return text.replace(INLINE_MARKDOWN, (char) => `\\${char}`);
}

/** Escape the marker a line opens a block of its own with. */
function escapeBlockMarkdown(line: string): string {
  return line
    .replace(/^(\s*)(#{1,6})(?=\s|$)/, '$1\\$2')
    .replace(/^(\s*)>/, '$1\\>')
    .replace(/^(\s*)([-+])(?=\s|$)/, '$1\\$2')
    .replace(/^(\s*)(\d+)([.)])(?=\s|$)/, '$1$2\\$3')
    .replace(/^(\s*)(-{3,})(?=\s|$)/, '$1\\$2');
}

/**
 * Plain text as Markdown writes it: the syntax characters are escaped, so a
 * re-import reads the text the writer typed. `lineStart` tells whether the
 * text opens a line — behind a hard break as well as at the start of a block.
 */
export function escapeMarkdownText(text: string, lineStart: boolean): string {
  return text
    .split('\n')
    .map((line, index) => {
      const escaped = escapeInlineMarkdown(line);
      return lineStart || index > 0 ? escapeBlockMarkdown(escaped) : escaped;
    })
    .join('\n');
}

/** A title that needs the quotes of a YAML scalar. */
function needsQuotes(title: string): boolean {
  return /^["']|["']$|[:#]/.test(title);
}

/** The document title as a YAML front matter block, or null when there is none. */
export function frontMatterOf(title: string | undefined): string | null {
  const clean = (title ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  const value = needsQuotes(clean)
    ? `"${clean.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
    : clean;
  return `---\ntitle: ${value}\n---`;
}

/** The block between two rules at the start of a text. */
const FRONT_MATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
/** A `key:` or `key: value` line, the key plain or quoted. */
const KEY_LINE_RE = /^(?:"[^"]*"|'[^']*'|[^-\s"'#?&*!|>%@`,[\]{}][^:]*):(?:\s|$)/;

/**
 * Whether a block between two rules is front matter.
 *
 * A rule is a thematic break too, and what stands between two of them belongs
 * to the document: the block is front matter only when every line is a
 * `key: value` pair, a comment, or — after a key — an indented continuation,
 * and it holds at least one key.
 */
function isFrontMatter(block: string): boolean {
  let keys = 0;
  for (const line of block.split(/\r?\n/)) {
    // A blank line or a comment says nothing either way, wherever it stands.
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (KEY_LINE_RE.test(line)) {
      keys += 1;
    } else if (keys === 0 || !/^\s/.test(line)) {
      return false;
    }
  }
  return keys > 0;
}

/** The front matter of a Markdown text, with the title it carries. */
export function readFrontMatter(markdown: string): { body: string; frontmatterTitle?: string } {
  const match = markdown.match(FRONT_MATTER_RE);
  const fm = match?.[1] ?? '';
  if (!match || !isFrontMatter(fm)) return { body: markdown };
  const titleMatch = fm.match(/^(?:title|["']title["']):\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|(.+?))\s*$/m);
  const quoted = titleMatch?.[1] ?? titleMatch?.[2];
  const title = quoted !== undefined ? quoted.replace(/\\(["\\])/g, '$1') : titleMatch?.[3];
  return {
    body: markdown.slice(match[0].length),
    ...(title ? { frontmatterTitle: title.trim() } : {}),
  };
}
