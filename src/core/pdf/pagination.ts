/**
 * Place the blocks of a document on the pages of the chosen paper size.
 *
 * A text block may be split over several pages and a table is split between
 * its rows: the header row travels to the top of every continuation page. A
 * manual page break starts a new page. A line or a row that does not fit moves
 * to the next page; only one that is taller than the page itself is placed
 * anyway, so the index always advances and no page break can loop.
 */
import type { PageBorder, PageWatermark } from '../../types/document';
import type { LaidBlock } from './layout';
import type { LaidRow } from './tableLayout';

export interface PdfPageGeometry {
  width: number;
  height: number;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  contentWidth: number;
  contentHeight: number;
  headerHeight: number;
  footerHeight: number;
  columnCount?: number;
  columnGap?: number;
  columnDivider?: boolean;
  columnWidth?: number;
  watermark?: PageWatermark;
  pageBorder?: PageBorder;
}

export interface PlacedBlock {
  block: LaidBlock;
  /**
   * The whole text block a part starts, when the block is split over pages:
   * its heading stands in the outline by its whole text.
   */
  whole?: Extract<LaidBlock, { kind: 'text' }>;
  /** Distance from the top of the content area, in points. */
  offset: number;
  height: number;
  /** The first line or row of the block that this part starts with. */
  start: number;
  /** 0-based column index on multi-column pages (omitted when 0). */
  column?: number;
}

export interface PdfPage {
  blocks: PlacedBlock[];
}

/**
 * Name, for every placeholder of a vertical merge, whether the cell it stands
 * for lies on the same page: then that cell draws the frame of the whole
 * area, otherwise the placeholder draws the part of its page.
 */
function linkMerged(rows: LaidRow[]): LaidRow[] {
  const linked: LaidRow[] = [];
  for (const row of rows) {
    const above = linked[linked.length - 1];
    linked.push({
      ...row,
      cells: row.cells.map((cell) => {
        if (!cell.continuation) return cell;
        const cover = above?.cells.find((other) => other.startCol === cell.startCol);
        const mergedAbove = Boolean(
          cover && (cover.continuation ? cover.mergedAbove : cover.rowSpan > 1),
        );
        return mergedAbove === cell.mergedAbove ? cell : { ...cell, mergedAbove };
      }),
    });
  }
  return linked;
}

/** How many of the items fit into `remaining`, counted from `start`. */
function fittingCount(
  items: { height: number }[],
  start: number,
  remaining: number,
): { count: number; height: number } {
  let count = 0;
  let height = 0;
  while (start + count < items.length) {
    const next = height + items[start + count].height;
    if (next > remaining) break;
    height = next;
    count += 1;
  }
  return { count, height };
}

/** Place the blocks on the pages of the paper size. */
export function paginate(blocks: LaidBlock[], geometry: PdfPageGeometry): PdfPage[] {
  const pages: PdfPage[] = [];
  let page: PdfPage = { blocks: [] };
  let used = 0;
  let column = 0;
  const columnCount = Math.max(1, geometry.columnCount ?? 1);
  const limit = geometry.contentHeight;
  const hasBlocksInColumn = () => page.blocks.some((item) => (item.column ?? 0) === column);

  const newPage = () => {
    pages.push(page);
    page = { blocks: [] };
    column = 0;
    used = 0;
  };

  const advanceFlow = () => {
    if (column + 1 < columnCount) {
      column += 1;
      used = 0;
    } else {
      newPage();
    }
  };

  /**
   * Place a block that may be split, part by part: every part takes as many
   * items as the page holds. `leadHeight` is the room the part needs above its
   * items — the header row a continuation page repeats — and `whole` is the
   * text block the items belong to.
   */
  const placeSplittable = <T extends { height: number }>(
    items: T[],
    space: number,
    leadHeight: number,
    whole: PlacedBlock['whole'],
    part: (items: T[], index: number, count: number) => LaidBlock,
  ): void => {
    let spaceBefore = space;
    let index = 0;
    while (index < items.length) {
      if (used + spaceBefore > limit) {
        advanceFlow();
        continue;
      }
      let { count, height } = fittingCount(items, index, limit - used - spaceBefore - leadHeight);
      if (count === 0 && hasBlocksInColumn()) {
        advanceFlow();
        continue;
      }
      if (count === 0 && spaceBefore > 0) {
        spaceBefore = 0;
        continue;
      }
      if (count === 0) {
        // A single item is taller than the page: place it anyway.
        count = 1;
        height = items[index].height;
      }
      page.blocks.push({
        block: part(items, index, count),
        whole: index === 0 ? whole : undefined,
        offset: used + spaceBefore,
        height: leadHeight + height,
        start: index,
        ...(column > 0 ? { column } : {}),
      });
      index += count;
      used += spaceBefore + leadHeight + height;
      spaceBefore = 0;
    }
  };

  for (const block of blocks) {
    if (block.kind === 'pageBreak') {
      if (page.blocks.length > 0 || column > 0) newPage();
      continue;
    }

    if (block.kind === 'text') {
      placeSplittable(
        block.lines,
        block.spaceBefore,
        0,
        block,
        (lines, index, count) => ({ ...block, lines: lines.slice(index, index + count) }),
      );
      used += block.spaceAfter;
      continue;
    }

    if (block.kind === 'toc') {
      placeSplittable(
        block.rows,
        block.spaceBefore,
        block.leadHeight,
        undefined,
        (rows, index, count) => ({ ...block, rows: rows.slice(index, index + count) }),
      );
      used += block.spaceAfter;
      continue;
    }

    if (block.kind === 'table') {
      const table = block.table;
      // The header row leads every part of the table. A table of a header
      // alone has no row to repeat it above.
      const header = table.rows.length > 1 && table.rows[0]?.header ? table.rows[0] : undefined;
      const body = header ? table.rows.slice(1) : table.rows;
      placeSplittable(
        body,
        block.spaceBefore,
        header ? header.height : 0,
        undefined,
        (rows, index, count) => {
          const part = rows.slice(index, index + count);
          return { ...block, table: { ...table, rows: linkMerged(header ? [header, ...part] : part) } };
        },
      );
      used += block.spaceAfter;
      continue;
    }

    if (block.kind === 'image') {
      let height = block.image.height + (block.image.caption ? 14 : 0);
      if (used + block.spaceBefore + height > limit) {
        if (hasBlocksInColumn()) advanceFlow();
        const free = limit - block.spaceBefore;
        if (height > free && free > 0) {
          const factor = free / height;
          block.image.width *= factor;
          block.image.height *= factor;
          height = free;
        }
      }
      page.blocks.push({ block, offset: used + block.spaceBefore, height, start: 0, ...(column > 0 ? { column } : {}) });
      used += block.spaceBefore + height + block.spaceAfter;
      continue;
    }

    if (block.kind === 'signature') {
      const height = block.signature.height;
      if (used + block.spaceBefore + height > limit && hasBlocksInColumn()) advanceFlow();
      page.blocks.push({ block, offset: used + block.spaceBefore, height, start: 0, ...(column > 0 ? { column } : {}) });
      used += block.spaceBefore + height + block.spaceAfter;
      continue;
    }

    // A horizontal rule.
    if (used + block.spaceBefore + 1 > limit) advanceFlow();
    page.blocks.push({ block, offset: used + block.spaceBefore, height: 1, start: 0, ...(column > 0 ? { column } : {}) });
    used += block.spaceBefore + 1 + block.spaceAfter;
  }

  pages.push(page);
  return pages;
}
