/**
 * The style of a table cell.
 *
 * Word, OpenDocument and the browser name the same three things differently:
 * the shading colour, the border colour and the border line. This module is
 * the one place where a foreign value becomes an attribute the editor, the
 * exports and the PDF understand.
 */

/** The border lines a cell can carry. */
export const CELL_BORDER_STYLES = ['none', 'solid', 'dashed', 'dotted', 'double'] as const;

/** The border widths a cell can carry, in CSS pixels. */
export const CELL_BORDER_WIDTHS = ['1px', '2px', '4px'] as const;

/** The padding range for a cell, in millimetres. */
export const CELL_PADDING_MIN_MM = 0;
export const CELL_PADDING_MAX_MM = 20;

/** The style of a table cell, as the editor stores it. */
export interface CellStyle {
  background: string | null;
  borderColor: string | null;
  borderStyle: string | null;
  borderWidth: string | null;
  /** Cell padding in millimetres. */
  paddingMm: number | null;
  /** Absolute column width in millimetres (set on first row cells). */
  colWidthMm: number | null;
}

/** An empty style: a cell without shading and without a border of its own. */
export const EMPTY_CELL_STYLE: CellStyle = {
  background: null,
  borderColor: null,
  borderStyle: null,
  borderWidth: null,
  paddingMm: null,
  colWidthMm: null,
};

/** Read a span (`colspan` / `rowspan`) and keep it inside a sane range. */
export function parseSpanAttribute(value: string | null | undefined, fallback = 1): number {
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, 100);
}

/** Read a colour and keep only a plain `#rrggbb` value. */
export function readCellColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return null;
}

/** Read a border line and keep only a line the editor can draw. */
export function readBorderStyle(value: unknown): string | null {
  const candidate = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return (CELL_BORDER_STYLES as readonly string[]).includes(candidate) ? candidate : null;
}

/** Read a border width and keep only a width the editor can draw. */
export function readBorderWidth(value: unknown): string | null {
  const candidate = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return (CELL_BORDER_WIDTHS as readonly string[]).includes(candidate) ? candidate : null;
}

/**
 * Map a border width in points to the width the editor can draw.
 *
 * Word counts in eighths of a point, OpenDocument in points; both end up at
 * the same three widths, so a table keeps its look in every format.
 */
export function borderWidthFromPoints(points: number): string {
  if (!Number.isFinite(points) || points <= 0) return '1px';
  if (points <= 0.75) return '1px';
  if (points <= 1.5) return '2px';
  return '4px';
}

/** Read a cell padding in millimetres and clamp to valid range. */
export function readCellPaddingMm(value: unknown): number | null {
  if (typeof value !== 'number') return null;
  if (!Number.isFinite(value) || value < CELL_PADDING_MIN_MM) return null;
  return Math.min(value, CELL_PADDING_MAX_MM);
}

/**
 * Read a padding in millimetres from the sides a file writes for one cell.
 *
 * Word and OpenDocument may give every side a width of its own; the editor
 * carries one padding, so the sides become their mean. The result goes through
 * the reader, so a foreign value is dropped or clamped like every other.
 */
export function cellPaddingFromSidesMm(sidesMm: number[]): number | null {
  const sides = sidesMm.filter((value) => Number.isFinite(value) && value >= 0);
  if (sides.length === 0) return null;
  const mean = sides.reduce((sum, value) => sum + value, 0) / sides.length;
  return readCellPaddingMm(Math.round(mean * 10) / 10);
}

/** Read a column width in millimetres. */
export function readColWidthMm(value: unknown): number | null {
  if (typeof value !== 'number') return null;
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

/** The style of a cell, read from its attributes. */
export function readCellStyle(attrs: Record<string, unknown> | undefined): CellStyle {
  return {
    background: readCellColor(attrs?.background),
    borderColor: readCellColor(attrs?.borderColor),
    borderStyle: readBorderStyle(attrs?.borderStyle),
    borderWidth: readBorderWidth(attrs?.borderWidth),
    paddingMm: readCellPaddingMm(attrs?.paddingMm),
    colWidthMm: readColWidthMm(attrs?.colWidthMm),
  };
}

/** True when the cell carries a shading colour or a border of its own. */
export function hasCellStyle(style: CellStyle): boolean {
  return Boolean(style.background || style.borderColor);
}

/**
 * The HTML attributes and the inline styles of a cell.
 *
 * The editor renders the cell from these attributes and the standalone HTML
 * export writes them, so a shading survives the round-trip through a file.
 */
export function cellStyleAttributes(attrs: Record<string, unknown>): Record<string, unknown> {
  const style = readCellStyle(attrs);
  const out: Record<string, unknown> = {};

  if (style.background) out['data-background'] = style.background;
  if (style.borderColor) out['data-border-color'] = style.borderColor;
  if (style.borderStyle) out['data-border-style'] = style.borderStyle;
  if (style.borderWidth) out['data-border-width'] = style.borderWidth;
  if (style.paddingMm !== null) out['data-padding-mm'] = style.paddingMm;
  if (style.colWidthMm !== null) out['data-colwidth-mm'] = style.colWidthMm;

  const styles: string[] = [];
  if (style.background) styles.push(`background-color: ${style.background}`);
  if (style.borderColor) styles.push(`border-color: ${style.borderColor}`);
  if (style.borderStyle) styles.push(`border-style: ${style.borderStyle}`);
  if (style.borderWidth) styles.push(`border-width: ${style.borderWidth}`);
  if (style.paddingMm !== null) styles.push(`padding: ${style.paddingMm}mm`);
  if (styles.length > 0) out.style = styles.join('; ');

  return out;
}
