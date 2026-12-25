/**
 * Shared ODF XML primitives: escaping, code-point safe entity decoding,
 * text encoding, and a lightweight pure-JS XML tree parser (Node + browser safe).
 */

export interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: Array<XmlNode | string>;
}

/** Highest Unicode scalar value; anything above (or a lone surrogate) is not a character. */
const MAX_CODE_POINT = 0x10ffff;

/** Upper bound for `<text:s text:c="…"/>` repeats, so hostile input cannot exhaust memory. */
export const MAX_TEXT_S_REPEAT = 4096;

export function codePointToChar(code: number): string {
  if (!Number.isFinite(code) || code < 0 || code > MAX_CODE_POINT) return '';
  // Lone surrogates cannot be encoded as a single character.
  if (code >= 0xd800 && code <= 0xdfff) return '';
  return String.fromCodePoint(code);
}

/** Clamp a `<text:s text:c="…"/>` repeat count into a safe range (default 1). */
export function clampTextRepeat(raw: string | undefined): number {
  const parsed = Number.parseInt(raw ?? '1', 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, MAX_TEXT_S_REPEAT);
}

/** Strip characters disallowed by XML 1.0 (control chars except tab/LF/CR, lone surrogates, U+FFFE/U+FFFF). */
export function stripInvalidXmlChars(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    '',
  );
}

export function escapeXml(value: string): string {
  return stripInvalidXmlChars(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function unescapeXml(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (_m, ent: string) => {
    switch (ent) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default: {
        if (ent.startsWith('#x') || ent.startsWith('#X')) {
          return codePointToChar(Number.parseInt(ent.slice(2), 16));
        }
        if (ent.startsWith('#')) {
          return codePointToChar(Number.parseInt(ent.slice(1), 10));
        }
        return '';
      }
    }
  });
}

export function encodeOdfText(text: string): string {
  // Encode plain text for ODF XML, preserving consecutive spaces and tabs.
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\t') {
      out += '<text:tab/>';
      i += 1;
    } else if (ch === '\n') {
      out += '<text:line-break/>';
      i += 1;
    } else if (ch === ' ') {
      let run = 0;
      while (i + run < text.length && text[i + run] === ' ') {
        run += 1;
      }
      if (run === 1) {
        out += ' ';
      } else {
        out += ` <text:s text:c="${run - 1}"/>`;
      }
      i += run;
    } else {
      out += escapeXml(ch);
      i += 1;
    }
  }
  return out;
}

export function parseXmlAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(raw)) !== null) {
    attrs[m[1]] = unescapeXml(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

export function parseXml(xml: string): XmlNode | null {
  const stack: XmlNode[] = [];
  let root: XmlNode | null = null;
  const tokenRe = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([^\s/>]+)([^>]*?)(\/?)>|([^<]+)/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(xml)) !== null) {
    if (match[1] !== undefined) {
      const top = stack[stack.length - 1];
      if (top) top.children.push(match[1]);
      continue;
    }
    if (match[6] !== undefined) {
      const top = stack[stack.length - 1];
      if (top) top.children.push(unescapeXml(match[6]));
      continue;
    }
    if (!match[3]) continue;

    const isClose = match[2] === '/';
    const tag = match[3];
    const attrStr = match[4] ?? '';
    const isSelfClose = match[5] === '/';

    if (isClose) {
      while (stack.length > 0) {
        const popped = stack.pop()!;
        if (popped.tag === tag) break;
      }
      continue;
    }

    const node: XmlNode = {
      tag,
      attrs: parseXmlAttrs(attrStr),
      children: [],
    };

    if (stack.length > 0) {
      stack[stack.length - 1].children.push(node);
    } else {
      root = node;
    }

    if (!isSelfClose) {
      stack.push(node);
    }
  }

  return root;
}

export function findChild(node: XmlNode | null | undefined, tag: string): XmlNode | undefined {
  if (!node) return undefined;
  return node.children.find((c): c is XmlNode => typeof c !== 'string' && c.tag === tag);
}

export function findChildren(node: XmlNode | null | undefined, tag: string): XmlNode[] {
  if (!node) return [];
  return node.children.filter((c): c is XmlNode => typeof c !== 'string' && c.tag === tag);
}

export function extractXmlText(node: XmlNode): string {
  return node.children
    .map((c) => {
      if (typeof c === 'string') return c;
      if (c.tag === 'text:s') {
        return ' '.repeat(clampTextRepeat(c.attrs['text:c']));
      }
      if (c.tag === 'text:tab') return '\t';
      if (c.tag === 'text:line-break') return '\n';
      return extractXmlText(c);
    })
    .join('');
}
