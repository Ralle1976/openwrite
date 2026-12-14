/**
 * Typography vocabulary, validators and format conversions.
 *
 * This module is the only place that decides which font, size, colour and
 * spacing values may enter a document. Imported files carry foreign values,
 * so every importer runs them through the normalisers first: a hostile file
 * cannot smuggle CSS or an oversized value into the editor.
 */

/** Paragraph alignments the editor supports. */
export const TEXT_ALIGNMENTS = ['left', 'center', 'right', 'justify'] as const;

export type TextAlignment = (typeof TEXT_ALIGNMENTS)[number];

/** Font sizes offered in the toolbar, in points. */
export const FONT_SIZE_OPTIONS_PT = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36] as const;

/** Line-height multipliers offered in the toolbar. */
export const LINE_HEIGHT_OPTIONS = [1, 1.15, 1.5, 2] as const;

/** Font families offered in the toolbar. */
export const FONT_FAMILY_OPTIONS = [
  'Segoe UI',
  'Georgia',
  'Cambria',
  'Consolas',
  'Times New Roman',
  'Arial',
  'Verdana',
  'Calibri',
  'Courier New',
] as const;

export const MIN_FONT_SIZE_PT = 6;
export const MAX_FONT_SIZE_PT = 72;
export const MIN_LINE_HEIGHT = 0.8;
export const MAX_LINE_HEIGHT = 3;

/** OOXML line spacing counts 240ths of a line for the "auto" rule. */
export const DOCX_LINE_UNIT = 240;

/** Characters a font name may use — no quotes, colons, semicolons or parentheses with URLs. */
const FONT_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 .()-]{0,63}$/;

/** Only hex colours survive; `rgb()`, named colours and `var()` are rejected. */
const COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export interface TextStyleAttributes {
  /** Font family name, e.g. "Georgia". */
  fontFamily?: string | null;
  /** Font size in points. */
  fontSize?: number | null;
  /** Foreground colour as "#rrggbb". */
  color?: string | null;
  /** Background (highlight) colour as "#rrggbb". */
  backgroundColor?: string | null;
}

export interface ParagraphLayoutAttributes {
  textAlign?: TextAlignment | null;
  /** Line height as a multiplier of the font size. */
  lineHeight?: number | null;
}

export function normalizeFontFamily(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || !FONT_NAME_RE.test(trimmed)) return null;
  return trimmed;
}

export function normalizeFontSize(value: unknown): number | null {
  const numeric = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
  if (!Number.isFinite(numeric)) return null;
  if (numeric < MIN_FONT_SIZE_PT || numeric > MAX_FONT_SIZE_PT) return null;
  return Math.round(numeric * 2) / 2;
}

export function normalizeColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (!COLOR_RE.test(trimmed)) return null;
  if (trimmed.length === 4) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return trimmed;
}

export function normalizeTextAlign(value: unknown): TextAlignment | null {
  const candidate = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return TEXT_ALIGNMENTS.includes(candidate as TextAlignment)
    ? (candidate as TextAlignment)
    : null;
}

export function normalizeLineHeight(value: unknown): number | null {
  const numeric = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
  if (!Number.isFinite(numeric)) return null;
  if (numeric < MIN_LINE_HEIGHT || numeric > MAX_LINE_HEIGHT) return null;
  return Math.round(numeric * 100) / 100;
}

/** A mark as it appears in the document tree. */
export interface DocumentMark {
  type: string;
  attrs?: Record<string, unknown>;
}

/**
 * Read the typography attributes out of a text style mark.
 *
 * The codecs work on the document tree, not on the editor, so they read the
 * mark directly instead of depending on the extension module.
 */
export function readTextStyle(marks: DocumentMark[] | undefined): TextStyleAttributes {
  const mark = marks?.find((m) => m.type === 'textStyle');
  if (!mark) return {};
  return {
    fontFamily: normalizeFontFamily(mark.attrs?.fontFamily),
    fontSize: normalizeFontSize(mark.attrs?.fontSize),
    color: normalizeColor(mark.attrs?.color),
    backgroundColor: normalizeColor(mark.attrs?.backgroundColor),
  };
}

/** True when the mark carries no typography of its own. */
export function isEmptyTextStyle(attrs: TextStyleAttributes): boolean {
  return (
    !normalizeFontFamily(attrs.fontFamily) &&
    !normalizeFontSize(attrs.fontSize) &&
    !normalizeColor(attrs.color) &&
    !normalizeColor(attrs.backgroundColor)
  );
}

/** Serialise the mark attributes into an inline CSS declaration list. */
export function textStyleToCss(attrs: TextStyleAttributes): string {
  const parts: string[] = [];
  const family = normalizeFontFamily(attrs.fontFamily);
  if (family) parts.push(`font-family: '${family}'`);
  const size = normalizeFontSize(attrs.fontSize);
  if (size) parts.push(`font-size: ${size}pt`);
  const color = normalizeColor(attrs.color);
  if (color) parts.push(`color: ${color}`);
  const background = normalizeColor(attrs.backgroundColor);
  if (background) parts.push(`background-color: ${background}`);
  return parts.join('; ');
}

/** Serialise the paragraph layout attributes into an inline CSS declaration list. */
export function paragraphLayoutToCss(attrs: ParagraphLayoutAttributes): string {
  const parts: string[] = [];
  const align = normalizeTextAlign(attrs.textAlign);
  if (align) parts.push(`text-align: ${align}`);
  const lineHeight = normalizeLineHeight(attrs.lineHeight);
  if (lineHeight) parts.push(`line-height: ${lineHeight}`);
  return parts.join('; ');
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '"' || first === "'") && first === last) return trimmed.slice(1, -1);
  }
  return trimmed;
}

/** Read a CSS font size ("14pt", "18px", "14") into points. */
export function parseCssFontSize(value: string): number | null {
  const raw = stripQuotes(value).toLowerCase();
  const match = /^(-?\d+(?:\.\d+)?)\s*(pt|px|em|rem|%)?$/.exec(raw);
  if (!match) return null;
  const amount = Number.parseFloat(match[1]);
  const unit = match[2] ?? 'pt';
  if (unit === 'px') return normalizeFontSize(amount * 0.75);
  if (unit === 'pt') return normalizeFontSize(amount);
  return null;
}

/** Read a CSS line height ("1.5", "150%", "24px") into a multiplier. */
export function parseCssLineHeight(value: string): number | null {
  const raw = stripQuotes(value).toLowerCase();
  const match = /^(-?\d+(?:\.\d+)?)\s*(px|pt|%)?$/.exec(raw);
  if (!match) return null;
  const amount = Number.parseFloat(match[1]);
  const unit = match[2];
  if (!unit) return normalizeLineHeight(amount);
  if (unit === '%') return normalizeLineHeight(amount / 100);
  const base = unit === 'pt' ? 16 * 0.75 : 16;
  return normalizeLineHeight(amount / base);
}

/**
 * Read the typography properties out of an inline style attribute.
 *
 * Unknown declarations are ignored on purpose: they stay in the markup but
 * never become document attributes.
 */
export function parseStyleAttribute(style: string | null | undefined): {
  textStyle: TextStyleAttributes;
  layout: ParagraphLayoutAttributes;
} {
  const textStyle: TextStyleAttributes = {};
  const layout: ParagraphLayoutAttributes = {};
  if (!style) return { textStyle, layout };

  for (const declaration of style.split(';')) {
    const separator = declaration.indexOf(':');
    if (separator < 0) continue;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const value = declaration.slice(separator + 1).trim();
    if (!value) continue;

    switch (property) {
      case 'font-family': {
        const family = normalizeFontFamily(stripQuotes(value.split(',')[0] ?? ''));
        if (family) textStyle.fontFamily = family;
        break;
      }
      case 'font-size': {
        const size = parseCssFontSize(value);
        if (size) textStyle.fontSize = size;
        break;
      }
      case 'color': {
        const color = normalizeColor(value);
        if (color) textStyle.color = color;
        break;
      }
      case 'background-color': {
        const color = normalizeColor(value);
        if (color) textStyle.backgroundColor = color;
        break;
      }
      case 'text-align': {
        const align = normalizeTextAlign(value);
        if (align) layout.textAlign = align;
        break;
      }
      case 'line-height': {
        const lineHeight = parseCssLineHeight(value);
        if (lineHeight) layout.lineHeight = lineHeight;
        break;
      }
      default:
        break;
    }
  }

  return { textStyle, layout };
}
