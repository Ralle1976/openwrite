/**
 * The grammar of a running header or footer: what one half may hold, which
 * braces are a token, and how a template turns into the text a page shows.
 */
import { bandChunks } from './bandChunks';
import type {
  BandRevision,
  HeaderFooterConfig,
  PageOrientation,
  PageSize,
} from '../types/document';

/** The most characters one half of a header or footer carries. */
export const MAX_HEADER_FOOTER_LENGTH = 200;

// Spaces around line breaks go with the break, so "a \n b" becomes "a b".
const BAND_LINE_BREAK_RE = /[ *\r\n\u2028\u2029]*[\r\n\u2028\u2029][ *\r\n\u2028\u2029]*/g;
// Every C0 and C1 control character, the tab among them, and the bidi controls
// that reorder a line: a band is one line of plain text.
const BAND_CONTROL_CHAR_RE = /[\u0000-\u001F\u007F-\u009F\u202A-\u202E]/g;

/** The value as one line of text, before its length is looked at. */
export function toBandLine(raw: string): string {
  return raw.replace(BAND_LINE_BREAK_RE, ' ').replace(BAND_CONTROL_CHAR_RE, '');
}

/**
 * Bring one half of a header or footer into the shape a band can show: one
 * line of at most 200 characters. Line breaks become single spaces, control
 * characters are dropped and a longer value is cut; nothing else changes.
 */
export function sanitizeBandTemplate(raw: string): string {
  const singleLine = toBandLine(raw);
  // Counted in characters, so the cut never splits one in two.
  const characters = Array.from(singleLine);
  return characters.length > MAX_HEADER_FOOTER_LENGTH
    ? characters.slice(0, MAX_HEADER_FOOTER_LENGTH).join('')
    : singleLine;
}

/** Whether a value is longer than a half may be, judged by the rules that cut it. */
export function isBandTemplateTooLong(raw: string): boolean {
  return Array.from(toBandLine(raw)).length > MAX_HEADER_FOOTER_LENGTH;
}

export interface HeaderFooterContext {
  title: string;
  fallbackTitle?: string;
  page: number;
  total: number;
  pageSize: PageSize;
  orientation: PageOrientation;
  date?: string;
  /** The author of the change-tracking session, shown by the `{author}` token. */
  author?: string;
}

/**
 * One part of a running header or footer.
 *
 * The page-dependent values stay apart from the literal text, so a format that
 * can show a live page number writes a field instead of a frozen "1 of 1". The
 * author stays apart for the same reason: it is written as a field that shows
 * the author the document names, and `name` is the text a reader shows until
 * it updates its fields.
 */
export type HeaderFooterSegment =
  | { kind: 'text'; text: string }
  | { kind: 'page' }
  | { kind: 'total' }
  | { kind: 'author'; name: string };

const HEADER_FOOTER_TOKEN_RE = /\{\{?(title|page|pages|total|size|date|author)\}\}?/gi;

/** The six canonical placeholders a band knows (`pages` aliases `total`). */
export type HeaderFooterToken = 'title' | 'page' | 'total' | 'size' | 'date' | 'author';

export interface HeaderFooterTokenMatch {
  start: number;
  end: number;
  token: HeaderFooterToken;
}

/** Every placeholder in a template, in order. Anything else in braces is text. */
export function findHeaderFooterTokens(template: string): HeaderFooterTokenMatch[] {
  const matches: HeaderFooterTokenMatch[] = [];
  for (const match of template.matchAll(HEADER_FOOTER_TOKEN_RE)) {
    const raw = match[0];
    // Reject mismatched braces like `{page}}` or `{{page}` so partial edits stay literal.
    if (raw.startsWith('{{') !== raw.endsWith('}}')) continue;
    const rawName = match[1].toLowerCase();
    const token: HeaderFooterToken = rawName === 'pages' ? 'total' : (rawName as HeaderFooterToken);
    matches.push({
      start: match.index ?? 0,
      end: (match.index ?? 0) + raw.length,
      token,
    });
  }
  return matches;
}

/**
 * The token that encloses a position in a template, or null. A position on a
 * token's edge does not count as inside it.
 */
export function headerFooterTokenAt(
  template: string,
  index: number,
): HeaderFooterTokenMatch | null {
  return (
    findHeaderFooterTokens(template).find((token) => index > token.start && index < token.end) ??
    null
  );
}

/**
 * What a token shows on a page. Title, size, date and author are the same on
 * every page; an author that is not set shows nothing.
 */
export function headerFooterTokenText(
  token: HeaderFooterToken,
  context: HeaderFooterContext,
): string {
  if (token === 'page') return String(context.page);
  if (token === 'total') return String(context.total);
  if (token === 'title') return context.title.trim() || context.fallbackTitle || 'Untitled Document';
  if (token === 'size') {
    return context.orientation === 'landscape' ? `${context.pageSize} Landscape` : context.pageSize;
  }
  if (token === 'author') return context.author ?? '';
  return context.date ?? new Date().toISOString().slice(0, 10);
}

/** Format a header/footer template string with dynamic page tokens. */
export function formatHeaderFooterText(template: string, context: HeaderFooterContext): string {
  // Walked once, like every format writer, so a token pattern inside the title
  // is written as text and not taken for a placeholder.
  let text = '';
  let lastIndex = 0;

  for (const { start, end, token } of findHeaderFooterTokens(template)) {
    text += template.slice(lastIndex, start) + headerFooterTokenText(token, context);
    lastIndex = end;
  }

  return text + template.slice(lastIndex);
}

/**
 * Split a header or footer template into literal text and the parts that
 * depend on the page. The values that are fixed for the whole document (title,
 * size, date) are resolved right away; the author stays a part of its own.
 */
export function splitHeaderFooterTemplate(
  template: string,
  context: HeaderFooterContext,
  revisions?: BandRevision[],
): HeaderFooterSegment[] {
  // The resolved band shows every change accepted: text a deletion keeps is
  // stripped first, so the walk sees only the text that stays.
  const resolved = stripBandDeletions(template, revisions);
  const segments: HeaderFooterSegment[] = [];

  const pushText = (text: string) => {
    if (!text) return;
    const last = segments[segments.length - 1];
    // Neighbouring text stays one segment, so a format writer emits one run.
    if (last && last.kind === 'text') {
      last.text += text;
      return;
    }
    segments.push({ kind: 'text', text });
  };

  let lastIndex = 0;

  for (const { start, end, token } of findHeaderFooterTokens(resolved)) {
    pushText(resolved.slice(lastIndex, start));

    if (token === 'page') {
      segments.push({ kind: 'page' });
    } else if (token === 'total') {
      segments.push({ kind: 'total' });
    } else if (token === 'author') {
      // A field even for an author that is not set: the token stays a token,
      // and the band shows nothing instead of literal braces.
      segments.push({ kind: 'author', name: context.author ?? '' });
    } else {
      pushText(headerFooterTokenText(token, context));
    }
    lastIndex = end;
  }

  pushText(resolved.slice(lastIndex));
  return segments;
}

/**
 * The text of a template with every deletion taken out — what a band shows
 * once its changes are accepted. Insertions stay, they are text the line
 * carries already. A template without records comes back unchanged.
 */
export function stripBandDeletions(template: string, revisions?: BandRevision[]): string {
  if (!revisions?.length) return template;
  let out = '';
  for (const chunk of bandChunks(template, revisions)) {
    if (chunk.kind !== 'deletion') out += chunk.text;
  }
  return out;
}

/** Resolve left/right header or footer strings, returning null if disabled. */
export function resolveHeaderFooter(
  config: HeaderFooterConfig,
  context: HeaderFooterContext,
): { left: string; right: string } | null {
  if (!config.enabled) return null;
  return {
    left: formatHeaderFooterText(stripBandDeletions(config.left, config.revisions?.left), context),
    right: formatHeaderFooterText(stripBandDeletions(config.right, config.revisions?.right), context),
  };
}

/**
 * Resolve the header or the footer into the parts a format writer needs, returning
 * null if the band is switched off.
 */
export function resolveHeaderFooterSegments(
  config: HeaderFooterConfig,
  context: HeaderFooterContext,
): { left: HeaderFooterSegment[]; right: HeaderFooterSegment[] } | null {
  if (!config.enabled) return null;
  return {
    left: splitHeaderFooterTemplate(config.left, context, config.revisions?.left),
    right: splitHeaderFooterTemplate(config.right, context, config.revisions?.right),
  };
}
