/**
 * Draw the blocks of a page into a PDF content stream.
 *
 * The layout counts a page from its top down, and so does everything here: a
 * rectangle and an image are placed by their top edge, a line of text by the
 * distance of its baseline from the top of the page. The running bands live
 * in ./draw/bands, the Table of Contents block in ./draw/tocBlock.
 */
import { fontResourceKey, measureText } from './fonts';
import type { LaidBlock, LaidImage } from './layout';
import type { PdfPage, PdfPageGeometry } from './pagination';
import type { LaidTable } from './tableLayout';
import { segmentWidth, type Line, type Segment } from './textLayout';
import { ContentStream, hexToPdfColor } from './writer';
import { BAND_COLOR, BAND_FONT_SIZE, drawBand, type Band } from './draw/bands';
import { drawTocBlock } from './draw/tocBlock';
import { drawSignatureBlock } from './draw/signatureBlock';
import { drawPageDecorations } from './pageDecorations';

export const BAND_HEIGHT = 18;
export const TABLE_BORDER = '#D4CFC7';
export const TABLE_INNER_BORDER = '#E4E0D8';

/** The inset of a laid-out cell that carries none of its own, in points. */
const CELL_INSET_X = 5;
const CELL_INSET_Y = 3;


/** A link of a page: the rectangle of its text and the address it opens. */
export interface PdfLink {
  href: string;
  x1: number;
  x2: number;
  /** Distances from the top edge of the page. */
  top: number;
  bottom: number;
}

/** An internal link annotation inside the exported PDF (used for TOC entries). */
export interface PdfInternalLink {
  targetPage: number;
  targetLeft: number;
  targetTop: number;
  x1: number;
  x2: number;
  /** Distances from the top edge of the page. */
  top: number;
  bottom: number;
}

export interface DrawContext {
  stream: ContentStream;
  geometry: PdfPageGeometry;
  /** The PDF resource name of an image, by its `src`. */
  images: Map<string, string>;
  /** External URI links of the page, collected while its text is drawn. */
  links: PdfLink[];
  /** Internal GoTo destination links of the page (e.g. clickable TOC). */
  internalLinks?: PdfInternalLink[];
}

function lineWidth(line: Line): number {
  return line.segments.reduce((sum, segment) => sum + segmentWidth(segment), 0);
}

function largestSize(segments: Segment[]): number {
  return segments.reduce((max, segment) => Math.max(max, segment.style.size), 0);
}

/** The key of a run: two segments with the same key can share one text operation. */
function runKey(segment: Segment): string {
  const { style } = segment;
  return [
    style.font.family,
    style.font.bold,
    style.font.italic,
    style.size,
    style.color,
    style.underline,
    style.strike,
    Boolean(style.sub),
    Boolean(style.super),
    segment.link ?? '',
  ].join('|');
}

/** Draw one segment of a line and return the width it took. */
function drawSegment(context: DrawContext, segment: Segment, x: number, baseline: number): number {
  if (!segment.text) return 0;
  const { style } = segment;
  const { stream } = context;
  const width = measureText(segment.text, style.font, style.size);
  const color = hexToPdfColor(style.color);
  const shiftedBaseline = style.sub
    ? baseline + style.size * 0.34
    : style.super
      ? baseline - style.size * 0.45
      : baseline;

  stream.drawText(x, shiftedBaseline, segment.text, fontResourceKey(style.font), style.size, color);
  if (style.underline) {
    const y = shiftedBaseline + style.size * 0.12;
    stream.strokeLine(x, y, x + width, y, color, 0.5);
  }
  if (style.strike) {
    const y = shiftedBaseline - style.size * 0.28;
    stream.strokeLine(x, y, x + width, y, color, 0.5);
  }
  if (segment.link) {
    context.links.push({
      href: segment.link,
      x1: x,
      x2: x + width,
      top: shiftedBaseline - style.size * 0.8,
      bottom: shiftedBaseline + style.size * 0.22,
    });
  }
  return width;
}

/**
 * Draw one line of text.
 *
 * A line that is not justified is written as one text operation per run of a
 * style and a link, so the PDF stays small and the text stays selectable. A
 * justified line keeps its words apart, because the spaces between them are
 * stretched.
 */
function drawLine(
  context: DrawContext,
  line: Line,
  x: number,
  baseline: number,
  extraPerSpace: number,
): void {
  let cursor = x;

  if (extraPerSpace === 0) {
    const runs: Segment[] = [];
    for (const segment of line.segments) {
      const last = runs[runs.length - 1];
      if (last && runKey(last) === runKey(segment)) last.text += segment.text;
      else runs.push({ ...segment });
    }
    for (const run of runs) cursor += drawSegment(context, run, cursor, baseline);
    return;
  }

  for (const segment of line.segments) {
    cursor += drawSegment(context, segment, cursor, baseline);
    if (segment.space) cursor += extraPerSpace;
  }
}

/** Draw a text block; `top` is the distance from the top edge of the page. */
function drawTextBlock(
  context: DrawContext,
  block: Extract<LaidBlock, { kind: 'text' }>,
  top: number,
  areaLeft: number,
  areaWidth: number,
): void {
  let lineTop = top;

  block.lines.forEach((line, lineIndex) => {
    const baseline = lineTop + line.height - largestSize(line.segments) * 0.24;
    const paraIndent =
      block.indent + (lineIndex === 0 ? (block.firstLineIndent ?? 0) : (block.hangingIndent ?? 0));
    let x = areaLeft + paraIndent;
    let extraPerSpace = 0;

    if (block.align === 'center') {
      x = areaLeft + Math.max(0, (areaWidth - lineWidth(line)) / 2);
    } else if (block.align === 'right') {
      x = areaLeft + Math.max(0, areaWidth - lineWidth(line));
    } else if (block.align === 'justify' && !line.last) {
      const spaces = line.segments.filter((segment) => segment.space).length;
      const free = areaWidth - paraIndent - lineWidth(line);
      if (spaces > 0 && free > 0) extraPerSpace = free / spaces;
    }

    drawLine(context, line, x, baseline, extraPerSpace);
    lineTop += line.height;
  });
}

/** Draw a table; `top` is the distance from the top edge of the page. */
function drawTableBlock(context: DrawContext, table: LaidTable, top: number, areaLeft: number): void {
  const { stream } = context;
  const columnLefts: number[] = [];
  let columnLeft = areaLeft;
  for (const width of table.columnWidths) {
    columnLefts.push(columnLeft);
    columnLeft += width;
  }

  let rowTop = top;
  for (const [rowIndex, row] of table.rows.entries()) {
    for (const cell of row.cells) {
      const x = columnLefts[cell.startCol] ?? areaLeft;
      // The frame of a merged cell covers the rows it spans on this page.
      const spanHeight =
        cell.rowSpan > 1
          ? row.height +
            table.rows
              .slice(rowIndex + 1, rowIndex + cell.rowSpan)
              .reduce((sum, next) => sum + next.height, 0)
          : row.height;

      if (!cell.mergedAbove) {
        if (cell.background) {
          stream.fillRect(x, rowTop, cell.width, spanHeight, hexToPdfColor(cell.background));
        }
        if (cell.borderColor) {
          stream.strokeRect(
            x,
            rowTop,
            cell.width,
            spanHeight,
            hexToPdfColor(cell.borderColor),
            cell.borderWidth,
          );
        } else {
          stream.strokeRect(x, rowTop, cell.width, spanHeight, hexToPdfColor(TABLE_BORDER), 0.5);
        }
      }

      let textTop = rowTop + (cell.paddingY ?? CELL_INSET_Y);
      for (const line of cell.lines) {
        const baseline = textTop + line.height - largestSize(line.segments) * 0.24;
        let textX = x + (cell.paddingX ?? CELL_INSET_X);
        if (cell.align === 'center') {
          textX = x + Math.max(0, (cell.width - lineWidth(line)) / 2);
        } else if (cell.align === 'right') {
          textX = x + Math.max(0, cell.width - lineWidth(line) - (cell.paddingX ?? CELL_INSET_X));
        }
        drawLine(context, line, textX, baseline, 0);
        textTop += line.height;
      }
    }
    rowTop += row.height;
  }
}

/** Draw an image with its caption; one that could not be embedded becomes an empty frame. */
function drawImageBlock(
  context: DrawContext,
  image: LaidImage,
  top: number,
  areaLeft: number,
  areaWidth: number,
): void {
  const { stream } = context;
  let x = areaLeft;
  if (image.align === 'center') {
    x += Math.max(0, (areaWidth - image.width) / 2);
  } else if (image.align === 'right') {
    x += Math.max(0, areaWidth - image.width);
  }

  const name = image.data ? context.images.get(image.src) : undefined;
  if (name) {
    stream.drawImage(name, x, top, image.width, image.height);
  } else {
    stream.strokeRect(x, top, image.width, image.height, hexToPdfColor(TABLE_BORDER), 0.5);
  }
  if (image.caption) {
    stream.drawText(x, top + image.height + 10, image.caption, 'H', BAND_FONT_SIZE, hexToPdfColor(BAND_COLOR));
  }
}

/** Draw every block of a page. */
export function drawPage(
  context: DrawContext,
  page: PdfPage,
  header: Band | null,
  footer: Band | null,
): void {
  const { geometry, stream } = context;
  const left = geometry.marginLeft;
  const right = geometry.width - geometry.marginRight;
  const contentTop = geometry.marginTop + geometry.headerHeight;
  const colWidth = geometry.columnWidth ?? geometry.contentWidth;
  const colGap = geometry.columnGap ?? 0;

  drawPageDecorations(stream, geometry);

  if (header) {
    const baseline = geometry.marginTop + BAND_HEIGHT - 6;
    drawBand(context, header, baseline);
    stream.strokeLine(left, baseline + 3, right, baseline + 3, hexToPdfColor(TABLE_INNER_BORDER), 0.5);
  }

  for (const placed of page.blocks) {
    const top = contentTop + placed.offset;
    const col = placed.column ?? 0;
    const areaLeft = left + col * (colWidth + colGap);
    const { block } = placed;
    if (block.kind === 'text') {
      drawTextBlock(context, block, top, areaLeft, colWidth);
    } else if (block.kind === 'toc') {
      drawTocBlock(context, block, top, areaLeft, colWidth);
    } else if (block.kind === 'table') {
      drawTableBlock(context, block.table, top, areaLeft);
    } else if (block.kind === 'image') {
      drawImageBlock(context, block.image, top, areaLeft, colWidth);
    } else if (block.kind === 'signature') {
      drawSignatureBlock(context, block.signature, top, areaLeft, colWidth);
    } else if (block.kind === 'rule') {
      stream.strokeLine(areaLeft, top, areaLeft + colWidth, top, hexToPdfColor(TABLE_BORDER), 0.5);
    }
  }

  if (footer) {
    drawBand(context, footer, geometry.height - geometry.marginBottom - 5);
  }
}
