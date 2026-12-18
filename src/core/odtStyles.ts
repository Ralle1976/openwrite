/**
 * ODF style registries for the .odt exporter.
 *
 * Inline styles carry the character typography, paragraph styles the layout
 * (alignment, line height). ODF allows one style per element, so a
 * paragraph with a layout gets a derived style that inherits from its base.
 */
import type { TipTapMark } from '../types/document';
import { escapeXml } from './odtXml';
import {
  isEmptyTextStyle,
  normalizeLineHeight,
  normalizeTextAlign,
  readTextStyle,
} from './typography';
import { odtFontSize, odtLineHeight } from './typographyFormats';
import { readCellStyle } from './tableCellStyle';

function hasMark(marks: TipTapMark[] | undefined, type: string): boolean {
  return Boolean(marks?.some((m) => m.type === type));
}

/** Encode characters that are not allowed in an ODF style name. */
function styleIdPart(value: string): string {
  return value.replace(/[^A-Za-z0-9._-]/g, (char) => `_${char.codePointAt(0)!.toString(16)}_`);
}

export interface InlineStyleRegistry {
  styles: Map<string, string>;
  getStyleName: (marks?: TipTapMark[]) => string | null;
}

export interface ParagraphStyleRegistry {
  styles: Map<string, string>;
  /** Style name for a block, combining the base style with its layout. */
  getStyleName: (baseStyle: string, attrs?: Record<string, unknown>) => string;
}

export function createInlineStyleRegistry(): InlineStyleRegistry {
  const styles = new Map<string, string>();

  const getStyleName = (marks?: TipTapMark[]): string | null => {
    if (!marks || marks.length === 0) return null;
    const bold = hasMark(marks, 'bold');
    const italic = hasMark(marks, 'italic');
    const underline = hasMark(marks, 'underline');
    const strike = hasMark(marks, 'strike');
    const subscript = hasMark(marks, 'subscript');
    const superscript = hasMark(marks, 'superscript');
    const code = hasMark(marks, 'code');
    const typography = readTextStyle(marks);
    if (!bold && !italic && !underline && !strike && !subscript && !superscript && !code && isEmptyTextStyle(typography)) {
      return null;
    }

    const key = [
      bold ? 'b' : '',
      italic ? 'i' : '',
      underline ? 'u' : '',
      strike ? 's' : '',
      subscript ? '_sub' : '',
      superscript ? '_sup' : '',
      code ? 'c' : '',
      typography.fontFamily ? `_f${styleIdPart(typography.fontFamily)}` : '',
      typography.fontSize ? `_s${typography.fontSize}` : '',
      typography.color ? `_c${typography.color.replace('#', '')}` : '',
      typography.backgroundColor ? `_b${typography.backgroundColor.replace('#', '')}` : '',
    ]
      .filter(Boolean)
      .join('');
    const styleName = `T_${key}`;
    if (!styles.has(styleName)) {
      // The code defaults come first so a font or highlight chosen in the
      // toolbar replaces them: a repeated attribute makes the XML invalid.
      const attrs = new Map<string, string>();
      if (bold) attrs.set('fo:font-weight', 'bold');
      if (italic) attrs.set('fo:font-style', 'italic');
      if (underline) {
        attrs.set('style:text-underline-style', 'solid');
        attrs.set('style:text-underline-width', 'auto');
        attrs.set('style:text-underline-color', 'font-color');
      }
      if (strike) {
        attrs.set('style:text-line-through-style', 'solid');
        attrs.set('style:text-line-through-type', 'single');
      }
      if (subscript) attrs.set('style:text-position', 'sub 58%');
      else if (superscript) attrs.set('style:text-position', 'super 58%');
      if (code) {
        attrs.set('fo:font-family', 'Consolas, monospace');
        attrs.set('style:font-family-generic', 'modern');
        attrs.set('style:font-pitch', 'fixed');
        attrs.set('fo:background-color', '#F3F1EC');
      }
      if (typography.fontFamily) {
        attrs.set('fo:font-family', escapeXml(typography.fontFamily));
        // Without the code mark the font is a plain choice, so tell the
        // importer not to read a monospace name as code.
        if (!code) attrs.set('style:font-pitch', 'variable');
      }
      if (typography.fontSize) attrs.set('fo:font-size', odtFontSize(typography.fontSize));
      if (typography.color) attrs.set('fo:color', typography.color);
      if (typography.backgroundColor) attrs.set('fo:background-color', typography.backgroundColor);
      const attrText = [...attrs].map(([name, value]) => `${name}="${value}"`).join(' ');
      styles.set(
        styleName,
        `<style:style style:name="${styleName}" style:family="text"><style:text-properties ${attrText}/></style:style>`,
      );
    }
    return styleName;
  };

  return { styles, getStyleName };
}

/**
 * Paragraph layout styles (alignment, line height).
 *
 * ODF allows one style per element, so a paragraph that carries a layout
 * gets a derived style that inherits from the base style.
 */
export function createParagraphStyleRegistry(): ParagraphStyleRegistry {
  const styles = new Map<string, string>();

  const getStyleName = (baseStyle: string, attrs?: Record<string, unknown>): string => {
    const align = normalizeTextAlign(attrs?.textAlign);
    const lineHeight = normalizeLineHeight(attrs?.lineHeight);
    const spaceBefore = typeof attrs?.spaceBefore === 'number' && attrs.spaceBefore >= 0 ? Math.round(attrs.spaceBefore) : null;
    const spaceAfter = typeof attrs?.spaceAfter === 'number' && attrs.spaceAfter >= 0 ? Math.round(attrs.spaceAfter) : null;
    const firstLine = typeof attrs?.firstLineIndent === 'number' && attrs.firstLineIndent !== 0 ? Math.round(attrs.firstLineIndent * 10) / 10 : null;
    const hanging = typeof attrs?.hangingIndent === 'number' && attrs.hangingIndent > 0 ? Math.round(attrs.hangingIndent * 10) / 10 : null;
    if (!align && !lineHeight && spaceBefore === null && spaceAfter === null && firstLine === null && hanging === null) {
      return baseStyle;
    }

    const key = [
      baseStyle,
      align ?? '',
      lineHeight ? `lh${Math.round(lineHeight * 100)}` : '',
      spaceBefore !== null ? `sb${spaceBefore}` : '',
      spaceAfter !== null ? `sa${spaceAfter}` : '',
      firstLine !== null ? `fi${String(firstLine).replace('-', 'n').replace('.', '_')}` : '',
      hanging !== null ? `hi${String(hanging).replace('.', '_')}` : '',
    ].filter(Boolean).join('_');
    if (!styles.has(key)) {
      const props: string[] = [];
      if (align) props.push(`fo:text-align="${align}"`);
      if (lineHeight) props.push(`fo:line-height="${odtLineHeight(lineHeight)}"`);
      if (spaceBefore !== null) props.push(`fo:margin-top="${spaceBefore}pt"`);
      if (spaceAfter !== null) props.push(`fo:margin-bottom="${spaceAfter}pt"`);
      if (hanging !== null) {
        props.push(`fo:margin-left="${hanging}mm"`);
        props.push(`fo:text-indent="-${hanging}mm"`);
      } else if (firstLine !== null) {
        props.push(`fo:text-indent="${firstLine}mm"`);
      }
      styles.set(
        key,
        `<style:style style:name="${key}" style:family="paragraph" style:parent-style-name="${baseStyle}"><style:paragraph-properties ${props.join(' ')}/></style:style>`,
      );
    }
    return key;
  };

  return { styles, getStyleName };
}

/**
 * Table column styles (the width of a column).
 *
 * OpenDocument gives every column a style of its own, so a table the writer
 * resized keeps its proportions.
 */
export interface ColumnStyleRegistry {
  styles: Map<string, string>;
  /** Style name for a column of the given width in millimetres. */
  getStyleName: (widthMm: number) => string;
}

export function createColumnStyleRegistry(): ColumnStyleRegistry {
  const styles = new Map<string, string>();

  const getStyleName = (widthMm: number): string => {
    const width = Math.round(widthMm * 100) / 100;
    const styleName = `TableCol_${String(width).replace('.', '_')}`;
    if (!styles.has(styleName)) {
      styles.set(
        styleName,
        `<style:style style:name="${styleName}" style:family="table-column"><style:table-column-properties style:column-width="${width.toFixed(2)}mm"/></style:style>`,
      );
    }
    return styleName;
  };

  return { styles, getStyleName };
}

/**
 * Table cell styles (shading, border).
 *
 * A cell that carries a shading colour or a border of its own gets a derived
 * cell style; every other cell keeps the shared header or body style.
 */
export interface CellStyleRegistry {
  styles: Map<string, string>;
  /** Style name for a cell, empty when the cell needs no style of its own. */
  getStyleName: (baseStyle: string, attrs?: Record<string, unknown>) => string | null;
}

/** The ODF border width of a border width the editor can draw. */
function odtBorderWidth(width: string): number {
  if (width === '4px') return 2.5;
  if (width === '2px') return 1.25;
  return 0.75;
}

export function createCellStyleRegistry(): CellStyleRegistry {
  const styles = new Map<string, string>();

  const getStyleName = (baseStyle: string, attrs?: Record<string, unknown>): string | null => {
    const style = readCellStyle(attrs);
    const noBorder = style.borderStyle === 'none';
    if (!style.background && !style.borderColor && !noBorder) return null;

    // The base style belongs to the name: a header cell and a body cell with
    // the same border are two different styles, because they inherit from
    // different parents.
    const key = [
      baseStyle,
      style.background ?? '',
      style.borderColor ?? '',
      style.borderStyle ?? '',
      style.borderWidth ?? '',
    ].join('_');
    const styleName = `Cell_${key}`;
    if (!styles.has(styleName)) {
      const props: string[] = [];
      if (style.background) props.push(`fo:background-color="${style.background}"`);
      if (noBorder) {
        props.push('fo:border="none"');
      } else if (style.borderColor) {
        const width = odtBorderWidth(style.borderWidth ?? '1px');
        props.push(`fo:border="${width}pt ${style.borderStyle ?? 'solid'} ${style.borderColor}"`);
      }
      styles.set(
        styleName,
        `<style:style style:name="${styleName}" style:family="table-cell" style:parent-style-name="${baseStyle}"><style:table-cell-properties ${props.join(' ')}/></style:style>`,
      );
    }
    return styleName;
  };

  return { styles, getStyleName };
}
