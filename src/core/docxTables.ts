import {
  BorderStyle,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalMergeType,
  WidthType,
  type ITableWidthProperties,
} from 'docx';
import type { TipTapNode } from '../types/document';
import type { DocxCommentContext } from './docxComments';
import {
  buildTextRuns,
  convertListToParagraphs,
  docxAlignment,
  docxLineSpacingAttr,
  mapHeadingLevel,
  pageBreakParagraph,
  type DocxNoteContext,
} from './docxContent';
import { convertSignatureDocxBlocks } from './docxExport/signatureBlocks';
import { convertImageNode } from './docxImages';
import { extractPlainText } from './metrics';
import { buildTableGrid, roundedColumnWidths, tableColumnWidthsMm, tableGridWidth } from './tableGrid';
import { readBorderStyle, readBorderWidth, readCellColor, readCellPaddingMm } from './tableCellStyle';
import { hasHeaderRow } from './tableHeader';

/** Convert millimetres to twips (1 mm = 56.6929 twips). */
function mmToTwips(mm: number): number {
  return Math.round(mm * 56.6929);
}

/** Word cell margins (w:tcMar) from cell padding in mm. */
function cellMargins(node: TipTapNode | undefined) {
  const paddingMm = readCellPaddingMm(node?.attrs?.paddingMm);
  if (paddingMm === null) return undefined;
  const twips = mmToTwips(paddingMm);
  return {
    top: twips,
    bottom: twips,
    left: twips,
    right: twips,
  };
}

/**
 * The width of a cell that spans several columns.
 *
 * Word wants the width of the whole span on the cell, so the columns it
 * covers are added up.
 */
function mergedWidth(
  columnWidths: number[] | null,
  column: number,
  colspan: number,
): ITableWidthProperties | undefined {
  if (!columnWidths) return undefined;
  const widths = columnWidths.slice(column, column + colspan);
  if (widths.length === 0) return undefined;
  return { size: Math.round(widths.reduce((sum, width) => sum + width, 0)), type: WidthType.DXA };
}

/** Word shading for a cell: the cell colour wins over the default of a header cell. */
function cellShading(node: TipTapNode | undefined) {
  const background = readCellColor(node?.attrs?.background);
  if (background) {
    return { fill: background.slice(1).toUpperCase() };
  }
  return node?.type === 'tableHeader' ? { fill: 'F3F1EC' } : undefined;
}

/** Word border for a cell, taken from the cell's border attributes. */
function cellBorders(node: TipTapNode | undefined) {
  const color = readCellColor(node?.attrs?.borderColor);
  if (!color) return undefined;

  const width = readBorderWidth(node?.attrs?.borderWidth) ?? '1px';
  const size = width === '4px' ? 24 : width === '2px' ? 12 : 6;
  const style = readBorderStyle(node?.attrs?.borderStyle) ?? 'solid';
  const borderStyle =
    style === 'none'
      ? BorderStyle.NONE
      : style === 'double'
        ? BorderStyle.DOUBLE
        : style === 'dashed'
          ? BorderStyle.DASHED
          : style === 'dotted'
            ? BorderStyle.DOTTED
            : BorderStyle.SINGLE;

  return {
    top: { style: borderStyle, size, color: color.slice(1).toUpperCase() },
    bottom: { style: borderStyle, size, color: color.slice(1).toUpperCase() },
    left: { style: borderStyle, size, color: color.slice(1).toUpperCase() },
    right: { style: borderStyle, size, color: color.slice(1).toUpperCase() },
  };
}

function convertCellBlocks(
  blocks: readonly TipTapNode[],
  cellWidthTwips: number,
  nextOrderedInstance: () => number,
  notes?: DocxNoteContext,
  comments?: DocxCommentContext,
): Array<Paragraph | Table> {
  const out: Array<Paragraph | Table> = [];

  for (const p of blocks) {
    switch (p.type) {
      case 'pageBreak':
        out.push(pageBreakParagraph());
        break;
      case 'table':
        out.push(convertTable(p, cellWidthTwips, notes, comments));
        break;
      case 'image':
        out.push(...convertImageNode(p, cellWidthTwips));
        break;
      case 'bulletList':
        out.push(...convertListToParagraphs(p, false, false, 0, 0, notes, comments));
        break;
      case 'orderedList':
        out.push(...convertListToParagraphs(p, true, false, 0, nextOrderedInstance(), notes, comments));
        break;
      case 'taskList':
        out.push(...convertListToParagraphs(p, false, true, 0, 0, notes, comments));
        break;
      case 'heading':
        out.push(
          new Paragraph({
            heading: mapHeadingLevel(Number(p.attrs?.level ?? 1)),
            children: buildTextRuns(p.content, notes, comments),
            alignment: docxAlignment(p),
            spacing: { before: 120, after: 60, ...docxLineSpacingAttr(p) },
          }),
        );
        break;
      case 'blockquote':
        for (const inner of p.content ?? []) {
          if (inner.type === 'pageBreak') {
            out.push(pageBreakParagraph());
            continue;
          }
          out.push(
            new Paragraph({
              style: 'Quote',
              children: buildTextRuns(inner.content, notes, comments),
              alignment: docxAlignment(inner),
              indent: { left: 240 },
              border: { left: { style: BorderStyle.SINGLE, size: 12, color: '1F5E4B', space: 8 } },
              spacing: { after: 60, ...docxLineSpacingAttr(inner) },
            }),
          );
        }
        break;
      case 'codeBlock':
        for (const line of extractPlainText(p).split('\n')) {
          out.push(
            new Paragraph({
              style: 'Code',
              children: [new TextRun({ text: line, font: 'Consolas', size: 20 })],
              shading: { fill: 'F3F1EC' },
              spacing: { after: 40 },
            }),
          );
        }
        break;
      case 'horizontalRule':
        out.push(
          new Paragraph({
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'E4E0D8' } },
            spacing: { before: 60, after: 60 },
          }),
        );
        break;
      case 'signatureBlock':
        out.push(...convertSignatureDocxBlocks(p, cellWidthTwips));
        break;
      default:
        out.push(
          new Paragraph({
            children: buildTextRuns(p.content, notes, comments),
            alignment: docxAlignment(p),
            spacing: { after: 60, ...docxLineSpacingAttr(p) },
          }),
        );
        break;
    }
  }

  // ECMA-376 §17.4.66 requires every <w:tc> to end with a <w:p> paragraph.
  if (out.length === 0 || out[out.length - 1] instanceof Table) {
    out.push(new Paragraph(''));
  }

  return out;
}

/**
 * Build the Word table of a TipTap table node.
 *
 * `textWidthTwips` is the width the table may use between the margins; the
 * column widths of the model are scaled onto it, so a table the writer
 * resized keeps its proportions in Word.
 */
export function convertTable(
  node: TipTapNode,
  textWidthTwips = 0,
  notes?: DocxNoteContext,
  comments?: DocxCommentContext,
): Table {
  const rows = node.content ?? [];
  const grid = buildTableGrid(rows);
  const gridCols = Math.max(1, tableGridWidth(grid));
  let cellOrderedListInstance = 1000;
  // A table with absolute column widths in millimetres is exactly that wide;
  // every other table scales its proportions onto the width of the page.
  const columnWidths =
    tableColumnWidthsMm(node)?.map(mmToTwips) ??
    (textWidthTwips > 0 ? roundedColumnWidths(node, textWidthTwips) : null);

  // The row that repeats on the following pages is the first row, and only
  // when the writer marked it as the header row.
  const header = hasHeaderRow(rows);

  const docxRows = grid.map((row, rowIdx) => {
    const isHeaderRow = header && rowIdx === 0;

    let column = 0;
    const cells = row.map((cell) => {
      if (cell.kind === 'continuation') {
        const width = mergedWidth(columnWidths, column, cell.colspan);
        column += cell.colspan;
        return new TableCell({
          children: [new Paragraph('')],
          columnSpan: cell.colspan > 1 ? cell.colspan : undefined,
          verticalMerge: VerticalMergeType.CONTINUE,
          ...(width ? { width } : {}),
        });
      }

      const cellNode = cell.node;
      const width = mergedWidth(columnWidths, column, cell.colspan);
      const cellWidthTwips =
        typeof width?.size === 'number'
          ? width.size
          : textWidthTwips > 0
            ? Math.round((textWidthTwips * cell.colspan) / gridCols)
            : 0;
      column += cell.colspan;
      const cellChildren = convertCellBlocks(
        cellNode?.content ?? [],
        cellWidthTwips,
        () => cellOrderedListInstance++,
        notes,
        comments,
      );
      return new TableCell({
        children: cellChildren,
        columnSpan: cell.colspan > 1 ? cell.colspan : undefined,
        verticalMerge: cell.rowspan > 1 ? VerticalMergeType.RESTART : undefined,
        shading: cellShading(cellNode),
        borders: cellBorders(cellNode),
        margins: cellMargins(cellNode),
        ...(width ? { width } : {}),
      });
    });

    // The flag is only written when it is true: `w:tblHeader w:val="off"`
    // still counts as a header row for the readers of a Word file.
    return new TableRow({ children: cells, ...(isHeaderRow ? { tableHeader: true } : {}) });
  });

  return new Table({
    rows: docxRows,
    // The width of the table follows its columns, so a resized table keeps the
    // proportions of the editor instead of stretching over the whole page.
    ...(columnWidths
      ? {
          width: { size: Math.round(columnWidths.reduce((sum, w) => sum + w, 0)), type: WidthType.DXA },
          columnWidths,
        }
      : { width: { size: 100, type: WidthType.PERCENTAGE } }),
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'D4CFC7' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D4CFC7' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'D4CFC7' },
      right: { style: BorderStyle.SINGLE, size: 4, color: 'D4CFC7' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E4E0D8' },
      insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E4E0D8' },
    },
  });
}
