import type { PageSetup, PageSize } from '../types/document';
import {
  extractFootnoteSection,
  footnoteReferenceIdsInHtml,
  renderFootnoteNoteHtml,
} from './footnotes';
import { mergeDeletedBreakBlocks } from './finalText';
import { isPageBreakBlock } from './pageBreakMarker';
import {
  BASE_PAGE_DIMENSIONS,
  getEffectivePageDimensions,
  type BasePageDimension,
} from './pageSetup';
import { parseCssFontSize, parseCssLineHeight } from './typography';
import { fittingRowCount, sliceTableRows, tableSliceWeight } from './tableSlices';
import { splitTableRows, tableRowsWeight } from './tableRows';

const BASE_FONT_SIZE_PT = 11.625;
const BASE_LINE_HEIGHT = 1.65;

export interface PageDimensions {
  widthMm: number;
  heightMm: number;
  maxWeightPerPage: number;
}

/** The page spec of a paper size: its millimetres and the weight a page holds. */
function pageSpec(paper: BasePageDimension): PageDimensions {
  return { widthMm: paper.widthMm, heightMm: paper.heightMm, maxWeightPerPage: paper.baseWeight };
}

/** The specs of the bare paper sizes, the numbers the page setup carries. */
export const PAGE_SPECS: Record<PageSize, PageDimensions> = {
  A4: pageSpec(BASE_PAGE_DIMENSIONS.A4),
  Letter: pageSpec(BASE_PAGE_DIMENSIONS.Letter),
  A5: pageSpec(BASE_PAGE_DIMENSIONS.A5),
};

export interface PaginatedSlice {
  pageNumber: number;
  htmlBlocks: string[];
  /** The notes of the references this page carries, with their baked numbers. */
  notes: string[];
}

/**
 * How much taller a block becomes through font size and line spacing.
 *
 * A block without typography keeps the weight of the body text, so documents
 * that do not use the typography bar paginate exactly as before.
 */
function typographyFactor(html: string): number {
  const style = /style="([^"]*)"/i.exec(html)?.[1];
  if (!style) return 1;

  const fontSize = parseCssFontSize(/font-size:\s*([^;]+)/i.exec(style)?.[1] ?? '');
  const lineHeight = parseCssLineHeight(/line-height:\s*([^;]+)/i.exec(style)?.[1] ?? '');
  const sizeFactor = fontSize ? fontSize / BASE_FONT_SIZE_PT : 1;
  const lineFactor = lineHeight ? lineHeight / BASE_LINE_HEIGHT : 1;
  return sizeFactor * lineFactor;
}

/** Estimate vertical line-weight of an HTML block for deterministic pagination. */
export function estimateBlockWeight(html: string): number {
  // A pending deletion is not part of the printed document.
  const plain = html
    .replace(/<del\b[^>]*>[\s\S]*?<\/del>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = plain.length;
  const factor = typographyFactor(html);

  if (/^<h1\b/i.test(html)) return 3.2 + Math.ceil(chars / 55);
  if (/^<h2\b/i.test(html)) return 2.6 + Math.ceil(chars / 62);
  if (/^<h3\b/i.test(html)) return 2.2 + Math.ceil(chars / 70);
  if (/^<table\b/i.test(html)) {
    const rowCount = (html.match(/<tr\b/gi) ?? []).length;
    return tableRowsWeight(rowCount);
  }
  if (/^<pre\b/i.test(html)) {
    const lineCount = Math.max(1, html.split('\n').length);
    return 1.5 + lineCount * 1.15;
  }
  if (/^<(ul|ol)\b/i.test(html)) {
    const itemCount = (html.match(/<li\b/gi) ?? []).length;
    return Math.max(2, itemCount * 1.45 + Math.ceil(chars / 95)) * factor;
  }
  if (/^<hr\b/i.test(html)) return 1.5;
  if (/^<(figure|img)\b/i.test(html)) return 10;
  if (/^<(div|nav)\b[^>]*\bdata-ow-toc\b/i.test(html)) {
    const itemCount = (html.match(/class="ow-toc-item/gi) ?? []).length;
    return 3.5 + Math.max(1, itemCount) * 1.15;
  }
  if (/^<(div|section)\b[^>]*\bdata-ow-bibliography\b/i.test(html)) {
    const itemCount = (html.match(/class="ow-bibliography-item/gi) ?? []).length;
    return 3.5 + Math.max(1, itemCount) * 1.3;
  }
  if (/^<div\b[^>]*\bdata-ow-signature\b/i.test(html)) {
    return /<img\b/i.test(html) ? 9 : 6.5;
  }

  return Math.max(1.4, 0.8 + Math.ceil(chars / 82) * 1.15) * factor;
}

/** Split an array of top-level HTML blocks into paginated slices. */
export function paginateHtmlBlocks(
  blocks: string[],
  pageSizeOrSetup: PageSize | PageSetup,
): PaginatedSlice[] {
  const maxWeightPerPage =
    typeof pageSizeOrSetup === 'string'
      ? PAGE_SPECS[pageSizeOrSetup].maxWeightPerPage
      : getEffectivePageDimensions(pageSizeOrSetup).maxWeightPerPage;
  // The preview shows the final text: a break recorded as deleted is gone.
  const cleanBlocks = mergeDeletedBreakBlocks(blocks.map((b) => b.trim()).filter(Boolean));

  if (cleanBlocks.length === 0) {
    return [{ pageNumber: 1, htmlBlocks: ['<p></p>'], notes: [] }];
  }

  // The notes section leaves the body flow; its notes go to the pages of
  // their references, with a reserve weight so the page keeps room for the
  // notes area at the bottom.
  const { bodyBlocks, notes } = extractFootnoteSection(cleanBlocks);
  if (bodyBlocks.length === 0 && notes.length > 0) {
    return [{ pageNumber: 1, htmlBlocks: ['<p></p>'], notes: [] }];
  }

  const pages: PaginatedSlice[] = [];
  let currentBlocks: string[] = [];
  let currentWeight = 0;

  const closePage = (): void => {
    if (currentBlocks.length === 0) return;
    pages.push({ pageNumber: pages.length + 1, htmlBlocks: currentBlocks, notes: [] });
    currentBlocks = [];
    currentWeight = 0;
  };

  const noteBy = new Map(notes.map((note): [string, typeof note] => [note.id, note]));
  const noteNumber = new Map<string, number>();
  const noteWeight = new Map<string, number>();
  const refsPerBlock = bodyBlocks.map((block) => footnoteReferenceIdsInHtml(block));
  // Footnotes and endnotes number in sequences of their own, the way the
  // native file formats number them.
  let footnoteOrdinal = 0;
  let endnoteOrdinal = 0;
  for (const ids of refsPerBlock) {
    for (const id of ids) {
      const note = noteBy.get(id);
      if (!note || noteNumber.has(id)) continue;
      if (note.kind === 'endnote') {
        endnoteOrdinal += 1;
        noteNumber.set(id, endnoteOrdinal);
      } else {
        footnoteOrdinal += 1;
        noteNumber.set(id, footnoteOrdinal);
      }
      noteWeight.set(id, estimateBlockWeight(note.html) * 1.2);
    }
  }
  const reserveOf = (ids: string[]): number => ids.reduce((sum, id) => sum + (noteWeight.get(id) ?? 0), 0);

  for (let i = 0; i < bodyBlocks.length; i += 1) {
    const block = bodyBlocks[i];

    // A manual page break starts a new page; the marker itself is not content.
    if (isPageBreakBlock(block)) {
      closePage();
      continue;
    }

    const weight = estimateBlockWeight(block);
    const isHeading = /^<h[1-3]\b/i.test(block);
    const reserve = reserveOf(refsPerBlock[i]);

    // A table too heavy for a page is cut between its rows, the way the PDF
    // lays it out; the header row opens every page it runs on to.
    if (weight + reserve > maxWeightPerPage && /^<table\b/i.test(block)) {
      const table = splitTableRows(block);
      if (table) {
        const rowNote = table.rows.map((row) => reserveOf(footnoteReferenceIdsInHtml(row.html)));
        let start = 0;
        while (start < table.rows.length) {
          let count = fittingRowCount(table, start, maxWeightPerPage - currentWeight, rowNote);
          if (count === 0) {
            closePage();
            count = fittingRowCount(table, start, maxWeightPerPage, rowNote);
          }
          // A row taller than a page gets a page of its own: the row index always moves on.
          count = Math.max(1, count);
          currentBlocks.push(sliceTableRows(table, start, count));
          currentWeight += tableSliceWeight(table, start, count, rowNote);
          start += count;
          if (start < table.rows.length) closePage();
        }
        continue;
      }
    }

    // Keep heading with its immediate next block when near bottom of page.
    // The room the next block needs is capped at four — unless it is a table
    // that is cut into pages: the smallest slice of such a table takes a little more.
    let keepNext = 0;
    if (isHeading && i + 1 < bodyBlocks.length) {
      const next = bodyBlocks[i + 1];
      const nextWeight = estimateBlockWeight(next);
      keepNext = nextWeight > maxWeightPerPage && /^<table\b/i.test(next) ? tableRowsWeight(2) : Math.min(nextWeight, 4);
    }
    const requiredWeight = weight + keepNext;

    // The reserve of the notes this block introduces first: the page keeps
    // room for the notes area at its bottom.
    if (currentBlocks.length > 0 && currentWeight + requiredWeight + reserve > maxWeightPerPage) {
      closePage();
      currentBlocks = [block];
      currentWeight = weight + reserve;
    } else {
      currentBlocks.push(block);
      currentWeight += weight + reserve;
    }
  }

  closePage();

  // The notes of each page: the references its blocks carry, deduplicated, in
  // body order, with the numbers the body shows.
  for (const page of pages) {
    const seen = new Set<string>();
    for (const block of page.htmlBlocks) {
      for (const id of footnoteReferenceIdsInHtml(block)) {
        const note = noteBy.get(id);
        const number = noteNumber.get(id);
        if (seen.has(id) || !note || number === undefined) continue;
        seen.add(id);
        page.notes.push(renderFootnoteNoteHtml(note, number));
      }
    }
  }

  // A document that ends with a break has no content behind it: no blank page.
  if (pages.length === 0) {
    return [{ pageNumber: 1, htmlBlocks: ['<p></p>'], notes: [] }];
  }

  return pages;
}

/** Split a full HTML string into top-level block elements in browser or fallback mode. */
export function splitTopLevelHtmlBlocks(html: string): string[] {
  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    return Array.from(doc.body.children).map((el) => el.outerHTML);
  }
  return html
    .split(/(?=<(?:h[1-6]|p|ul|ol|blockquote|pre|table|hr|figure|div|nav|section)\b)/i)
    .map((s) => s.trim())
    .filter(Boolean);
}
