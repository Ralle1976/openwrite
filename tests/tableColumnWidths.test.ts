import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportDocxBytes } from '../src/core/docxCodec';
import { exportOdtBytes } from '../src/core/odtCodec';
import { serializeBlockHtml } from '../src/core/htmlSerializer';
import { layoutTable } from '../src/core/pdf/tableLayout';
import {
  columnWidthsMm,
  firstRowColumnWidthsPx,
  mmColumnWidthsPx,
  mmModelIntact,
  spanColumnWidthsMm,
  tableColumnShares,
  tableColumnWidths,
  tableColumnWidthsMm,
} from '../src/core/tableGrid';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { TipTapNode } from '../src/types/document';

/** The width of the text area of an A4 page, in twips. */
const TEXT_WIDTH_TWIPS = 9638;

/** A table whose columns the writer resized. */
function tableWithShares(shares: number[], widths: number[]): TipTapNode {
  return {
    type: 'table',
    attrs: { colWidths: shares },
    content: [
      {
        type: 'tableRow',
        content: widths.map((width, index) => ({
          type: 'tableCell',
          attrs: { colwidth: [width] },
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: `Cell ${index + 1}` }],
            },
          ],
        })),
      },
      {
        type: 'tableRow',
        content: widths.map((_, index) => ({
          type: 'tableCell',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: `Row ${index + 1}` }],
            },
          ],
        })),
      },
    ],
  };
}

/** A table the writer never resized. */
const PLAIN_TABLE: TipTapNode = {
  type: 'table',
  content: [
    {
      type: 'tableRow',
      content: ['A', 'B'].map((text) => ({
        type: 'tableCell',
        content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
      })),
    },
  ],
};

async function unzip(bytes: Uint8Array, name: string): Promise<string> {
  const zip = await JSZip.loadAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  );
  const file = zip.file(name);
  if (!file) throw new Error(`${name} is missing from the archive`);
  return file.async('string');
}

describe('the column widths of a table', () => {
  it('reads the widths of the resized column from the first row', () => {
    const widths = tableColumnWidths(tableWithShares([75, 25], [300, 100]).content ?? []);
    expect(widths).toEqual([300, 100]);
  });

  it('has no width for a table the writer never resized', () => {
    const widths = tableColumnWidths(PLAIN_TABLE.content ?? []);
    expect(widths).toEqual([null, null]);
  });

  it('shares the width of the table the way the editor shows it', () => {
    const shares = tableColumnShares(tableWithShares([75, 25], [300, 100]));
    expect(shares).toEqual([0.75, 0.25]);
  });

  it('has no shares for a table the writer never resized', () => {
    expect(tableColumnShares(PLAIN_TABLE)).toBeNull();
  });

  it('keeps the widths in the Word file', async () => {
    const bytes = await exportDocxBytes(
      'Widths',
      { type: 'doc', content: [tableWithShares([75, 25], [300, 100])] },
      undefined,
      DEFAULT_PAGE_SETUP,
    );
    const xml = await unzip(bytes, 'word/document.xml');

    // The grid of the table carries the width of every column.
    expect((xml.match(/<w:gridCol /g) ?? []).length).toBe(2);
    // Every cell carries the width of its column.
    expect((xml.match(/<w:tcW /g) ?? []).length).toBe(4);

    const grid = [...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => Number(m[1]));
    // The wider column keeps the wider share of the table.
    expect(grid[0]).toBeGreaterThan(grid[1]);
    // The widths fill the text width of the page.
    expect(grid[0] + grid[1]).toBe(TEXT_WIDTH_TWIPS);
    // The shares of the editor are the shares of the file.
    expect(grid[0] / TEXT_WIDTH_TWIPS).toBeCloseTo(0.75, 2);
  });

  it('keeps the widths in the OpenDocument file', async () => {
    const bytes = await exportOdtBytes(
      'Widths',
      { type: 'doc', content: [tableWithShares([75, 25], [300, 100])] },
      undefined,
      DEFAULT_PAGE_SETUP,
    );
    const content = await unzip(bytes, 'content.xml');

    expect((content.match(/<table:table-column /g) ?? []).length).toBe(2);
    expect(content).toMatch(/table:style-name="TableCol_/);

    // The style of a column carries its width in millimetres.
    const widths = [...content.matchAll(/style:column-width="([\d.]+)mm"/g)].map((m) => Number(m[1]));
    expect(widths.length).toBe(2);
    expect(widths[0]).toBeGreaterThan(widths[1]);
    expect(widths[0] + widths[1]).toBeCloseTo(170, 0);
  });

  it('keeps the widths in the HTML export', () => {
    const html = serializeBlockHtml(tableWithShares([75, 25], [300, 100]));

    expect(html).toMatch(/<colgroup>/);
    expect((html.match(/<col /g) ?? []).length).toBe(2);
    const widths = [...html.matchAll(/<col style="width:([\d.]+)%"/g)].map((m) => Number(m[1]));
    expect(widths[0]).toBeCloseTo(75, 1);
    expect(widths[0] + widths[1]).toBeCloseTo(100, 1);
  });

  it('keeps the widths in the PDF', () => {
    const laid = layoutTable(tableWithShares([75, 25], [300, 100]), 500);

    expect(laid.columnWidths[0]).toBeCloseTo(375, 1);
    expect(laid.columnWidths[1]).toBeCloseTo(125, 1);
  });

  it('lays a table without widths out evenly', () => {
    const laid = layoutTable(PLAIN_TABLE, 500);

    expect(laid.columnWidths).toEqual([250, 250]);
  });

  it('writes a table without widths the way it did before', async () => {
    const docx = await exportDocxBytes(
      'Plain',
      { type: 'doc', content: [PLAIN_TABLE] },
      undefined,
      DEFAULT_PAGE_SETUP,
    );
    const xml = await unzip(docx, 'word/document.xml');
    // No column widths: the table keeps the share of the page it had.
    expect(xml).not.toMatch(/<w:tcW /);
    expect(xml).toMatch(/<w:tblW w:type="pct" w:w="5000"\/>/);

    const html = serializeBlockHtml(PLAIN_TABLE);
    expect(html).not.toMatch(/<colgroup>/);
  });
});

describe('the absolute widths of the columns in millimetres (AT-F30)', () => {
  /**
   * A two-column table that carries the millimetre model. `firstRowPx` is the
   * pixel width of every first-row cell; it defaults to the mirror the
   * transaction of the width control writes.
   */
  function tableWithMmWidths(
    widthsMm: number[],
    colWidthsPx?: number[] | null,
    firstRowPx?: number[] | null,
  ): TipTapNode {
    const px = firstRowPx ?? mmColumnWidthsPx(widthsMm, 96 / 25.4);
    return {
      type: 'table',
      attrs: { colWidthsMm: widthsMm, colWidthsPx: colWidthsPx === undefined ? px : colWidthsPx },
      content: [
        {
          type: 'tableRow',
          content: widthsMm.map((_, index) => ({
            type: 'tableCell',
            attrs: { colwidth: [px[index]] },
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: `Cell ${index + 1}` }] },
            ],
          })),
        },
        {
          type: 'tableRow',
          content: widthsMm.map((_, index) => ({
            type: 'tableCell',
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: `Row ${index + 1}` }] },
            ],
          })),
        },
      ],
    };
  }

  it('reads the model only when it covers the grid with positive widths', () => {
    expect(tableColumnWidthsMm(tableWithMmWidths([40, 130]))).toEqual([40, 130]);
    // A model that does not cover the grid, for example a column came or went.
    const short = tableWithMmWidths([40, 130]);
    short.attrs = { ...short.attrs, colWidthsMm: [40] };
    expect(tableColumnWidthsMm(short)).toBeNull();
    expect(tableColumnWidthsMm(tableWithMmWidths([40, 0]))).toBeNull();
    expect(tableColumnWidthsMm(tableWithMmWidths([40, Number.NaN]))).toBeNull();
    expect(tableColumnWidthsMm(PLAIN_TABLE)).toBeNull();
  });

  it('flattens the pixels of the first row into one width per column', () => {
    expect(firstRowColumnWidthsPx(tableWithMmWidths([40, 130], null, [151, 491]))).toEqual([151, 491]);
    expect(firstRowColumnWidthsPx(tableWithMmWidths([40, 130], null, [151]))).toBeNull();
    expect(firstRowColumnWidthsPx(PLAIN_TABLE)).toBeNull();
  });

  it('knows the millimetre width of every column of the current state', () => {
    // The model wins, whatever total the caller offers.
    expect(columnWidthsMm(tableWithMmWidths([40, 130]), 500)).toEqual([40, 130]);
    // Without a model, the proportions scale onto the total.
    expect(columnWidthsMm(tableWithShares([75, 25], [300, 100]), 170)).toEqual([127.5, 42.5]);
    // Without proportions either, the total is shared equally.
    expect(columnWidthsMm(PLAIN_TABLE, 170)).toEqual([85, 85]);
  });

  it('sets a span of columns to a new width, shared by their current widths', () => {
    expect(spanColumnWidthsMm([40, 130], 0, 1, 60)).toEqual([60, 130]);
    expect(spanColumnWidthsMm([10, 30], 0, 2, 80)).toEqual([20, 60]);
    // A span that is out of the array changes nothing.
    expect(spanColumnWidthsMm([40, 130], 2, 1, 60)).toEqual([40, 130]);
  });

  it('mirrors the millimetre widths in pixels for the scale it is given', () => {
    expect(mmColumnWidthsPx([40, 130], 3.78)).toEqual([151, 491]);
    expect(mmColumnWidthsPx([40], 0.01)).toEqual([1]);
  });

  it('keeps the model while the first row mirrors it, and drops it the moment it does not', () => {
    expect(mmModelIntact(tableWithMmWidths([40, 130]))).toBe(true);
    // The writer dragged a handle: the first row no longer mirrors the model.
    expect(mmModelIntact(tableWithMmWidths([40, 130], null, [120, 491]))).toBe(false);
    // A mirror that does not cover the grid, or none at all.
    expect(mmModelIntact(tableWithMmWidths([40, 130], [151], [151, 491]))).toBe(false);
    expect(mmModelIntact(tableWithMmWidths([40, 130], null, [151, 491]))).toBe(false);
    expect(mmModelIntact(PLAIN_TABLE)).toBe(false);
  });

  it('keeps the millimetre widths in the Word file', async () => {
    const bytes = await exportDocxBytes(
      'MmWidths',
      { type: 'doc', content: [tableWithMmWidths([40, 130])] },
      undefined,
      DEFAULT_PAGE_SETUP,
    );
    const xml = await unzip(bytes, 'word/document.xml');

    // 40 mm are round(40 x 56.6929) = 2268 twips; the table is as wide as the
    // sum of its columns instead of the width of the page.
    const grid = [...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => Number(m[1]));
    expect(grid).toEqual([2268, 7370]);
    expect(xml).toMatch(/<w:tblW w:type="dxa" w:w="9638"\/>/);
    expect((xml.match(/<w:tcW /g) ?? []).length).toBe(4);
  });

  it('keeps the millimetre widths in the OpenDocument file', async () => {
    const bytes = await exportOdtBytes(
      'MmWidths',
      { type: 'doc', content: [tableWithMmWidths([40, 130])] },
      undefined,
      DEFAULT_PAGE_SETUP,
    );
    const content = await unzip(bytes, 'content.xml');

    const widths = [...content.matchAll(/style:column-width="([\d.]+)mm"/g)].map((m) => Number(m[1]));
    expect(widths).toEqual([40, 130]);
  });

  it('keeps the millimetre widths in the HTML export', () => {
    const html = serializeBlockHtml(tableWithMmWidths([40, 130]));

    expect(html).toContain('<col style="width:40mm">');
    expect(html).toContain('<col style="width:130mm">');
  });

  it('keeps the millimetre widths in the PDF', () => {
    const laid = layoutTable(tableWithMmWidths([40, 130]), 500);

    // Millimetres in points: 40 mm are 113.39 pt.
    expect(laid.columnWidths[0]).toBeCloseTo(113.39, 1);
    expect(laid.columnWidths[1]).toBeCloseTo(368.5, 1);
  });
});
