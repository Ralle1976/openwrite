import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportDocxBytes } from '../src/core/docxCodec';
import { exportOdtBytes } from '../src/core/odtCodec';
import { serializeBlockHtml } from '../src/core/htmlSerializer';
import { hasHeaderRow, isHeaderCells } from '../src/core/tableHeader';
import type { TipTapNode } from '../src/types/document';

function cell(text: string, type = 'tableCell'): TipTapNode {
  return { type, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
}

function table(rows: TipTapNode[][]): TipTapNode {
  return { type: 'table', content: rows.map((cells) => ({ type: 'tableRow', content: cells })) };
}

const headRow = [cell('Head A', 'tableHeader'), cell('Head B', 'tableHeader')];
const bodyRow = [cell('Body A'), cell('Body B')];
const withHeader = table([headRow, bodyRow, bodyRow]);
const withoutHeader = table([bodyRow, bodyRow, bodyRow]);
const halfHeader = table([[cell('Head A', 'tableHeader'), cell('Body B')], bodyRow]);

async function documentXml(bytes: Uint8Array, name: string): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  return zip.file(name)!.async('string');
}

describe('The header cell is the only source of the header row (AT-F30)', () => {
  it('is a header row only when every cell of the first row is a header cell', () => {
    expect(hasHeaderRow(withHeader.content)).toBe(true);
    expect(hasHeaderRow(withoutHeader.content)).toBe(false);
    expect(hasHeaderRow(halfHeader.content)).toBe(false);
    expect(hasHeaderRow([])).toBe(false);
    expect(hasHeaderRow(undefined)).toBe(false);
    expect(isHeaderCells(['tableHeader', 'tableHeader'])).toBe(true);
    expect(isHeaderCells(['tableHeader', 'tableCell'])).toBe(false);
    expect(isHeaderCells([])).toBe(false);
  });
});

describe('The Word export repeats only the marked header row (AT-F30)', () => {
  it('writes the flag for a table with a header row', async () => {
    const xml = await documentXml(await exportDocxBytes('Header', { type: 'doc', content: [withHeader] }), 'word/document.xml');

    expect((xml.match(/<w:tblHeader\/>/g) ?? []).length).toBe(1);
  });

  it('writes no flag for a table without a header row', async () => {
    const xml = await documentXml(await exportDocxBytes('Body', { type: 'doc', content: [withoutHeader] }), 'word/document.xml');

    expect(xml).not.toContain('w:tblHeader');
    // The shading of a header row belongs to its header cells, not to the
    // first row of any table.
    expect(xml).not.toContain('w:fill="F3F1EC"');
  });

  it('treats a half header row as a body row and shades its header cell', async () => {
    const xml = await documentXml(await exportDocxBytes('Half', { type: 'doc', content: [halfHeader] }), 'word/document.xml');

    expect(xml).not.toContain('w:tblHeader');
    expect((xml.match(/w:fill="F3F1EC"/g) ?? []).length).toBe(1);
  });
});

describe('The standalone HTML export groups only the marked header row (AT-F30)', () => {
  it('opens a thead for a header row', () => {
    const html = serializeBlockHtml(withHeader);

    expect(html).toContain('<thead><tr><th');
    expect(html).toContain('</thead>');
    expect((html.match(/<th[\s>]/g) ?? []).length).toBe(2);
  });

  it('leaves a table without a header row without a thead', () => {
    const html = serializeBlockHtml(withoutHeader);

    expect(html).not.toContain('<thead');
    expect((html.match(/<td[\s>]/g) ?? []).length).toBe(6);
  });

  it('keeps a header cell of a body row a th inside the tbody', () => {
    const html = serializeBlockHtml(halfHeader);

    expect(html).not.toContain('<thead');
    expect(html).toContain('<tbody>');
    expect((html.match(/<th[\s>]/g) ?? []).length).toBe(1);
  });
});

describe('The OpenDocument export repeats only the marked header row (AT-F30)', () => {
  it('wraps the header row in table-header-rows', async () => {
    const xml = await documentXml(await exportOdtBytes('Header', { type: 'doc', content: [withHeader] }), 'content.xml');

    expect((xml.match(/<table:table-header-rows>/g) ?? []).length).toBe(1);
  });

  it('writes no header rows for a table without a header row', async () => {
    const xml = await documentXml(await exportOdtBytes('Body', { type: 'doc', content: [withoutHeader] }), 'content.xml');

    expect(xml).not.toContain('table:table-header-rows');
    expect(xml).not.toContain('table:style-name="TableCellHeader"');
  });

  it('gives a header cell its header style outside a header row', async () => {
    const xml = await documentXml(await exportOdtBytes('Half', { type: 'doc', content: [halfHeader] }), 'content.xml');

    expect(xml).not.toContain('table:table-header-rows');
    expect((xml.match(/table:style-name="TableCellHeader"/g) ?? []).length).toBe(1);
  });
});
