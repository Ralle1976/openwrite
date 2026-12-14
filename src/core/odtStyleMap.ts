/**
 * Style lookup for the .odt importer.
 *
 * Reads the character and paragraph styles of an OpenDocument file and turns
 * them into the inline CSS the editor understands. Table cell styles live in
 * ./odtStyleMap/cellStyles and are re-exported here.
 */
import { findChild, findChildren, type XmlNode } from './odtXml';
import {
  normalizeColor,
  normalizeFontFamily,
  normalizeTextAlign,
  paragraphLayoutToCss,
  textStyleToCss,
  type TextAlignment,
} from './typography';
import { parseOdtFontSize, parseOdtLineHeight } from './typographyFormats';

export { collectCellStyles } from './odtStyleMap/cellStyles';
export type { OdtCellStyle } from './odtStyleMap/cellStyles';

export interface OdtStyleInfo {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  code: boolean;
  quote: boolean;
  hr: boolean;
  /** ODF style family: character styles carry the typography. */
  family: 'text' | 'paragraph' | 'other';
  fontFamily?: string | null;
  fontSize?: number | null;
  color?: string | null;
  backgroundColor?: string | null;
  textAlign?: TextAlignment | null;
  lineHeight?: number | null;
  /** The paragraph starts on a new page (`fo:break-before="page"`). */
  pageBreakBefore: boolean;
  /** Paragraph semantic style role (`Title` / `Subtitle`), when named by the ODT style. */
  styleRole?: 'title' | 'subtitle' | null;
}

export function collectStyleMap(root: XmlNode | null, target: Map<string, OdtStyleInfo>) {
  if (!root) return;
  const containers = [
    findChild(root, 'office:styles'),
    findChild(root, 'office:automatic-styles'),
  ].filter(Boolean) as XmlNode[];

  for (const container of containers) {
    for (const styleEl of findChildren(container, 'style:style')) {
      const name = styleEl.attrs['style:name'];
      if (!name) continue;
      const textProps = findChild(styleEl, 'style:text-properties');
      const paraProps = findChild(styleEl, 'style:paragraph-properties');
      const parentName = styleEl.attrs['style:parent-style-name'];
      const parent = parentName ? target.get(parentName) : undefined;

      const fontFamily = (textProps?.attrs['fo:font-family'] ?? '').toLowerCase();
      const fontPitch = (textProps?.attrs['style:font-pitch'] ?? '').toLowerCase();
      const bg = (paraProps?.attrs['fo:background-color'] ?? '').toLowerCase();
      const borderLeft = paraProps?.attrs['fo:border-left'] ?? '';
      const borderBottom = paraProps?.attrs['fo:border-bottom'] ?? '';

      // A monospace name only means code when the style does not declare a
      // variable pitch, which is how a chosen font without the code mark travels.
      const isCode =
        Boolean(parent?.code) ||
        name === 'P_code' ||
        name.toLowerCase().includes('preformatted') ||
        fontPitch === 'fixed' ||
        (fontPitch !== 'variable' && /consolas|courier|monospace|cascadia|fira code|jetbrains/i.test(fontFamily));

      const isQuote =
        Boolean(parent?.quote) ||
        name === 'P_quote' ||
        name.toLowerCase().includes('quotations') ||
        (Boolean(borderLeft) && !isCode);

      const isHr = name === 'P_hr' || (Boolean(borderBottom) && !borderLeft && !isCode);

      const family = styleEl.attrs['style:family'];
      const resolvedFamily: OdtStyleInfo['family'] =
        family === 'text' ? 'text' : family === 'paragraph' ? 'paragraph' : 'other';
      const displayName = (styleEl.attrs['style:display-name'] ?? '').trim().toLowerCase();
      const lowerName = name.trim().toLowerCase();
      const styleRole: OdtStyleInfo['styleRole'] =
        parent?.styleRole ??
        (lowerName === 'title' || displayName === 'title' || displayName === 'titel'
          ? 'title'
          : lowerName === 'subtitle' || displayName === 'subtitle' || displayName === 'untertitel'
            ? 'subtitle'
            : null);

      target.set(name, {
        bold: Boolean(parent?.bold) || textProps?.attrs['fo:font-weight'] === 'bold',
        italic: Boolean(parent?.italic) || textProps?.attrs['fo:font-style'] === 'italic',
        underline:
          Boolean(parent?.underline) ||
          (Boolean(textProps?.attrs['style:text-underline-style']) &&
            textProps?.attrs['style:text-underline-style'] !== 'none'),
        strike:
          Boolean(parent?.strike) ||
          (Boolean(textProps?.attrs['style:text-line-through-style']) &&
            textProps?.attrs['style:text-line-through-style'] !== 'single'),
        code: isCode || (bg === '#f3f1ec' && /monospace/.test(fontFamily)),
        quote: isQuote,
        hr: isHr,
        family: resolvedFamily,
        fontFamily: normalizeFontFamily(textProps?.attrs['fo:font-family']),
        fontSize: parseOdtFontSize(textProps?.attrs['fo:font-size']),
        color: normalizeColor(textProps?.attrs['fo:color']),
        backgroundColor: normalizeColor(textProps?.attrs['fo:background-color']),
        textAlign: normalizeTextAlign(paraProps?.attrs['fo:text-align']),
        lineHeight: parseOdtLineHeight(paraProps?.attrs['fo:line-height']),
        pageBreakBefore:
          Boolean(parent?.pageBreakBefore) ||
          (paraProps?.attrs['fo:break-before'] ?? '').toLowerCase() === 'page',
        styleRole,
      });
    }
  }
}

/** Inline CSS of a character style, empty when the style carries no typography. */
export function styleTypographyCss(style: OdtStyleInfo | undefined): string {  if (!style || style.family !== 'text') return '';
  return textStyleToCss({
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    color: style.color,
    backgroundColor: style.backgroundColor,
  });
}

/** Inline CSS of a paragraph style, empty when the style carries no layout. */
export function styleLayoutCss(style: OdtStyleInfo | undefined): string {
  if (!style || style.family !== 'paragraph') return '';
  return paragraphLayoutToCss({
    textAlign: style.textAlign,
    lineHeight: style.lineHeight,
  });
}

export function collectListKinds(root: XmlNode | null, target: Map<string, 'bullet' | 'ordered' | 'task'>) {
  if (!root) return;
  const containers = [
    findChild(root, 'office:styles'),
    findChild(root, 'office:automatic-styles'),
  ].filter(Boolean) as XmlNode[];

  for (const container of containers) {
    for (const listStyle of findChildren(container, 'text:list-style')) {
      const name = listStyle.attrs['style:name'];
      if (!name) continue;
      if (name === 'L_task') {
        target.set(name, 'task');
        continue;
      }
      const hasNumber = listStyle.children.some(
        (c) => typeof c !== 'string' && c.tag === 'text:list-level-style-number',
      );
      target.set(name, hasNumber ? 'ordered' : 'bullet');
    }
  }
}
