import { RAW_TEXT_ELEMENTS, tokenizeHtml } from './htmlScanner';
import type { HtmlAttribute } from './htmlTagReader';
import {
  ATTRIBUTE_NAME_RE,
  DROPPED_ATTRIBUTES,
  FOREIGN_ROOTS,
  LOADING_CSS,
  TAG_NAME_RE,
  TEXT_BODIES,
  UNWRAPPED_TAGS,
  URL_ATTRIBUTES,
  VOID_ELEMENTS,
} from './htmlPolicy';
import { normalizeTaskListsForTipTap } from './taskLists';

/** Named entities that can hide a URL scheme (e.g. `&#106;avascript:` or `&colon;`). */
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  tab: '\t',
  newline: '\n',
  colon: ':',
  sol: '/',
  mdash: '\u2014',
  ndash: '\u2013',
  hellip: '\u2026',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201C',
  rdquo: '\u201D',
  laquo: '\u00AB',
  raquo: '\u00BB',
  bull: '\u2022',
  middot: '\u00B7',
  copy: '\u00A9',
  reg: '\u00AE',
  trade: '\u2122',
  euro: '\u20AC',
  pound: '\u00A3',
  yen: '\u00A5',
  sect: '\u00A7',
  deg: '\u00B0',
  plusmn: '\u00B1',
  times: '\u00D7',
  divide: '\u00F7',
  Auml: '\u00C4',
  Ouml: '\u00D6',
  Uuml: '\u00DC',
  auml: '\u00E4',
  ouml: '\u00F6',
  uuml: '\u00FC',
  szlig: '\u00DF',
};

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|gif|webp|bmp|avif);base64,[a-z0-9+/=]+$/i;

/** MIME types accepted by image file inputs, matching `SAFE_DATA_IMAGE_RE`. */
export const SAFE_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif';

/** File extensions treated as image drops so unsupported formats get a visible rejection. */
export const IMAGE_DROP_EXTENSION_RE = /\.(png|jpe?g|webp|gif|bmp|avif|svg|heic|heif|tiff?|ico)$/i;

const ESCAPED_CHARACTERS: Record<string, string> = { '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' };

/** A character reference beyond the ones `decodeHtmlEntities` knows, such as `&lpar;`. */
const UNKNOWN_ENTITY = /&(?:#|[a-zA-Z])/;

/** Decode HTML entities with code-point bounds, mirroring browser attribute decoding. */
export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]*);/g, (match, ent: string) => {
    if (ent.startsWith('#x') || ent.startsWith('#X')) {
      const code = Number.parseInt(ent.slice(2), 16);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return match;
      if (code >= 0xd800 && code <= 0xdfff) return match;
      return String.fromCodePoint(code);
    }
    if (ent.startsWith('#')) {
      const code = Number.parseInt(ent.slice(1), 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return match;
      if (code >= 0xd800 && code <= 0xdfff) return match;
      return String.fromCodePoint(code);
    }
    return NAMED_ENTITIES[ent] ?? NAMED_ENTITIES[ent.toLowerCase()] ?? match;
  });
}

/** Characters browsers ignore while resolving a URL scheme (control chars, spaces, BOM). */
function compactForSchemeCheck(value: string): string {
  return value.replace(
    /[\u0000-\u0020\u007f-\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/g,
    '',
  );
}

/**
 * Detect a URL that would execute code or hijack navigation once control
 * characters are stripped. Relative URLs stay allowed. The value is decoded already.
 */
function isUnsafeScheme(value: string, allowDataImage: boolean): boolean {
  const compact = compactForSchemeCheck(value).toLowerCase();
  if (!compact) return false;
  if (compact.startsWith('#') || compact.startsWith('/') || compact.startsWith('?')) return false;
  const schemeMatch = /^([a-z][a-z0-9+.-]*):/.exec(compact);
  if (!schemeMatch) return false;
  const scheme = schemeMatch[1];
  if (scheme === 'data') {
    return !(allowDataImage && SAFE_DATA_IMAGE_RE.test(compact));
  }
  return !['http', 'https', 'mailto', 'tel'].includes(scheme);
}

/** Same test for a URL as written in HTML. */
export function hasUnsafeScheme(rawValue: string, allowDataImage = false): boolean {
  return isUnsafeScheme(decodeHtmlEntities(rawValue), allowDataImage);
}

export function isSafeDataImage(value: string): boolean {
  return SAFE_DATA_IMAGE_RE.test(value.trim());
}

/**
 * A CSS escape is a backslash and up to six hex digits, or a backslash before
 * any other character: `\75\72\6c` reads as `url`.
 */
function decodeCssEscapes(value: string): string {
  return value.replace(
    /\\(?:([0-9a-f]{1,6})(?:\r\n|[\t\n\f\r ])?|(\r\n|[\n\r\f])|(.))/gis,
    (_match, hex: string | undefined, newline: string | undefined, char: string | undefined) => {
      if (hex === undefined) return newline === undefined ? (char ?? '') : '';
      const code = Number.parseInt(hex, 16);
      return code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)
        ? '\ufffd'
        : String.fromCodePoint(code);
    },
  );
}

function isUrlAllowed(tag: string, attr: string, value: string): boolean {
  if (attr === 'src' || attr === 'srcset') {
    // Only an image may load a source: every other element that has one is dropped or unwrapped.
    if (tag !== 'img') return false;
    const candidates = attr === 'srcset' ? value.split(',') : [value];
    return candidates.every((candidate) => !isUnsafeScheme(candidate.trim().split(/\s+/)[0] ?? '', true));
  }
  return !isUnsafeScheme(value, false);
}

/** Re-encodes a value for a double-quoted attribute, so the browser reads back exactly what was checked. */
const escapeValue = (value: string) => value.replace(/[&"<>]/g, (char) => ESCAPED_CHARACTERS[char]);
const escapeVerbatim = (value: string) => value.replace(/["<>]/g, (char) => ESCAPED_CHARACTERS[char]);

function renderAttributes(tag: string, attrs: HtmlAttribute[]): string {
  let out = '';
  for (const attr of attrs) {
    const { name } = attr;
    if (!ATTRIBUTE_NAME_RE.test(name) || name.startsWith('on') || name.startsWith('xmlns')) continue;
    if (DROPPED_ATTRIBUTES.has(name)) continue;

    if (URL_ATTRIBUTES.has(name)) {
      const value = decodeHtmlEntities(attr.raw);
      if (isUrlAllowed(tag, name, value)) {
        out += attr.hasValue ? ` ${name}="${escapeValue(value)}"` : ` ${name}`;
      }
    } else if (name === 'style') {
      const value = decodeHtmlEntities(attr.raw);
      // A reference the decoder does not know (`&lpar;`) hides a character from the check, so the list is not kept.
      if (!UNKNOWN_ENTITY.test(value) && !LOADING_CSS.test(decodeCssEscapes(value))) out += ` style="${escapeValue(value)}"`;
    } else {
      // Other values stay as written, so an entity this decoder does not know keeps its meaning.
      out += attr.hasValue ? ` ${name}="${escapeVerbatim(attr.raw)}"` : ` ${name}`;
    }
  }
  return out;
}

function renderStartTag(name: string, attrs: HtmlAttribute[], selfClosing: boolean): string {
  if (UNWRAPPED_TAGS.has(name)) return '';
  // A checkbox is the task-list marker; every other input is a form control.
  const isCheckbox = attrs.some((attr) => attr.name === 'type' && attr.raw.trim().toLowerCase() === 'checkbox');
  if (name === 'input' && !isCheckbox) return '';
  // Only a void element may close itself; for any other the browser ignores the mark.
  const close = VOID_ELEMENTS.has(name) && selfClosing ? ' />' : '>';
  return `<${name}${renderAttributes(name, attrs)}${close}`;
}

/** An end tag is written only for an element whose start tag is not dropped. */
function isEmittedName(name: string): boolean {
  return !UNWRAPPED_TAGS.has(name) && !RAW_TEXT_ELEMENTS.has(name) && !FOREIGN_ROOTS.has(name);
}

/**
 * Sanitize imported HTML by rebuilding it from what the tokenizer reads. The
 * output contains a `<` only where this function wrote a tag, and every URL or
 * style value is written back exactly as it was checked.
 */
export function sanitizeImportedHtml(rawHtml: string): string {
  const bodyMatch = rawHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  let html = bodyMatch ? bodyMatch[1] : rawHtml;

  // Unwrap <main class="ow-document"> if re-importing an OpenWrite standalone HTML export
  const mainMatch = html.match(/^\s*<main\b[^>]*class=["'][^"']*ow-document[^"']*["'][^>]*>([\s\S]*?)<\/main>\s*$/i);
  if (mainMatch) {
    html = mainMatch[1];
  }

  const out: string[] = [];
  for (const item of tokenizeHtml(html)) {
    if (item.kind === 'text') {
      out.push(item.raw === '<' ? '&lt;' : item.raw);
    } else if (item.kind === 'raw') {
      // The body is plain text there, entities included.
      if (TEXT_BODIES.has(item.name)) out.push(item.raw.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
    } else if (!TAG_NAME_RE.test(item.name)) {
      // `img=x` or `img"` is no element: the tag goes, whatever attributes it carried.
    } else if (item.kind === 'endTag') {
      // `</image>` names the `<img>` the browser made of `<image>`; an image has no end tag.
      if (item.name !== 'image' && !VOID_ELEMENTS.has(item.name) && isEmittedName(item.name)) out.push(`</${item.name}>`);
    } else if (item.kind === 'startTag') {
      // The browser reads `<image>` as `<img>`.
      out.push(renderStartTag(item.name === 'image' ? 'img' : item.name, item.attrs, item.selfClosing));
    }
    // A foreign subtree is dropped with everything inside it.
  }

  return normalizeTaskListsForTipTap(out.join('')).trim() || '<p></p>';
}

/** Allow only safe link/image URL schemes in exported or imported HTML. */
export function sanitizeHtmlUrl(rawUrl: string, allowDataImage = false): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (hasUnsafeScheme(trimmed, allowDataImage)) return '';
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) {
    return trimmed;
  }
  if (allowDataImage && isSafeDataImage(trimmed)) {
    return trimmed;
  }
  const compact = compactForSchemeCheck(decodeHtmlEntities(trimmed));
  // Relative paths without a URI scheme (e.g. img.png, ./assets/pic.png) stay allowed.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(compact)) {
    if (trimmed.startsWith('\\') || /[\u0000-\u001f\u007f]/.test(trimmed)) return '';
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:' ||
      (!allowDataImage && parsed.protocol === 'tel:')
    ) {
      return trimmed;
    }
  } catch {
    // Reject malformed URLs
  }
  return '';
}
