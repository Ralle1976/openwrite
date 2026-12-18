/**
 * Line breaking for the PDF export.
 *
 * The document text is a list of styled segments. A segment may be split by a
 * mark (bold, italic, colour, link), so the line breaker works on words and
 * keeps the style — and the link — of every word.
 */
import { measureText, type PdfFontStyle } from './fonts';

/** The alignment of a laid block or of a table cell. */
export type PdfAlign = 'left' | 'center' | 'right' | 'justify';

export interface TextStyleSpec {
  font: PdfFontStyle;
  size: number;
  color: string;
  underline: boolean;
  strike: boolean;
  sub?: boolean;
  super?: boolean;
}

export interface Segment {
  text: string;
  style: TextStyleSpec;
  /** The segment is a line break the user typed. */
  hardBreak?: boolean;
  /** The segment is white space between two words. */
  space?: boolean;
  /** The web address a link mark put on the segment. */
  link?: string;
}

export interface Line {
  segments: Segment[];
  width: number;
  height: number;
  /** Another line follows without a space drawn between them: a wrap or a break the user typed. */
  wrapped: boolean;
  /** The line is the last one of its paragraph, so it is not justified. */
  last?: boolean;
}

interface Token {
  text: string;
  style: TextStyleSpec;
  link?: string;
  space: boolean;
  hardBreak: boolean;
}

/** Split the segments into words and spaces. */
function toTokens(segments: Segment[]): Token[] {
  const tokens: Token[] = [];
  for (const segment of segments) {
    if (segment.hardBreak) {
      tokens.push({ text: '', style: segment.style, space: false, hardBreak: true });
      continue;
    }
    const parts = segment.text.split(/(\s+)/).filter((part) => part.length > 0);
    for (const part of parts) {
      tokens.push({
        text: part,
        style: segment.style,
        link: segment.link,
        space: /^\s+$/.test(part),
        hardBreak: false,
      });
    }
  }
  return tokens;
}

/** The width of a segment in points. */
export function segmentWidth(segment: Segment): number {
  return measureText(segment.text, segment.style.font, segment.style.size);
}

/**
 * Break the segments into lines that fit into `maxWidth`.
 *
 * `lineHeightFactor` is the multiple of the font size one line needs.
 */
export function breakIntoLines(
  segments: Segment[],
  maxWidth: number,
  lineHeightFactor: number,
  firstLineOffset = 0,
  restLineOffset = 0,
): Line[] {
  const tokens = toTokens(segments);
  const lines: Line[] = [];

  let current: Segment[] = [];
  let currentWidth = 0;
  let pendingSpace: Segment | null = null;

  const flush = (wrapped: boolean) => {
    if (current.length === 0) return;
    const maxSize = current.reduce((max, segment) => Math.max(max, segment.style.size), 0);
    lines.push({ segments: current, width: currentWidth, height: maxSize * lineHeightFactor, wrapped });
    current = [];
    currentWidth = 0;
  };

  for (const token of tokens) {
    if (token.hardBreak) {
      flush(true);
      pendingSpace = null;
      continue;
    }
    if (token.space) {
      pendingSpace = { text: token.text, style: token.style, space: true, link: token.link };
      continue;
    }

    const wordWidth = segmentWidth({ text: token.text, style: token.style });
    const spaceWidth = pendingSpace ? segmentWidth(pendingSpace) : 0;
    const lineLimit = Math.max(40, maxWidth - (lines.length === 0 ? firstLineOffset : restLineOffset));

    if (current.length > 0 && currentWidth + spaceWidth + wordWidth > lineLimit) {
      flush(true);
      pendingSpace = null;
    }

    if (pendingSpace && current.length > 0) {
      current.push(pendingSpace);
      currentWidth += spaceWidth;
    }
    pendingSpace = null;

    current.push({ text: token.text, style: token.style, link: token.link });
    currentWidth += wordWidth;
  }

  flush(false);

  if (lines.length === 0) {
    lines.push({ segments: [], width: 0, height: 11 * lineHeightFactor, wrapped: false });
  }
  const last = lines[lines.length - 1];
  last.last = true;
  return lines;
}

/** The text of the lines of a block, with the spaces back that their breaks took. */
export function linesText(lines: Line[]): string {
  let text = '';
  lines.forEach((line, index) => {
    if (index > 0 && lines[index - 1].wrapped) text += ' ';
    text += line.segments.map((segment) => segment.text).join('');
  });
  return text;
}
