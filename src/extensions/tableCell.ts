import { mergeAttributes } from '@tiptap/core';
import TableCellBase from '@tiptap/extension-table-cell';
import TableHeaderBase from '@tiptap/extension-table-header';
import {
  cellStyleAttributes,
  parseSpanAttribute,
  readCellColor,
  readCellPaddingMm,
} from '../core/tableCellStyle';

/**
 * The cell attributes OpenWrite needs on top of the stock TipTap cell:
 * merged cells (colspan/rowspan), a shading colour, the border and the padding
 * of a cell.
 *
 * The stock cell has no `parseHTML` for `colspan`/`rowspan`, so a merged cell
 * that arrives from a `.docx`, an `.odt` or an `.html` file would silently
 * lose its span.
 */
function cellAttributes() {
  return {
    colspan: {
      default: 1,
      parseHTML: (element: HTMLElement) => parseSpanAttribute(element.getAttribute('colspan')),
    },
    rowspan: {
      default: 1,
      parseHTML: (element: HTMLElement) => parseSpanAttribute(element.getAttribute('rowspan')),
    },
    colwidth: {
      default: null as number[] | null,
      parseHTML: (element: HTMLElement) => {
        const raw = element.getAttribute('colwidth');
        if (!raw) return null;
        const widths = raw
          .split(',')
          .map((value) => Number.parseInt(value, 10))
          .filter((value) => Number.isFinite(value));
        return widths.length > 0 ? widths : null;
      },
    },
    background: {
      default: null as string | null,
      parseHTML: (element: HTMLElement) =>
        readCellColor(element.getAttribute('data-background') ?? element.style.backgroundColor),
    },
    borderColor: {
      default: null as string | null,
      parseHTML: (element: HTMLElement) => readCellColor(element.getAttribute('data-border-color')),
    },
    borderStyle: {
      default: null as string | null,
      parseHTML: (element: HTMLElement) => element.getAttribute('data-border-style'),
    },
    borderWidth: {
      default: null as string | null,
      parseHTML: (element: HTMLElement) => element.getAttribute('data-border-width'),
    },
    paddingMm: {
      default: null as number | null,
      parseHTML: (element: HTMLElement) => {
        const raw = element.getAttribute('data-padding-mm');
        // `Number(null)` is 0, and 0 mm is a padding a writer can choose — an
        // attribute the cell does not carry must stay "no padding".
        if (raw === null || raw.trim() === '') return null;
        return readCellPaddingMm(Number(raw));
      },
    },
  };
}

/** Turn the cell attributes into the HTML attributes and inline styles. */
export function cellHtmlAttributes(attributes: Record<string, unknown>): Record<string, unknown> {
  const colspan = parseSpanAttribute(String(attributes.colspan ?? ''), 1);
  const rowspan = parseSpanAttribute(String(attributes.rowspan ?? ''), 1);

  const out: Record<string, unknown> = {};
  if (colspan > 1) out.colspan = colspan;
  if (rowspan > 1) out.rowspan = rowspan;
  if (Array.isArray(attributes.colwidth) && attributes.colwidth.length > 0) {
    out.colwidth = attributes.colwidth.join(',');
  }

  return { ...out, ...cellStyleAttributes(attributes) };
}

export const TableCell = TableCellBase.extend({
  addAttributes() {
    return cellAttributes();
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'td',
      mergeAttributes(this.options.HTMLAttributes, cellHtmlAttributes(HTMLAttributes)),
      0,
    ];
  },
});

export const TableHeader = TableHeaderBase.extend({
  addAttributes() {
    return cellAttributes();
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'th',
      mergeAttributes(this.options.HTMLAttributes, cellHtmlAttributes(HTMLAttributes)),
      0,
    ];
  },
});
