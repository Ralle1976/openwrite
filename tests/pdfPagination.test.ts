/**
 * The pages of a long document: nothing reaches below the content area, a
 * line or a row that does not fit moves to the next page, and the header row
 * of a table is repeated above every part the table is split into.
 */
import { describe, expect, it } from 'vitest';
import type { LaidBlock } from '../src/core/pdf/layout';
import { paginate, type PdfPage, type PdfPageGeometry } from '../src/core/pdf/pagination';
import type { LaidCell, LaidRow } from '../src/core/pdf/tableLayout';
import type { Line, TextStyleSpec } from '../src/core/pdf/textLayout';

const STYLE: TextStyleSpec = {
  font: { family: 'sans', bold: false, italic: false },
  size: 11,
  color: '#000000',
  underline: false,
  strike: false,
};

const line = (value: string, height: number): Line => ({
  segments: [{ text: value, style: STYLE }],
  width: 0,
  height,
  wrapped: false,
});

/** A paragraph of lines of the given heights, numbered by name. */
const textBlock = (name: string, ...heights: number[]): LaidBlock => ({
  kind: 'text',
  lines: heights.map((height, index) => line(`${name} ${index + 1}`, height)),
  align: 'left',
  spaceBefore: 0,
  spaceAfter: 0,
  indent: 0,
});

/** A row of one cell; the options turn it into a header row or a placeholder of a merge. */
const tableRowOf = (value: string, height: number, options: Partial<LaidCell> = {}): LaidRow => ({
  height,
  header: options.isHeader === true,
  cells: [
    {
      colSpan: 1,
      rowSpan: 1,
      startCol: 0,
      lines: [line(value, height - 6)],
      width: 400,
      background: null,
      borderColor: null,
      borderWidth: 1,
      borderStyle: 'solid',
      continuation: false,
      mergedAbove: false,
      isHeader: false,
      align: 'left',
      ...options,
    },
  ],
});

const tableBlock = (...rows: LaidRow[]): LaidBlock => ({
  kind: 'table',
  table: { rows, columnWidths: [400] },
  spaceBefore: 0,
  spaceAfter: 0,
});

/** A page with a content area of the given height and no bands. */
const geometryOf = (contentHeight: number): PdfPageGeometry => ({
  width: 500,
  height: contentHeight + 100,
  marginTop: 50,
  marginRight: 50,
  marginBottom: 50,
  marginLeft: 50,
  contentWidth: 400,
  contentHeight,
  headerHeight: 0,
  footerHeight: 0,
});

/** The texts of a page, in reading order. */
function textsOf(page: PdfPage): string[] {
  return page.blocks.flatMap((placed) => {
    const { block } = placed;
    if (block.kind === 'text') return block.lines.map((item) => item.segments[0].text);
    if (block.kind === 'table') {
      return block.table.rows.map((item) => item.cells[0].lines[0].segments[0].text);
    }
    return [];
  });
}

/** True when no part of the page reaches below the content area. */
const fits = (page: PdfPage, geometry: PdfPageGeometry): boolean =>
  page.blocks.every((placed) => placed.offset + placed.height <= geometry.contentHeight + 1e-6);

describe('the pages of a long document', () => {
  it('splits a long paragraph over the pages without overfilling one', () => {
    const geometry = geometryOf(100);
    const pages = paginate([textBlock('Zeile', 40, 40, 40, 40)], geometry);

    expect(pages.map(textsOf)).toEqual([
      ['Zeile 1', 'Zeile 2'],
      ['Zeile 3', 'Zeile 4'],
    ]);
    expect(pages.every((page) => fits(page, geometry))).toBe(true);
  });

  it('starts a block on the next page when it does not fit', () => {
    const pages = paginate([textBlock('Vor', 80), textBlock('Danach', 40)], geometryOf(100));

    expect(pages.map(textsOf)).toEqual([['Vor 1'], ['Danach 1']]);
  });

  it('places a line that is taller than the page anyway, and goes on after it', () => {
    const pages = paginate([textBlock('Lang', 150, 40), textBlock('Kurz', 30)], geometryOf(100));

    expect(pages.map(textsOf)).toEqual([['Lang 1'], ['Lang 2', 'Kurz 1']]);
  });

  it('repeats the header row above every part of a table', () => {
    const header = tableRowOf('Kopf', 20, { isHeader: true });
    const body = [30, 30, 30, 30, 30].map((height, index) => tableRowOf(`Zeile ${index + 1}`, height));

    const pages = paginate([tableBlock(header, ...body)], geometryOf(100));

    expect(pages.map(textsOf)).toEqual([
      ['Kopf', 'Zeile 1', 'Zeile 2'],
      ['Kopf', 'Zeile 3', 'Zeile 4'],
      ['Kopf', 'Zeile 5'],
    ]);
  });

  it('never leaves the header row alone at the bottom of a page', () => {
    const header = tableRowOf('Kopf', 20, { isHeader: true });
    const rows = [tableRowOf('Zeile 1', 30), tableRowOf('Zeile 2', 50)];

    // Below 55 points of text the header would fit, its first row would not.
    const pages = paginate([textBlock('Vor', 55), tableBlock(header, ...rows)], geometryOf(100));

    expect(pages.map(textsOf)).toEqual([['Vor 1'], ['Kopf', 'Zeile 1', 'Zeile 2']]);
  });

  it('keeps a table of a header row alone as it is', () => {
    const header = tableRowOf('Kopf', 20, { isHeader: true });

    expect(paginate([tableBlock(header)], geometryOf(100)).map(textsOf)).toEqual([['Kopf']]);
  });

  it('splits a table without a header row without repeating its first row', () => {
    const rows = [30, 30, 30, 30].map((height, index) => tableRowOf(`Zeile ${index + 1}`, height));

    expect(paginate([tableBlock(...rows)], geometryOf(100)).map(textsOf)).toEqual([
      ['Zeile 1', 'Zeile 2', 'Zeile 3'],
      ['Zeile 4'],
    ]);
  });

  it('closes a merged cell on both pages when it crosses a page break', () => {
    const origin = tableRowOf('Zusammengefasst', 30, { rowSpan: 2 });
    const placeholder = tableRowOf('', 30, { continuation: true, mergedAbove: true });
    const geometry = geometryOf(100);

    const cellOf = (page: PdfPage, rowIndex: number): LaidCell => {
      const { block } = page.blocks[0];
      if (block.kind !== 'table') throw new Error('the block is not a table');
      return block.table.rows[rowIndex].cells[0];
    };

    // On one page the cell below draws nothing: the cell above frames the merge.
    const together = paginate([tableBlock(origin, placeholder, tableRowOf('Danach', 30))], geometry);
    expect(together).toHaveLength(1);
    expect(cellOf(together[0], 1).mergedAbove).toBe(true);

    const split = paginate(
      [tableBlock(tableRowOf('Vorher', 60), origin, placeholder, tableRowOf('Danach', 30))],
      geometry,
    );
    expect(split.map(textsOf)).toEqual([
      ['Vorher', 'Zusammengefasst'],
      ['', 'Danach'],
    ]);
    // The placeholder opens the next page and draws the part of its own page.
    expect(cellOf(split[1], 0).mergedAbove).toBe(false);
  });
});
