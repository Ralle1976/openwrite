/**
 * Reads an HTML string the way the HTML tokenizer does.
 *
 * A regex over tags reads a tag until the next `>`. The tokenizer ends it at
 * the first `>` outside a quoted value, reads the body of `<style>` or
 * `<textarea>` as text, and closes comments earlier than a quote scan expects.
 * Where the two disagree, the regex is wrong about what is markup — and a
 * sanitizer that trusts it emits what it never looked at.
 *
 * `tokenizeHtml` yields one token per construct. It also consumes the two
 * constructs a token-level policy cannot judge: raw-text elements (with their
 * body) and foreign subtrees (`<svg>`, `<math>`), whose content tokenizes by
 * other rules.
 *
 * Text and attribute values arrive as written, entities included. Deciding
 * what a value means is the consumer's job.
 */

import {
  EXCLAMATION,
  GREATER,
  QUESTION,
  SLASH,
  isAsciiAlpha,
  readRawText,
  readTag,
  skipBogusComment,
  skipComment,
  skipForeignContent,
  type HtmlAttribute,
} from './htmlTagReader';

export type HtmlToken =
  | { kind: 'text'; raw: string }
  | { kind: 'startTag'; name: string; attrs: HtmlAttribute[]; selfClosing: boolean }
  | { kind: 'endTag'; name: string }
  /** A raw-text element from its start tag to its end: `<script>`, `<style>`, `<title>`, … */
  | { kind: 'raw'; name: string; raw: string }
  /** A foreign subtree from its root to its end: `<svg>`, `<math>`. */
  | { kind: 'foreign'; name: string };

/** Elements whose body the tokenizer reads as text, not as markup. */
export const RAW_TEXT_ELEMENTS = new Set([
  'script',
  'style',
  'textarea',
  'title',
  'xmp',
  'iframe',
  'noembed',
  'noframes',
  'noscript',
  'plaintext',
]);

const FOREIGN_ROOTS = new Set(['svg', 'math']);

export function* tokenizeHtml(html: string): Generator<HtmlToken> {
  // The tokenizer's input preprocessing: a NULL character becomes U+FFFD.
  const source = html.replace(/\0/g, '\ufffd');
  const length = source.length;
  let i = 0;

  while (i < length) {
    const start = source.indexOf('<', i);
    if (start === -1) break;
    if (start > i) yield { kind: 'text', raw: source.slice(i, start) };
    const after = start + 1;
    // charCodeAt answers NaN past the end of the input, which no comparison below accepts.
    const first = source.charCodeAt(after);

    if (first === EXCLAMATION) {
      i = source.startsWith('<!--', start) ? skipComment(source, start) : skipBogusComment(source, after);
    } else if (first === QUESTION) {
      i = skipBogusComment(source, after);
    } else if (first === SLASH) {
      if (isAsciiAlpha(source.charCodeAt(after + 1))) {
        const tag = readTag(source, after + 1);
        if (!tag) return;
        i = tag.end;
        yield { kind: 'endTag', name: tag.name };
      } else {
        // `</>` is nothing at all.
        i = source.charCodeAt(after + 1) === GREATER ? after + 2 : skipBogusComment(source, after + 1);
      }
    } else if (isAsciiAlpha(first)) {
      const tag = readTag(source, after);
      if (!tag) return;
      i = tag.end;
      const { name } = tag;
      if (FOREIGN_ROOTS.has(name)) {
        if (!tag.selfClosing) i = skipForeignContent(source, i, name);
        yield { kind: 'foreign', name };
      } else if (RAW_TEXT_ELEMENTS.has(name)) {
        // A self-closing mark is not acknowledged for an HTML element: `<style/>` still opens one.
        const body = name === 'plaintext' ? { raw: source.slice(i), end: length } : readRawText(source, i, name);
        i = body.end;
        yield { kind: 'raw', name, raw: body.raw };
      } else {
        yield { kind: 'startTag', name, attrs: tag.attrs, selfClosing: tag.selfClosing };
      }
    } else {
      // A `<` that opens nothing is a character.
      yield { kind: 'text', raw: '<' };
      i = after;
    }
  }

  if (i < length) yield { kind: 'text', raw: source.slice(i) };
}
