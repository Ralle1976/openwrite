/**
 * Tables of the .odt exporter.
 *
 * A merged cell is written the way OpenDocument expects it: the origin cell
 * carries the span (`table:number-columns-spanned`, `table:number-rows-spanned`)
 * and the cells it covers are written as covered cells. A cell with a shading
 * colour or a border of its own gets a derived cell style.
 */
import type { TipTapNode } from '../types/document';
import { clampImageWidthPercent } from './imageAttrs';
import { pictureAlignment, pictureRatio } from './imageGeometry';
import type { ChangeRegistry } from './odtChanges';
import { decodeDataUriImage, serializeListOdt, type EmbeddedPicture } from './odtExport/serializeHelpers';
import { serializeInlineOdt, type OdtNoteRenderer } from './odtInline';
import type { OdtCommentRenderer } from './odtComments';
import { escapeXml } from './odtXml';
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
  pictures?: EmbeddedPicture[],
): string {
  let nestedTableSeq = 0;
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
    const cellWidthMm =
      contentWidthMm > 0 ? (contentWidthMm * cell.colspan) / gridWidth : 0;
    const inner = (cellNode?.content ?? [])
      .map((p) => {
        if (p.type === 'pageBreak') {
          return `<text:p text:style-name="${PAGE_BREAK_STYLE}"/>`;
        }
        if (p.type === 'table') {
          nestedTableSeq += 1;
          return serializeTableOdt(
            p,
            tableIndex * 100 + nestedTableSeq,
            registry,
            paragraphRegistry,
            cellRegistry,
            columnRegistry,
            changes,
            cellWidthMm,
            notes,
            comments,
            pictures,
          );
        }
        if (p.type === 'bulletList' || p.type === 'orderedList' || p.type === 'taskList') {
          const kind =
            p.type === 'orderedList' ? 'ordered' : p.type === 'taskList' ? 'task' : 'bullet';
          return serializeListOdt(p, kind, registry, paragraphRegistry, changes, notes, comments);
        }
        if (p.type === 'image') {
          const src = String(p.attrs?.src ?? '');
          const alt = String(p.attrs?.alt ?? '');
          const caption = String(p.attrs?.caption ?? '').trim();
          const widthPct = clampImageWidthPercent(p.attrs?.width);
          const align = pictureAlignment(p.attrs?.align);
          const paragraphAlign = align === 'inline' ? 'left' : align;
          const imageStyle = paragraphRegistry.getStyleName('Text_20_body', {
            textAlign: paragraphAlign,
          });
          const decoded = pictures ? decodeDataUriImage(src) : null;
          const chunks: string[] = [];
          if (decoded && pictures) {
            const picIndex = pictures.length + 1;
            const href = `Pictures/image-${picIndex}.${decoded.ext}`;
            pictures.push({ href, mime: decoded.mime, data: decoded.data });
            const baseWidth = cellWidthMm > 0 ? cellWidthMm : contentWidthMm > 0 ? contentWidthMm : 120;
            const imgWidthMm = ((baseWidth * widthPct) / 100).toFixed(2);
            const imgHeightMm = (
              ((baseWidth * widthPct) / 100) *
              pictureRatio(decoded.data, decoded.ext)
            ).toFixed(2);
            chunks.push(
              `<text:p text:style-name="${imageStyle}"><draw:frame draw:style-name="FrameImage" draw:name="${escapeXml(alt || `Image${picIndex}`)}" text:anchor-type="as-char" svg:width="${imgWidthMm}mm" svg:height="${imgHeightMm}mm"><draw:image xlink:href="${href}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame></text:p>`,
            );
          } else if (src) {
            chunks.push(
              `<text:p text:style-name="${imageStyle}"><text:span text:style-name="T_i">${escapeXml(`[Image: ${alt || src}]`)}</text:span></text:p>`,
            );
          }
          if (caption) {
            chunks.push(
              `<text:p text:style-name="${paragraphRegistry.getStyleName('P_caption', { textAlign: align })}">${escapeXml(caption)}</text:p>`,
            );
          }
          return chunks.join('');
        }
        return `<text:p text:style-name="${paragraphRegistry.getStyleName('Text_20_body', p.attrs)}">${serializeInlineOdt(p.content, registry, changes, notes, comments)}</text:p>`;
      })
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
