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
  return (
    /^[-?:,[\]{}#&*!|>'"%@`~]/.test(title) ||
    /["':]$/.test(title) ||
    /[:#]/.test(title) ||
    /^(?:true|false|yes|no|on|off|null)$/i.test(title)
  );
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

const YAML_KEY_LINE_RE =
  /^(?:[A-Za-z_][A-Za-z0-9_.-]*|"(?:[^"\\]|\\.)+"|'[^']+')\s*:(?:\s.*|$)/;

/** A YAML mapping key whose value begins on subsequent block lines (e.g. `tags:` or `tags: &ref # note`). */
const YAML_BLOCK_KEY_LINE_RE =
  /^(?:[A-Za-z_][A-Za-z0-9_.-]*|"(?:[^"\\]|\\.)+"|'[^']+')\s*:(?:\s*(?:[&!][^\s#]+\s*)*(?:#.*)?)$/;

/** A flush-left YAML 1.2 block-sequence item (`- value` or bare `-`), excluding `---` / `--`. */
const YAML_FLUSH_SEQUENCE_ITEM_RE = /^-(?:[ \t].*)?$/;

/**
 * Whether the lines between two `---` delimiters form a YAML front matter
 * mapping rather than Markdown content after a leading thematic break (`---`).
 *
 * A thematic break followed by a blank line (`---\n\n...`) or by Markdown
 * paragraphs/headings (`---\nIntro paragraph\n---`) is never YAML front matter.
 * Valid YAML 1.2 front matter permits both indented continuation lines and
 * zero-indented block-sequence items (`tags:\n- alpha\n- beta`) under a block key.
 */
function isYamlFrontMatter(block: string): boolean {
  const lines = block.split(/\r?\n/);
  if (lines.length === 0 || /^\s*$/.test(lines[0] ?? '')) return false;

  let sawKey = false;
  let allowFlushSequence = false;
  for (const line of lines) {
    if (/^\s*$/.test(line) || /^\s*#/.test(line)) continue;
    if (YAML_KEY_LINE_RE.test(line)) {
      sawKey = true;
      allowFlushSequence = YAML_BLOCK_KEY_LINE_RE.test(line);
      continue;
    }
    if (sawKey && /^[ \t]+\S/.test(line)) {
      continue;
    }
    if (allowFlushSequence && YAML_FLUSH_SEQUENCE_ITEM_RE.test(line)) {
      continue;
    }
    return false;
  }
  return sawKey;
}

/** The front matter of a Markdown text, with the title it carries. */
export function readFrontMatter(markdown: string): { body: string; frontmatterTitle?: string } {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { body: markdown };
  const fm = match[1] ?? '';
  if (!isYamlFrontMatter(fm)) return { body: markdown };
  const titleMatch = fm.match(/^title:\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|(.+?))\s*$/m);
  const quoted = titleMatch?.[1] ?? titleMatch?.[2];
  const title = quoted !== undefined ? quoted.replace(/\\(["\\])/g, '$1') : titleMatch?.[3];
  return {
    body: markdown.slice(match[0].length),
    ...(title ? { frontmatterTitle: title.trim() } : {}),
  };
}
