/**
 * Writes typography into existing HTML.
 *
 * The overlay is strictly additive: it only adds `style` attributes and
 * `<span>` wrappers around text. When the document text and the markup do
 * not line up, the run styles are dropped instead of guessing.
 */
import { findHtmlBlocks } from './htmlBlocks';
import { decodeHtmlEntities } from './htmlSanitizer';
import type { DocxParagraphTypography } from './docxTypography';


interface TextSegment {
  /** Offsets of the segment into the raw inner HTML. */
  start: number;
  end: number;
  /** Raw HTML text of the segment. */
  raw: string;
  /** Decoded text of the segment. */
  text: string;
  /** Raw offset where every decoded character starts and ends. */
  starts: number[];
  ends: number[];
}

/** Decode a raw HTML text run and remember where every character came from. */
function decodeSegment(
  raw: string,
  base: number,
): { text: string; starts: number[]; ends: number[] } {
  const chars: string[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  let index = 0;

  while (index < raw.length) {
    if (raw[index] === '&') {
      const end = raw.indexOf(';', index);
      if (end > index && end - index <= 10) {
        const entity = raw.slice(index, end + 1);
        const decoded = decodeHtmlEntities(entity);
        if (decoded !== entity) {
          for (const char of decoded) {
            chars.push(char);
            starts.push(base + index);
            ends.push(base + end + 1);
          }
          index = end + 1;
          continue;
        }
      }
    }
    const codePoint = raw.codePointAt(index);
    const char = String.fromCodePoint(codePoint ?? 0);
    chars.push(char);
    starts.push(base + index);
    index += char.length;
    ends.push(base + index);
  }

  return { text: chars.join(''), starts, ends };
}

/** Collect the text segments of an HTML fragment, ignoring tags. */
function findTextSegments(innerHtml: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let index = 0;

  while (index < innerHtml.length) {
    const tagStart = innerHtml.indexOf('<', index);
    if (tagStart < 0) {
      const decoded = decodeSegment(innerHtml.slice(index), index);
      if (decoded.text) {
        segments.push({
          start: index,
          end: innerHtml.length,
          raw: innerHtml.slice(index),
          text: decoded.text,
          starts: decoded.starts,
          ends: decoded.ends,
        });
      }
      break;
    }
    if (tagStart > index) {
      const decoded = decodeSegment(innerHtml.slice(index, tagStart), index);
      if (decoded.text) {
        segments.push({
          start: index,
          end: tagStart,
          raw: innerHtml.slice(index, tagStart),
          text: decoded.text,
          starts: decoded.starts,
          ends: decoded.ends,
        });
      }
    }
    const tagEnd = innerHtml.indexOf('>', tagStart);
    if (tagEnd < 0) break;
    index = tagEnd + 1;
  }

  return segments;
}

/** Collapse whitespace so two texts can be compared without caring about wrapping. */
export function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

interface StyledPiece {
  /** Raw HTML text, entities kept as they are. */
  raw: string;
  css: string;
}

/** Split a text segment into the pieces that carry different typography. */
function splitSegment(
  segment: TextSegment,
  ranges: Array<{ start: number; end: number; css: string }>,
): StyledPiece[] {
  const pieces: StyledPiece[] = [];
  let cursor = 0;

  const rawSlice = (from: number, to: number): string => {
    const rawStart = segment.starts[from] ?? segment.start;
    const rawEnd = segment.ends[to - 1] ?? segment.end;
    return segment.raw.slice(rawStart - segment.start, rawEnd - segment.start);
  };

  while (cursor < segment.text.length) {
    const range = ranges.find((r) => cursor >= r.start && cursor < r.end);
    if (!range) {
      pieces.push({ raw: rawSlice(cursor, segment.text.length), css: '' });
      break;
    }
    let end = cursor;
    while (end < segment.text.length && end >= range.start && end < range.end) {
      end += 1;
    }
    pieces.push({ raw: rawSlice(cursor, end), css: range.css });
    cursor = end;
  }

  return pieces;
}

function wrapPiece(piece: StyledPiece): string {
  if (!piece.css || !piece.raw) return piece.raw;
  return `<span style="${piece.css}">${piece.raw}</span>`;
}

/** Merge two inline style declarations, the second one wins. */
export function mergeCss(first: string, second: string): string {
  const parts = new Map<string, string>();
  for (const declaration of `${first};${second}`.split(';')) {
    const separator = declaration.indexOf(':');
    if (separator < 0) continue;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const value = declaration.slice(separator + 1).trim();
    if (!property || !value) continue;
    parts.set(property, value);
  }
  return [...parts.entries()].map(([property, value]) => `${property}: ${value}`).join('; ');
}

/** Write an inline style into a block tag, merging with a style it already has. */
function withBlockStyle(openTag: string, css: string): string {
  if (!css) return openTag;
  const existing = /style="([^"]*)"/i.exec(openTag);
  if (!existing) {
    return openTag.replace(/^(<[a-zA-Z0-9]+)/, `$1 style="${css}"`);
  }
  return openTag.replace(existing[0], `style="${mergeCss(existing[1], css)}"`);
}

function withStyleRole(openTag: string, role?: 'title' | 'subtitle' | null): string {
  if ((role !== 'title' && role !== 'subtitle') || !/^<p[\s>]/i.test(openTag)) return openTag;
  if (/data-style="/i.test(openTag)) return openTag;
  return openTag.replace(/^<p\b/i, `<p data-style="${role}"`);
}

/** Apply the run typography of a Word paragraph to the inner HTML of a block. */
function applyRunTypography(innerHtml: string, paragraph: DocxParagraphTypography): string {
  if (!paragraph.runs.some((run) => run.css)) return innerHtml;

  const segments = findTextSegments(innerHtml);
  const blockText = segments.map((segment) => segment.text).join('');
  if (normalizeText(blockText) !== normalizeText(paragraph.text)) return innerHtml;

  const ranges: Array<{ start: number; end: number; css: string }> = [];
  let cursor = 0;
  for (const run of paragraph.runs) {
    const start = cursor;
    cursor += run.text.length;
    if (run.css) ranges.push({ start, end: cursor, css: run.css });
  }
  if (ranges.length === 0) return innerHtml;

  let result = '';
  let position = 0;
  let textOffset = 0;

  for (const segment of segments) {
    result += innerHtml.slice(position, segment.start);
    const segmentStart = textOffset;
    const segmentEnd = textOffset + segment.text.length;
    textOffset = segmentEnd;

    const overlapping = ranges
      .filter((range) => range.start < segmentEnd && range.end > segmentStart)
      .map((range) => ({
        start: Math.max(range.start - segmentStart, 0),
        end: Math.min(range.end - segmentStart, segment.text.length),
        css: range.css,
      }));

    const pieces =
      overlapping.length === 0
        ? [{ raw: segment.raw, css: '' }]
        : splitSegment(segment, overlapping);
    result += pieces.map(wrapPiece).join('');
    position = segment.end;
  }
  result += innerHtml.slice(position);

  return result;
}

/**
 * Write the Word typography into the HTML mammoth produced.
 *
 * Paragraphs are matched by their text, so a document whose markup does not
 * line up keeps its mammoth output instead of being rewritten.
 */
export function applyDocxTypography(
  html: string,
  paragraphs: DocxParagraphTypography[],
): string {
  if (paragraphs.length === 0) return html;

  const blocks = findHtmlBlocks(html);
  if (blocks.length === 0) return html;

  let result = '';
  let position = 0;
  let paragraphIndex = 0;

  for (const entry of blocks) {
    const blockText = normalizeText(decodeHtmlEntities(entry.block.text));
    let matched: DocxParagraphTypography | null = null;
    for (let index = paragraphIndex; index < paragraphs.length; index += 1) {
      if (normalizeText(paragraphs[index].text) === blockText) {
        matched = paragraphs[index];
        paragraphIndex = index + 1;
        break;
      }
    }
    if (!matched) continue;

    result += html.slice(position, entry.start);
    const taggedOpen =
      entry.block.parents.length === 0
        ? withStyleRole(entry.block.openTag, matched.styleRole)
        : entry.block.openTag;
    const openTag = withBlockStyle(taggedOpen, matched.blockCss);
    const inner = applyRunTypography(entry.block.inner, matched);
    result += `${openTag}${inner}${entry.block.closeTag}`;
    position = entry.end;
  }

  result += html.slice(position);
  return result;
}
