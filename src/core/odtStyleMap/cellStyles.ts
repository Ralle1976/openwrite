/**
 * Table cell styles of the .odt importer.
 *
 * Reads the shading, border and padding of OpenDocument table cell styles
 * and resolves inheritance across parent styles.
 */
import { findChild, findChildren, type XmlNode } from '../odtXml';
import { normalizeColor } from '../typography';
import { borderWidthFromPoints, cellPaddingFromSidesMm, readBorderStyle } from '../tableCellStyle';

/** The style of a table cell in an OpenDocument file. */
export interface OdtCellStyle {
  background: string | null;
  borderColor: string | null;
  borderStyle: string | null;
  borderWidth: string | null;
  paddingMm: number | null;
}

/** A border of a cell, as the editor draws it. */
interface OdtBorder {
  borderColor: string | null;
  borderStyle: string | null;
  borderWidth: string | null;
  /** The border is written on this style itself, so it is not inherited. */
  explicit: boolean;
}

/** Read an OpenDocument colour, which may come without the leading `#`. */
function readOdfColor(raw: string | undefined): string | null {
  if (!raw) return null;
  const color = normalizeColor(raw);
  if (color) return color;
  const trimmed = raw.trim().toLowerCase();
  return /^[0-9a-f]{6}$/.test(trimmed) ? `#${trimmed}` : null;
}

/** The width of an OpenDocument length in points. */
function odtLengthToPoints(value: number, unit: string): number {
  if (unit === 'pt') return value;
  if (unit === 'mm') return value / 0.352778;
  if (unit === 'cm') return value / 0.0352778;
  return value * 72;
}

/** An OpenDocument length in millimetres, null when its unit is not readable. */
function readOdfLengthMm(raw: string | undefined): number | null {
  if (!raw) return null;
  const match = /^(-?[0-9]*\.?[0-9]+)\s*(mm|cm|in|pt)$/.exec(raw.trim());
  if (!match) return null;
  const value = Number.parseFloat(match[1]!);
  const unit = match[2]!;
  if (unit === 'mm') return value;
  if (unit === 'cm') return value * 10;
  if (unit === 'in') return value * 25.4;
  return (value * 25.4) / 72;
}

/** Read an OpenDocument border such as `0.5pt solid #D4CFC7`. */
function readOdfBorder(raw: string | undefined): OdtBorder {
  const empty: OdtBorder = {
    borderColor: null,
    borderStyle: null,
    borderWidth: null,
    explicit: false,
  };
  if (!raw) return empty;

  let color: string | null = null;
  let style: string | null = null;
  let points: number | null = null;

  for (const part of raw.trim().split(/\s+/)) {
    const hex = readOdfColor(part);
    if (hex) {
      color = hex;
      continue;
    }
    const line = readBorderStyle(part);
    if (line) {
      style = line;
      continue;
    }
    if (part === 'thin' || part === 'medium' || part === 'thick') {
      style = 'solid';
      continue;
    }
    const length = /^([0-9]*\.?[0-9]+)(pt|mm|cm|in)$/.exec(part);
    if (length) points = odtLengthToPoints(Number.parseFloat(length[1]), length[2]);
  }

  if (!color) {
    // A cell without a border of its own keeps the border of the table — but
    // a border that is switched off stays switched off.
    return { ...empty, borderStyle: style === 'none' ? 'none' : null, explicit: style === 'none' };
  }
  return {
    borderColor: color,
    borderStyle: style ?? 'solid',
    borderWidth: borderWidthFromPoints(points ?? 0.75),
    explicit: true,
  };
}

/** The stock cell styles of the exporter: their padding is the default look. */
const STOCK_CELL_STYLES = new Set(['TableCellHeader', 'TableCellBody']);

/**
 * The padding a cell style declares, in millimetres.
 *
 * `fo:padding` covers all four sides; a file may also name them one by one.
 * An unreadable side is a foreign value and is dropped.
 */
function readOdfPaddingMm(props: XmlNode | undefined): number | null {
  if (!props) return null;
  const single = readOdfLengthMm(props.attrs['fo:padding']);
  if (single !== null) return cellPaddingFromSidesMm([single]);
  const sides = ['fo:padding-top', 'fo:padding-right', 'fo:padding-bottom', 'fo:padding-left']
    .map((name) => readOdfLengthMm(props.attrs[name]))
    .filter((value): value is number => value !== null);
  return cellPaddingFromSidesMm(sides);
}

/**
 * Collect the table cell styles of an OpenDocument file.
 *
 * A cell style carries the shading colour, the border and the padding of a
 * cell. A derived style inherits the shading of its parent; the border is only
 * read from the cell's own style, because the editor draws the frame of the
 * table itself. The padding of the stock styles is not a value a writer set —
 * it is the default look — so only a style that declares its own is read.
 */
const emptyBorder: OdtBorder = {
  borderColor: null,
  borderStyle: null,
  borderWidth: null,
  explicit: false,
};

export function collectCellStyles(
  roots: Array<XmlNode | null>,
  target: Map<string, OdtCellStyle>,
) {
  const raw = new Map<
    string,
    { background: string | null; border: OdtBorder; paddingMm: number | null; parent?: string }
  >();

  for (const root of roots) {
    if (!root) continue;
    const containers = [
      findChild(root, 'office:styles'),
      findChild(root, 'office:automatic-styles'),
    ].filter(Boolean) as XmlNode[];

    for (const container of containers) {
      for (const styleEl of findChildren(container, 'style:style')) {
        if (styleEl.attrs['style:family'] !== 'table-cell') continue;
        const name = styleEl.attrs['style:name'];
        if (!name) continue;
        const props = findChild(styleEl, 'style:table-cell-properties');
        const borderRaw =
          props?.attrs['fo:border'] ??
          props?.attrs['fo:border-left'] ??
          props?.attrs['fo:border-right'] ??
          props?.attrs['fo:border-top'] ??
          props?.attrs['fo:border-bottom'];
        raw.set(name, {
          background: readOdfColor(props?.attrs['fo:background-color']),
          border: readOdfBorder(borderRaw),
          paddingMm: STOCK_CELL_STYLES.has(name) ? null : readOdfPaddingMm(props),
          parent: styleEl.attrs['style:parent-style-name'],
        });
      }
    }
  }

  const resolveBackground = (name: string, depth = 0): string | null => {
    const entry = raw.get(name);
    if (!entry || depth > 8) return null;
    if (entry.background) return entry.background;
    return entry.parent ? resolveBackground(entry.parent, depth + 1) : null;
  };

  const resolveBorder = (name: string, depth = 0): OdtBorder => {
    const entry = raw.get(name);
    if (!entry || depth > 8) return { ...emptyBorder, explicit: false };
    if (entry.border.explicit) return entry.border;
    return entry.parent ? resolveBorder(entry.parent, depth + 1) : entry.border;
  };

  for (const [name, entry] of raw) {
    const border = resolveBorder(name);
    target.set(name, {
      background: entry.background ?? (entry.parent ? resolveBackground(entry.parent) : null),
      borderColor: border.borderColor,
      borderStyle: border.borderStyle,
      borderWidth: border.borderWidth,
      paddingMm: entry.paddingMm,
    });
  }
}
