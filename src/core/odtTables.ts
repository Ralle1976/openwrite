/**
 * Tables of the .odt exporter.
 *
 * A merged cell is written the way OpenDocument expects it: the origin cell
 * carries the span (`table:number-columns-spanned`, `table:number-rows-spanned`)
 * and the cells it covers are written as covered cells. A cell with a shading
 * colour or a border of its own gets a derived cell style.
 */
import type { TipTapNode } from '../types/document';
import type { ChangeRegistry } from './odtChanges';
import { serializeInlineOdt, type OdtNoteRenderer } from './odtInline';
import type { OdtCommentRenderer } from './odtComments';
import { buildTableGrid, columnWidthsFor, tableColumnWidthsMm, tableGridWidth, type TableGridCell } from './tableGrid';
import { hasHeaderRow } from './tableHeader';
import { readCellPaddingMm } from './tableCellStyle';
import type {
  CellStyleRegistry,
  ColumnStyleRegistry,
  InlineStyleRegistry,
  ParagraphStyleRegistry,
} from './odtStyles';

/** Paragraph style that carries a manual page break (`fo:break-before`). */
const PAGE_BREAK_STYLE = 'P_page_break';

/**
 * The style of a cell that carries a padding of its own.
 *
 * OpenDocument keeps the padding in a style, so the cell gets a derived style
 * that carries only the `fo:padding` and inherits the shading and the border
 * from the style the registry built for it.
 */
function paddingCellStyleName(
  cellRegistry: CellStyleRegistry,
  baseStyleName: string,
  paddingMm: number,
): string {
  const styleName = `${baseStyleName}_pad${String(paddingMm).replace('.', '_')}`;
  if (!cellRegistry.styles.has(styleName)) {
    cellRegistry.styles.set(
      styleName,
      `<style:style style:name="${styleName}" style:family="table-cell" style:parent-style-name="${baseStyleName}"><style:table-cell-properties fo:padding="${paddingMm}mm"/></style:style>`,
    );
  }
  return styleName;
}

/** Serialize one table of the document as OpenDocument XML. */
export function serializeTableOdt(
  node: TipTapNode,
  tableIndex: number,
  registry: InlineStyleRegistry,
  paragraphRegistry: ParagraphStyleRegistry,
  cellRegistry: CellStyleRegistry,
  columnRegistry: ColumnStyleRegistry,
  changes: ChangeRegistry,
  contentWidthMm = 0,
  notes?: OdtNoteRenderer,
  comments?: OdtCommentRenderer,
): string {
  const rows = node.content ?? [];
  if (rows.length === 0) return '';
  const grid = buildTableGrid(rows);
  const gridWidth = Math.max(1, tableGridWidth(grid));
  const tableName = `Table${tableIndex}`;
  // A table with absolute column widths in millimetres is exactly that wide;
  // every other table scales its proportions onto the width of the page.
  const columnWidths =
    tableColumnWidthsMm(node) ??
    (contentWidthMm > 0 ? columnWidthsFor(node, contentWidthMm) : null);
  const colsXml = columnWidths
    ? columnWidths
        .map(
          (width) =>
            `<table:table-column table:style-name="${columnRegistry.getStyleName(width)}" table:number-columns-repeated="1"/>`,
        )
        .join('')
    : `<table:table-column table:style-name="TableCol" table:number-columns-repeated="${gridWidth}"/>`;

  const cellXml = (cell: TableGridCell): string => {
    // A cell that a vertical merge covers is written as a covered cell: the
    // origin above it carries the span.
    if (cell.kind === 'continuation') {
      const span = cell.colspan > 1 ? ` table:number-columns-spanned="${cell.colspan}"` : '';
      return `<table:covered-table-cell${span}/>`;
    }

    const cellNode = cell.node;
    const baseStyle = cellNode?.type === 'tableHeader' ? 'TableCellHeader' : 'TableCellBody';
    const baseStyleName = cellRegistry.getStyleName(baseStyle, cellNode?.attrs) ?? baseStyle;
    const paddingMm = readCellPaddingMm(cellNode?.attrs?.paddingMm);
    const styleName =
      paddingMm === null ? baseStyleName : paddingCellStyleName(cellRegistry, baseStyleName, paddingMm);
    const colspan = cell.colspan > 1 ? ` table:number-columns-spanned="${cell.colspan}"` : '';
    const rowspan = cell.rowspan > 1 ? ` table:number-rows-spanned="${cell.rowspan}"` : '';
    const inner = (cellNode?.content ?? [])
      .map((p) =>
        p.type === 'pageBreak'
          ? `<text:p text:style-name="${PAGE_BREAK_STYLE}"/>`
          : `<text:p text:style-name="${paragraphRegistry.getStyleName('Text_20_body', p.attrs)}">${serializeInlineOdt(p.content, registry, changes, notes, comments)}</text:p>`,
      )
      .join('');
    return `<table:table-cell table:style-name="${styleName}"${colspan}${rowspan} office:value-type="string">${inner || '<text:p text:style-name="Text_20_body"/>'}</table:table-cell>`;
  };

  const serializeRow = (row: TableGridCell[]) => {
    let columns = 0;
    const cellsXml = row
      .map((cell) => {
        columns += cell.colspan;
        return cellXml(cell);
      })
      .join('');
    // A table is a grid: a short row is filled up so the file stays valid.
    const filler = Array.from(
      { length: Math.max(0, gridWidth - columns) },
      () => '<table:table-cell/>',
    ).join('');
    return `<table:table-row>${cellsXml}${filler}</table:table-row>`;
  };

  // Only the row the writer marked as the header row repeats on the following
  // pages of a printed document.
  const firstRowIsHeader = hasHeaderRow(rows);
  const headerXml = firstRowIsHeader
    ? `<table:table-header-rows>${serializeRow(grid[0])}</table:table-header-rows>`
    : '';
  const bodyRows = (firstRowIsHeader ? grid.slice(1) : grid)
    .map((r) => serializeRow(r))
    .join('');

  return `<table:table table:name="${tableName}" table:style-name="TableStandard">${colsXml}${headerXml}${bodyRows}</table:table>`;
}
