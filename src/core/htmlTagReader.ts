/**
 * The parts of an HTML string that a tag-shaped regex gets wrong, read the way
 * the tokenizer reads them.
 *
 * A regex ends a tag at the next `>`. The tokenizer ends it at the first `>`
 * outside a quoted value, ends the body of `<style>` or `<textarea>` at its own
 * end tag rather than at a quote, and leaves `<svg>` and `<math>` to other
 * rules. A sanitizer that trusts the regex emits what it never looked at.
 */

export interface HtmlAttribute {
  name: string;
  /** The value as written; entities are not decoded. */
  raw: string;
  /** False for a bare attribute such as `checked`. */
  hasValue: boolean;
}

export interface HtmlTag {
  /** Lower-cased. */
  name: string;
  attrs: HtmlAttribute[];
  selfClosing: boolean;
  /** Index just past `>`. */
  end: number;
}

/** Start tags that take the parser out of `<svg>` or `<math>` and back into HTML. */
const FOREIGN_BREAKOUT = new Set([
  'b',
  'big',
  'blockquote',
  'body',
  'br',
  'center',
  'code',
  'dd',
  'div',
  'dl',
  'dt',
  'em',
  'embed',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'head',
  'hr',
  'i',
  'img',
  'li',
  'listing',
  'menu',
  'meta',
  'nobr',
  'ol',
  'p',
  'pre',
  'ruby',
  's',
  'small',
  'span',
  'strong',
  'strike',
  'sub',
  'sup',
  'table',
  'tt',
  'u',
  'ul',
  'var',
]);

/** `<font>` only breaks out when it carries one of these. */
const FONT_BREAKOUT_ATTRIBUTES = new Set(['color', 'face', 'size']);

/** End tags that leave foreign content on their own; any other end tag needs an open element of that name. */
const FOREIGN_END_BREAKOUT = new Set([
  'br',
  'p',
]);

export const EXCLAMATION = 0x21;
const DOUBLE_QUOTE = 0x22;
const SINGLE_QUOTE = 0x27;
export const SLASH = 0x2f;
const EQUALS = 0x3d;
export const GREATER = 0x3e;
export const QUESTION = 0x3f;

/** HTML whitespace: space, tab, line feed, form feed and carriage return. A vertical tab (U+000B) is none. */
const isSpace = (code: number) => code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0c || code === 0x0d;
export const isAsciiAlpha = (code: number) => (code >= 0x61 && code <= 0x7a) || (code >= 0x41 && code <= 0x5a);
/** The characters that end a tag name or an attribute name. */
const endsName = (code: number) => isSpace(code) || code === SLASH || code === GREATER;

/** A comment ends at `-->` or `--!>`; `<!-->` and `<!--->` close with their own dashes. */
export function skipComment(source: string, start: number): number {
  const dash = source.indexOf('-->', start + 2);
  const bang = source.indexOf('--!>', start + 2);
  const end = dash === -1 ? bang : bang === -1 ? dash : Math.min(dash, bang);
  return end === -1 ? source.length : end + (source.startsWith('--!>', end) ? 4 : 3);
}

/** Bogus comments and doctypes end at the first `>`. */
export function skipBogusComment(source: string, from: number): number {
  const end = source.indexOf('>', from);
  return end === -1 ? source.length : end + 1;
}

/**
 * Reads a tag from its name to its `>`, by the tokenizer's attribute states:
 * a quoted value may hold `>` and `/`, an unquoted value ends at whitespace or
 * `>` only, and a `/` before anything but `>` is not a self-closing mark.
 * Returns null at EOF inside the tag: the tokenizer emits no token then.
 */
export function readTag(source: string, from: number): HtmlTag | null {
  const length = source.length;
  let i = from;
  while (i < length && !endsName(source.charCodeAt(i))) i += 1;
  const name = source.slice(from, i).toLowerCase();
  const attrs: HtmlAttribute[] = [];
  const seen = new Set<string>();
  let selfClosing = false;

  for (;;) {
    while (i < length && isSpace(source.charCodeAt(i))) i += 1;
    if (i >= length) return null;
    let code = source.charCodeAt(i);
    if (code === GREATER) {
      i += 1;
      break;
    }
    if (code === SLASH) {
      // Self-closing start tag state; anything but `>` is read again, as the start of an attribute.
      i += 1;
      if (i >= length) return null;
      if (source.charCodeAt(i) === GREATER) {
        selfClosing = true;
        i += 1;
        break;
      }
      continue;
    }

    // A leading `=` belongs to the name.
    const attrStart = i;
    i += 1;
    while (i < length && !endsName(source.charCodeAt(i)) && source.charCodeAt(i) !== EQUALS) i += 1;
    const attrName = source.slice(attrStart, i).toLowerCase();

    // Whitespace may sit between the name and its `=`.
    let hasValue = false;
    let raw = '';
    let closed = false;
    for (;;) {
      if (i >= length) return null;
      code = source.charCodeAt(i);
      if (isSpace(code)) {
        i += 1;
      } else if (code !== EQUALS) {
        break;
      } else {
        hasValue = true;
        i += 1;
        while (i < length && isSpace(source.charCodeAt(i))) i += 1;
        if (i >= length) return null;
        code = source.charCodeAt(i);
        if (code === DOUBLE_QUOTE || code === SINGLE_QUOTE) {
          const close = source.indexOf(source[i], i + 1);
          if (close === -1) return null;
          raw = source.slice(i + 1, close);
          i = close + 1;
        } else if (code === GREATER) {
          // Missing attribute value: it is empty, and the tag ends here.
          i += 1;
          closed = true;
        } else {
          // Unquoted value state.
          const valueStart = i;
          while (i < length && !isSpace(source.charCodeAt(i)) && source.charCodeAt(i) !== GREATER) i += 1;
          if (i >= length) return null;
          raw = source.slice(valueStart, i);
        }
        break;
      }
    }

    // The tree builder keeps the first of two attributes with the same name.
    if (!seen.has(attrName)) {
      seen.add(attrName);
      attrs.push({ name: attrName, raw, hasValue });
    }
    if (closed) break;
  }

  return { name, attrs, selfClosing, end: i };
}

/**
 * The body of a raw-text element ends at its own end tag — `</name` followed
 * by whitespace, `/` or `>` — never at a quote.
 */
export function readRawText(source: string, from: number, name: string): { raw: string; end: number } {
  for (let i = source.indexOf('</', from); i !== -1; i = source.indexOf('</', i + 2)) {
    const nameEnd = i + 2 + name.length;
    if (source.slice(i + 2, nameEnd).toLowerCase() !== name) continue;
    const code = nameEnd < source.length ? source.charCodeAt(nameEnd) : 0;
    if (code !== 0 && !endsName(code)) continue;
    const tag = readTag(source, nameEnd);
    return { raw: source.slice(from, i), end: tag ? tag.end : source.length };
  }
  return { raw: source.slice(from), end: source.length };
}

function breaksOut(name: string, attrs: HtmlAttribute[]): boolean {
  return name === 'font' && attrs.some((attr) => FONT_BREAKOUT_ATTRIBUTES.has(attr.name));
}

/**
 * Walks a foreign subtree to its end: the matching end tag, `</br>`, `</p>`, or
 * an HTML element that takes the parser back out. A self-closing mark counts
 * for every element in foreign content.
 */
export function skipForeignContent(source: string, from: number, root: string): number {
  // `open[0..depth)` names the open elements. The counts answer an end tag without a walk down the stack.
  const open: string[] = [root];
  const counts = new Map<string, number>([[root, 1]]);
  let depth = 1;
  let i = from;
  while (i < source.length) {
    const start = source.indexOf('<', i);
    if (start === -1) return source.length;
    if (source.startsWith('<!--', start)) {
      i = skipComment(source, start);
      continue;
    }
    if (source.startsWith('<![CDATA[', start)) {
      const end = source.indexOf(']]>', start + 9);
      i = end === -1 ? source.length : end + 3;
      continue;
    }

    const after = start + 1;
    const closing = source.charCodeAt(after) === SLASH;
    const nameStart = after + (closing ? 1 : 0);
    if (!isAsciiAlpha(source.charCodeAt(nameStart))) {
      // `<!`, `<?` and `</` before anything but a letter are comments; a lone `<` is text.
      const first = source.charCodeAt(after);
      i = first === EXCLAMATION || first === QUESTION ? skipBogusComment(source, after) : after;
      continue;
    }

    const tag = readTag(source, nameStart);
    if (!tag) return source.length;
    const { name } = tag;
    i = tag.end;
    if (closing) {
      if (FOREIGN_END_BREAKOUT.has(name)) return start;
      if ((counts.get(name) ?? 0) > 0) {
        // The end tag closes the last element of that name, and with it everything opened after.
        do {
          depth -= 1;
          counts.set(open[depth], (counts.get(open[depth]) ?? 0) - 1);
        } while (open[depth] !== name);
        if (depth === 0) return i;
      }
    } else {
      // The mark is not honoured on an HTML element, so it does not keep a breakout tag inside.
      if (FOREIGN_BREAKOUT.has(name) || breaksOut(name, tag.attrs)) return start;
      if (!tag.selfClosing) {
        open[depth] = name;
        depth += 1;
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
  }
  return source.length;
}
