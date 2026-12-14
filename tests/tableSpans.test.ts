import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportDocxBytes } from '../src/core/docxCodec';
import { buildTableGrid } from '../src/core/tableGrid';
import { serializeBlockHtml } from '../src/core/htmlSerializer';
import type { TipTapNode } from '../src/types/document';

function cell(text: string, attrs: Record<string, unknown> = {}): TipTapNode {
  return {
    type: 'tableCell',
    attrs,
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function table(rows: TipTapNode[][]): TipTapNode {
  return {
    type: 'table',
    content: rows.map((cells) => ({
      type: 'tableRow',
      content: cells,
    })),
  };
}

const mergedTable = table([
  [cell('Wide', { colspan: 2 }), cell('Third')],
  [cell('Left'), cell('Middle'), cell('Right')],
]);

describe('Table spans and the table grid (AT-F17)', () => {
  it('reads colspan and rowspan from the table cells', () => {
    const grid = buildTableGrid(mergedTable.content ?? []);

    expect(grid).toHaveLength(2);
    expect(grid[0][0]).toMatchObject({ kind: 'origin', colspan: 2, rowspan: 1 });
    expect(grid[0][1]).toMatchObject({ kind: 'origin', colspan: 1, rowspan: 1 });
  });

  it('puts a continuation cell into the row below a vertical merge', () => {
    const vertical = table([
      [cell('Tall', { rowspan: 2 }), cell('Right')],
      [cell('Second')],
    ]);

    const grid = buildTableGrid(vertical.content ?? []);

    expect(grid).toHaveLength(2);
    expect(grid[0][0]).toMatchObject({ kind: 'origin', rowspan: 2, colspan: 1 });
    expect(grid[1][0]).toMatchObject({ kind: 'continuation', colspan: 1 });
  });

  it('writes the spans into the standalone HTML export', () => {
    const html = serializeBlockHtml(mergedTable);
    expect(html).toContain('colspan="2"');
  });

  it('writes the spans into the Word export', async () => {
    const bytes = await exportDocxBytes('Spans', {
      type: 'doc',
      content: [mergedTable],
    });
    const zip = await JSZip.loadAsync(bytes);
    const documentXml = await zip.file('word/document.xml')!.async('string');

    expect(documentXml).toContain('<w:gridSpan w:val="2"/>');
  });

  it('writes a vertical merge into the Word export', async () => {
    const vertical = table([
      [cell('Tall', { rowspan: 2 }), cell('Right')],
      [cell('Second')],
    ]);
    const bytes = await exportDocxBytes('Spans', { type: 'doc', content: [vertical] });
    const zip = await JSZip.loadAsync(bytes);
    const documentXml = await zip.file('word/document.xml')!.async('string');

    expect(documentXml).toContain('<w:vMerge w:val="restart"/>');
    expect(documentXml).toContain('<w:vMerge w:val="continue"/>');
  });

  it('keeps the cell shading and the cell border in the Word export', async () => {
    const styled = table([
      [
        cell(
          'Shaded',
          { background: '#F3F1EC', borderColor: '#1F5E4B', borderStyle: 'solid', borderWidth: '2px' },
        ),
      ],
    ]);
    const bytes = await exportDocxBytes('Styled', { type: 'doc', content: [styled] });
    const zip = await JSZip.loadAsync(bytes);
    const documentXml = await zip.file('word/document.xml')!.async('string');

    expect(documentXml).toContain('w:fill="F3F1EC"');
    expect(documentXml).toContain('w:color="1F5E4B"');
  });
});
