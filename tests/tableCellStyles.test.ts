import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { serializeBlockHtml } from '../src/core/htmlSerializer';
import { layoutTable } from '../src/core/pdf/tableLayout';
import {
  borderWidthFromPoints,
  cellPaddingFromSidesMm,
  readBorderStyle,
  readBorderWidth,
  readCellColor,
  readCellPaddingMm,
} from '../src/core/tableCellStyle';
import type { TipTapNode } from '../src/types/document';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function unzip(bytes: Uint8Array, name: string): Promise<string> {
  const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
  const file = zip.file(name);
  if (!file) throw new Error(`${name} is missing from the archive`);
  return file.async('string');
}

/** Rewrite one entry of a zip archive and return the bytes of the new file. */
async function withPatchedEntry(
  bytes: Uint8Array,
  name: string,
  patch: (content: string) => string,
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
  const entry = zip.file(name);
  if (!entry) throw new Error(`${name} is missing from the archive`);
  zip.file(name, patch(await entry.async('string')));
  return zip.generateAsync({ type: 'uint8array' });
}

function cell(text: string, attrs: Record<string, unknown> = {}): TipTapNode {
  return {
    type: 'tableCell',
    attrs,
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function header(text: string, attrs: Record<string, unknown> = {}): TipTapNode {
  return { ...cell(text, attrs), type: 'tableHeader' };
}

function table(rows: TipTapNode[][], withHeader = false): TipTapNode {
  return {
    type: 'table',
    content: rows.map((cells, index) => ({
      type: 'tableRow',
      content: withHeader && index === 0 ? cells.map((c) => header(c.content?.[0]?.content?.[0]?.text ?? '', c.attrs)) : cells,
    })),
  };
}

/** A table with a merged cell, a shaded cell and a bordered cell. */
const styledTable = table(
  [
    [cell('Wide', { colspan: 2 }), cell('Third')],
    [cell('Tall', { rowspan: 2 }), cell('Shaded', { background: '#f3f1ec' }), cell('Framed', { borderColor: '#1f5e4b', borderStyle: 'dashed', borderWidth: '2px' })],
    [cell('Second'), cell('Third row')],
  ],
  true,
);

describe('Cell style helpers (AT-F19)', () => {
  it('keeps only a plain colour', () => {
    expect(readCellColor('#F3F1EC')).toBe('#f3f1ec');
    expect(readCellColor('#fff')).toBe('#ffffff');
    expect(readCellColor('red')).toBeNull();
    expect(readCellColor('url(#gradient)')).toBeNull();
    expect(readCellColor(undefined)).toBeNull();
  });

  it('keeps only a line and a width the editor can draw', () => {
    expect(readBorderStyle('dashed')).toBe('dashed');
    expect(readBorderStyle('wavy')).toBeNull();
    expect(readBorderWidth('2px')).toBe('2px');
    expect(readBorderWidth('7px')).toBeNull();
  });

  it('maps the border widths of the formats onto the widths of the editor', () => {
    expect(borderWidthFromPoints(0.5)).toBe('1px');
    expect(borderWidthFromPoints(1.25)).toBe('2px');
    expect(borderWidthFromPoints(2.5)).toBe('4px');
  });
});

describe('The standalone HTML export carries the cell style (AT-F19)', () => {
  it('writes the spans and the shading of a cell', () => {
    const html = serializeBlockHtml(styledTable);

    expect(html).toContain('colspan="2"');
    expect(html).toContain('rowspan="2"');
    expect(html).toContain('data-background="#f3f1ec"');
    expect(html).toContain('background-color: #f3f1ec');
    expect(html).toContain('data-border-color="#1f5e4b"');
    expect(html).toContain('border-style: dashed');
    expect(html).toContain('border-width: 2px');
  });
});

describe('The OpenDocument export writes spans and cell styles (AT-F19)', () => {
  it('writes the spans of a merged cell and covers the cells below it', async () => {
    const bytes = await exportOdtBytes('Spans', { type: 'doc', content: [styledTable] });
    const zip = await JSZip.loadAsync(bytes);
    const contentXml = await zip.file('content.xml')!.async('string');

    expect(contentXml).toContain('table:number-columns-spanned="2"');
    expect(contentXml).toContain('table:number-rows-spanned="2"');
    expect(contentXml).toContain('<table:covered-table-cell/>');
  });

  it('writes the shading and the border of a cell into a cell style', async () => {
    const bytes = await exportOdtBytes('Styles', { type: 'doc', content: [styledTable] });
    const zip = await JSZip.loadAsync(bytes);
    const contentXml = await zip.file('content.xml')!.async('string');

    expect(contentXml).toContain('style:family="table-cell"');
    expect(contentXml).toContain('fo:background-color="#f3f1ec"');
    expect(contentXml).toContain('fo:border="1.25pt dashed #1f5e4b"');
  });

  it('gives a header cell and a body cell their own style', async () => {
    const border = { borderColor: '#1f5e4b', borderStyle: 'solid', borderWidth: '1px' };
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        table([
          [header('Head', border)],
          [cell('Body', border)],
        ]),
      ],
    };
    const bytes = await exportOdtBytes('Styles', doc);
    const zip = await JSZip.loadAsync(bytes);
    const contentXml = await zip.file('content.xml')!.async('string');

    // Two styles, one per base style: a body cell never inherits the
    // background of the header row.
    expect(
      (contentXml.match(/style:family="table-cell" style:parent-style-name="TableCellHeader"/g) ?? []).length,
    ).toBe(1);
    expect(
      (contentXml.match(/style:family="table-cell" style:parent-style-name="TableCellBody"/g) ?? []).length,
    ).toBe(1);

    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'styles.odt');
    expect((imported.html.match(/data-background="#f3f1ec"/g) ?? []).length).toBe(1);
  });

  it('writes a cell without a border as a cell without a border', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        table([
          [cell('No border', { borderColor: '#1f5e4b', borderStyle: 'none', borderWidth: '1px' })],
        ]),
      ],
    };
    const bytes = await exportOdtBytes('No border', doc);
    const zip = await JSZip.loadAsync(bytes);
    const contentXml = await zip.file('content.xml')!.async('string');

    expect(contentXml).toContain('fo:border="none"');
    expect(contentXml).not.toContain('fo:border="0.75pt solid');

    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'no-border.odt');
    expect(imported.html).toContain('data-border-style="none"');
  });

  it('counts the columns of the grid, not the cells of a row', async () => {
    const ragged = table([
      [cell('Wide', { colspan: 3 }), cell('Third')],
      [cell('A'), cell('B')],
    ]);
    const bytes = await exportOdtBytes('Grid', { type: 'doc', content: [ragged] });
    const zip = await JSZip.loadAsync(bytes);
    const contentXml = await zip.file('content.xml')!.async('string');

    // The first row spans four columns, the second one only two.
    expect(contentXml).toContain('table:number-columns-repeated="4"');
    expect(contentXml).toContain('<table:table-cell/>');
  });
});

describe('The OpenDocument import reads spans and cell styles (AT-F19)', () => {
  it('reads the spans and the shading back from an exported file', async () => {
    const bytes = await exportOdtBytes('Round-Trip', { type: 'doc', content: [styledTable] });
    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'round-trip.odt');

    expect(imported.html).toContain('colspan="2"');
    expect(imported.html).toContain('rowspan="2"');
    expect(imported.html).toContain('data-background="#f3f1ec"');
    expect(imported.html).toContain('data-border-color="#1f5e4b"');
    expect(imported.html).toContain('data-border-style="dashed"');
    expect(imported.html).toContain('data-border-width="2px"');
  });

  it('reads a table that comes from another office program', async () => {
    const zip = new JSZip();
    zip.file(
      'mimetype',
      'application/vnd.oasis.opendocument.text',
      { compression: 'STORE' },
    );
    zip.file(
      'content.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="CellShaded" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#E8F0EC" fo:border="1pt solid #33691E"/>
    </style:style>
  </office:automatic-styles>
  <office:body>
    <office:text>
      <table:table table:name="Table1">
        <table:table-row>
          <table:table-cell table:style-name="CellShaded" table:number-columns-spanned="2" office:value-type="string"><text:p>Wide</text:p></table:table-cell>
          <table:table-cell office:value-type="string"><text:p>Third</text:p></table:table-cell>
        </table:table-row>
        <table:table-row>
          <table:table-cell table:number-rows-spanned="2" office:value-type="string"><text:p>Tall</text:p></table:table-cell>
          <table:table-cell office:value-type="string"><text:p>Middle</text:p></table:table-cell>
          <table:table-cell office:value-type="string"><text:p>Right</text:p></table:table-cell>
        </table:table-row>
        <table:table-row>
          <table:covered-table-cell/>
          <table:table-cell office:value-type="string"><text:p>Below</text:p></table:table-cell>
          <table:table-cell office:value-type="string"><text:p>Right</text:p></table:table-cell>
        </table:table-row>
      </table:table>
    </office:text>
  </office:body>
</office:document-content>`,
    );
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'foreign.odt');

    expect(imported.html).toContain('colspan="2"');
    expect(imported.html).toContain('rowspan="2"');
    expect(imported.html).toContain('data-background="#e8f0ec"');
    expect(imported.html).toContain('data-border-color="#33691e"');
    expect(imported.html).not.toContain('<table:covered-table-cell');
  });
});

describe('The Word import keeps the header row a header row (AT-F19)', () => {
  const twoRows = table(
    [
      [cell('Head one'), cell('Head two')],
      [cell('Body one'), cell('Body two')],
    ],
    true,
  );

  it('writes the header flag only for the row that repeats', async () => {
    const bytes = await exportDocxBytes('Header', { type: 'doc', content: [twoRows] });
    const zip = await JSZip.loadAsync(bytes);
    const documentXml = await zip.file('word/document.xml')!.async('string');

    // A flag that is switched off still counts as a header row for some
    // readers, so it is not written at all.
    expect(documentXml).not.toContain('w:tblHeader w:val="off"');
    expect((documentXml.match(/<w:tblHeader\/>/g) ?? []).length).toBe(1);
  });

  it('reads a body row as a body row', async () => {
    const bytes = await exportDocxBytes('Header', { type: 'doc', content: [twoRows] });
    const imported = await importDocxBuffer(toArrayBuffer(bytes));

    expect((imported.html.match(/<th[\s>]/g) ?? []).length).toBe(2);
    expect((imported.html.match(/<td[\s>]/g) ?? []).length).toBe(2);
  });

  it('reads a Word file whose header flag is switched off as a body row', async () => {
    const bytes = await exportDocxBytes('Header', { type: 'doc', content: [twoRows] });
    const zip = await JSZip.loadAsync(bytes);
    const patched = new JSZip();
    for (const name of Object.keys(zip.files)) {
      const entry = zip.file(name);
      if (!entry) continue;
      if (name === 'word/document.xml') {
        const documentXml = await entry.async('string');
        patched.file(name, documentXml.replace('<w:tblHeader/>', '<w:tblHeader w:val="off"/>'));
        continue;
      }
      patched.file(name, await entry.async('uint8array'));
    }
    const patchedBytes = await patched.generateAsync({ type: 'uint8array' });
    const imported = await importDocxBuffer(toArrayBuffer(patchedBytes));

    expect((imported.html.match(/<th[\s>]/g) ?? []).length).toBe(0);
    expect((imported.html.match(/<td[\s>]/g) ?? []).length).toBe(4);
  });
});

describe('The Word import reads the shading of a cell (AT-F19)', () => {
  it('reads the shading and the border back from an exported file', async () => {
    const bytes = await exportDocxBytes('Styles', { type: 'doc', content: [styledTable] });
    const imported = await importDocxBuffer(toArrayBuffer(bytes));

    expect(imported.html).toContain('data-background="#f3f1ec"');
    expect(imported.html).toContain('data-border-color="#1f5e4b"');
    expect(imported.html).toContain('data-border-style="dashed"');
  });

  it('reads the spans of a merged cell back from an exported file', async () => {
    const bytes = await exportDocxBytes('Spans', { type: 'doc', content: [styledTable] });
    const imported = await importDocxBuffer(toArrayBuffer(bytes));

    expect(imported.html).toContain('colspan="2"');
    expect(imported.html).toContain('rowspan="2"');
  });
});

describe('The padding of a cell (AT-F30)', () => {
  const paddedTable = table([
    [cell('Padded', { paddingMm: 4 }), cell('Plain')],
  ]);

  const plainTable = table([[cell('One'), cell('Two')]]);

  it('keeps only a padding inside the range', () => {
    expect(readCellPaddingMm(4)).toBe(4);
    expect(readCellPaddingMm(0)).toBe(0);
    expect(readCellPaddingMm(20)).toBe(20);
    expect(readCellPaddingMm(25)).toBe(20);
    expect(readCellPaddingMm(-1)).toBeNull();
    expect(readCellPaddingMm(Number.NaN)).toBeNull();
    expect(readCellPaddingMm('4')).toBeNull();
  });

  it('reads the mean of the sides a file writes', () => {
    expect(cellPaddingFromSidesMm([2, 4, 6, 8])).toBe(5);
    expect(cellPaddingFromSidesMm([2, 2])).toBe(2);
    expect(cellPaddingFromSidesMm([30, 30])).toBe(20);
    expect(cellPaddingFromSidesMm([])).toBeNull();
  });

  it('carries the padding into the standalone HTML', () => {
    const html = serializeBlockHtml(paddedTable);

    expect(html).toContain('data-padding-mm="4"');
    expect(html).toContain('padding: 4mm');
    expect(html).toContain('<td><p>Plain</p></td>');
  });

  it('writes the padding of a cell into the Word file, and only there', async () => {
    const bytes = await exportDocxBytes('Padding', { type: 'doc', content: [paddedTable] });
    const xml = await unzip(bytes, 'word/document.xml');

    // 4 mm are round(4 × 56.6929) = 227 twips, on every side.
    expect(xml).toContain(
      '<w:tcMar><w:top w:type="dxa" w:w="227"/><w:left w:type="dxa" w:w="227"/><w:bottom w:type="dxa" w:w="227"/><w:right w:type="dxa" w:w="227"/></w:tcMar>',
    );
    expect((xml.match(/<w:tcMar>/g) ?? []).length).toBe(1);
  });

  it('writes a cell without padding the way it did before', async () => {
    const bytes = await exportDocxBytes('Plain', { type: 'doc', content: [plainTable] });
    const xml = await unzip(bytes, 'word/document.xml');

    expect(xml).not.toContain('<w:tcMar>');
  });

  it('reads the padding back from a Word file it wrote', async () => {
    const bytes = await exportDocxBytes('Padding', { type: 'doc', content: [paddedTable] });
    const imported = await importDocxBuffer(toArrayBuffer(bytes));

    expect(imported.html).toContain('data-padding-mm="4"');
  });

  it('reads the mean of the sides of a Word file another program wrote', async () => {
    const bytes = await exportDocxBytes('Padding', { type: 'doc', content: [paddedTable] });
    const patched = await withPatchedEntry(bytes, 'word/document.xml', (xml) =>
      xml.replace(
        /<w:tcMar>.*?<\/w:tcMar>/s,
        '<w:tcMar><w:top w:type="dxa" w:w="113"/><w:left w:type="dxa" w:w="227"/><w:bottom w:type="dxa" w:w="341"/><w:right w:type="dxa" w:w="454"/></w:tcMar>',
      ),
    );
    const imported = await importDocxBuffer(toArrayBuffer(patched));

    // The mean of 2, 4, 6 and 8 mm, rounded to a tenth.
    expect(imported.html).toContain('data-padding-mm="5"');
  });

  it('drops a padding a Word file writes in a unit the editor does not read', async () => {
    const bytes = await exportDocxBytes('Padding', { type: 'doc', content: [paddedTable] });
    const patched = await withPatchedEntry(bytes, 'word/document.xml', (xml) =>
      xml.replaceAll('w:type="dxa"', 'w:type="pct"'),
    );
    const imported = await importDocxBuffer(toArrayBuffer(patched));

    expect(imported.html).not.toContain('data-padding-mm');
  });

  it('clamps a padding beyond the range of the editor', async () => {
    const bytes = await exportDocxBytes('Padding', { type: 'doc', content: [paddedTable] });
    const patched = await withPatchedEntry(bytes, 'word/document.xml', (xml) =>
      xml.replaceAll('w:w="227"', 'w:w="2000"'),
    );
    const imported = await importDocxBuffer(toArrayBuffer(patched));

    expect(imported.html).toContain('data-padding-mm="20"');
  });

  it('writes the padding of a cell into an own style of the OpenDocument file', async () => {
    const bytes = await exportOdtBytes('Padding', { type: 'doc', content: [paddedTable] });
    const content = await unzip(bytes, 'content.xml');

    expect(content).toContain(
      '<style:style style:name="TableCellBody_pad4" style:family="table-cell" style:parent-style-name="TableCellBody"><style:table-cell-properties fo:padding="4mm"/></style:style>',
    );
    expect(content).toContain('table:style-name="TableCellBody_pad4"');
    // A cell without a padding keeps the shared body style of the file.
    expect(content).toContain('table:style-name="TableCellBody"');
  });

  it('lets a padded cell keep its border in the OpenDocument file', async () => {
    const framed = table([
      [
        cell('Framed', {
          borderColor: '#1f5e4b',
          borderStyle: 'solid',
          borderWidth: '1px',
          paddingMm: 2.5,
        }),
      ],
    ]);
    const bytes = await exportOdtBytes('Framed', { type: 'doc', content: [framed] });
    const content = await unzip(bytes, 'content.xml');

    // The padding style inherits from the border style the registry built.
    expect(content).toMatch(
      /style:name="(Cell_[^"]+)_pad2_5" [^>]*style:parent-style-name="\1"/,
    );
    expect(content).toContain('fo:padding="2.5mm"');
    expect(content).toContain('fo:border="0.75pt solid #1f5e4b"');
  });

  it('reads the padding back from an OpenDocument file it wrote', async () => {
    const bytes = await exportOdtBytes('Padding', { type: 'doc', content: [paddedTable] });
    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'padding.odt');

    expect(imported.html).toContain('data-padding-mm="4"');
    // Only the padded cell carries one.
    expect((imported.html.match(/data-padding-mm=/g) ?? []).length).toBe(1);
  });

  it('reads a padding another office program wrote, but not the one of the stock styles', async () => {
    const zip = new JSZip();
    zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
    zip.file(
      'content.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="CellPadded" style:family="table-cell">
      <style:table-cell-properties fo:padding="2.5mm"/>
    </style:style>
    <style:style style:name="TableCellBody" style:family="table-cell">
      <style:table-cell-properties fo:padding="1.8mm" fo:border="0.5pt solid #D4CFC7"/>
    </style:style>
  </office:automatic-styles>
  <office:body>
    <office:text>
      <table:table table:name="Table1">
        <table:table-row>
          <table:table-cell table:style-name="CellPadded" office:value-type="string"><text:p>Wide</text:p></table:table-cell>
          <table:table-cell table:style-name="TableCellBody" office:value-type="string"><text:p>Plain</text:p></table:table-cell>
        </table:table-row>
      </table:table>
    </office:text>
  </office:body>
</office:document-content>`,
    );
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'foreign-padding.odt');

    expect(imported.html).toContain('data-padding-mm="2.5"');
    // The padding of the stock style is the default look, not a value a writer set.
    expect((imported.html.match(/data-padding-mm=/g) ?? []).length).toBe(1);
  });

  it('lays a padded cell out with its padding as the inset of the PDF', () => {
    const laid = layoutTable(paddedTable, 500);
    const padded = laid.rows[0].cells[0];
    const plain = laid.rows[0].cells[1];

    // 4 mm in points: 4 * 72 / 25.4.
    expect(padded.paddingX).toBeCloseTo(11.34, 1);
    expect(padded.paddingY).toBeCloseTo(11.34, 1);
    // A cell without a padding keeps the inset the table had before.
    expect(plain.paddingX).toBe(5);
    expect(plain.paddingY).toBe(3);

    // One line of 11 pt at 1.35 line height, plus the inset top and bottom.
    expect(laid.rows[0].height).toBeCloseTo(11 * 1.35 + 2 * 11.34, 1);
  });
});
