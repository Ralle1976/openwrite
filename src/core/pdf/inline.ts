/**
 * The inline content of a block as styled text segments.
 *
 * A segment is the run of one style — bold, italic, a colour, a link — and
 * keeps the web address of a link mark, so the line breaker can hand it on to
 * the writer of the link annotations.
 */
import type { TipTapMark, TipTapNode } from '../../types/document';
import { sanitizeHtmlUrl } from '../htmlSanitizer';
import { formatInlineCitationText } from '../sources';
import { readChangeMark } from '../trackChanges';
import { readTextStyle } from '../typography';
import type { PdfFontFamily } from './fonts';
import type { Segment, TextStyleSpec } from './textLayout';

/** Map a font family name onto one of the three base-14 PDF families. */
export function resolveFontFamily(fontFamily?: string | null): PdfFontFamily {
  const name = (fontFamily ?? '').toLowerCase();
  if (/courier|mono|consolas|menlo/.test(name)) return 'mono';
  if (/times|georgia|garamond|cambria|book|serif|palatino|constantia/.test(name)) return 'serif';
  return 'sans';
}

/** The style of a text run, built from the marks on it. */
export function resolveTextStyle(marks: TipTapMark[] | undefined, baseSize: number): TextStyleSpec {
  const style = readTextStyle(marks);
  const bold = Boolean(marks?.some((mark) => mark.type === 'bold'));
  const italic = Boolean(marks?.some((mark) => mark.type === 'italic'));
  const strike = Boolean(marks?.some((mark) => mark.type === 'strike'));
  const isCode = Boolean(marks?.some((mark) => mark.type === 'code'));
  const hasLink = Boolean(marks?.some((mark) => mark.type === 'link'));
  const sub = Boolean(marks?.some((mark) => mark.type === 'subscript'));
  const isSuper = Boolean(marks?.some((mark) => mark.type === 'superscript'));

  const family = isCode ? 'mono' : resolveFontFamily(style.fontFamily);
  const rawSize = style.fontSize ?? baseSize;
  const size = sub || isSuper ? Math.max(6, Math.round(rawSize * 0.68 * 10) / 10) : rawSize;
  return {
    font: { family, bold, italic },
    size,
    color: style.color ?? (hasLink ? '#1F5E4B' : '#1C1917'),
    underline: hasLink || Boolean(marks?.some((mark) => mark.type === 'underline')),
    strike,
    ...(sub ? { sub: true } : {}),
    ...(isSuper ? { super: true } : {}),
  };
}

/** The web address of a link mark, when a PDF reader can follow it. */
function pdfLinkOf(marks: TipTapMark[] | undefined): string | undefined {
  const href = marks?.find((mark) => mark.type === 'link')?.attrs?.href;
  if (typeof href !== 'string') return undefined;
  const safe = sanitizeHtmlUrl(href);
  return /^(https?:|mailto:)/i.test(safe) ? safe : undefined;
}

/** The styled segments of the inline content of a block. */
export function inlineSegments(
  content: TipTapNode[] | undefined,
  baseSize: number,
  footnoteNumbers?: Map<string, number>,
): Segment[] {
  const segments: Segment[] = [];
  for (const node of content ?? []) {
    if (node.type === 'text') {
      // The printed document is the final one: a pending deletion is not part
      // of it.
      if (readChangeMark(node.marks)?.kind === 'deletion') continue;
      segments.push({
        text: node.text ?? '',
        style: resolveTextStyle(node.marks, baseSize),
        link: pdfLinkOf(node.marks),
      });
    } else if (node.type === 'citation') {
      const key = String(node.attrs?.citationKey ?? node.attrs?.label ?? 'ref');
      segments.push({
        text: formatInlineCitationText(key),
        style: {
          font: { family: 'sans', bold: true, italic: false },
          size: baseSize,
          color: '#1F5E4B',
          underline: false,
          strike: false,
        },
      });
    } else if (node.type === 'footnoteReference') {
      const id = String(node.attrs?.footnoteId ?? '');
      const ordinal = footnoteNumbers?.get(id);
      segments.push({
        text: ordinal ? `[${ordinal}]` : '[*]',
        style: {
          font: { family: 'sans', bold: false, italic: false },
          size: Math.max(7, Math.round(baseSize * 0.75 * 10) / 10),
          color: '#1F5E4B',
          underline: false,
          strike: false,
        },
      });
    } else if (node.type === 'hardBreak') {
      segments.push({
        text: '',
        style: resolveTextStyle(node.marks, baseSize),
        hardBreak: true,
      });
    } else if (Array.isArray(node.content)) {
      segments.push(...inlineSegments(node.content, baseSize, footnoteNumbers));
    }
  }
  return segments;
}
