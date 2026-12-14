/**
 * Typography of a Word document, read from the OOXML.
 *
 * mammoth maps structure (headings, lists, tables, images) but drops the
 * character and paragraph formatting. This module reads that formatting from
 * `word/document.xml` so it can be written back into the HTML.
 */
import { loadDocumentArchive } from './zipGuards';
import { findChild, findChildren, parseXml, type XmlNode } from './odtXml';
import {
  normalizeColor,
  normalizeFontFamily,
  normalizeFontSize,
  normalizeLineHeight,
  paragraphLayoutToCss,
  textStyleToCss,
  type TextAlignment,
} from './typography';
import { docxLineSpacingToLineHeight } from './typographyFormats';

/** Typography of a single run inside a Word paragraph. */
export interface DocxRunTypography {
  text: string;
  /** Inline CSS for the run, empty when the run carries no typography. */
  css: string;
  /** The named character style the run follows, empty when it names none. */
  characterStyleId: string;
}

/** Typography of a single Word paragraph. */
export interface DocxParagraphTypography {
  /** Plain text of the paragraph. */
  text: string;
  /** Inline CSS for the paragraph block, empty when it carries no layout. */
  blockCss: string;
  runs: DocxRunTypography[];
  /** The named paragraph style the paragraph follows, empty when it names none. */
  styleId: string;
  /** Semantic paragraph style role resolved from `word/styles.xml`, when applicable. */
  styleRole?: 'title' | 'subtitle' | null;
  /** The outline level the paragraph carries directly, null when it carries none. */
  outlineLevel: number | null;
  /** The paragraph starts on a new page (break before it or `w:pageBreakBefore`). */
  pageBreakBefore: boolean;
  /** A page break sits behind the paragraph's text. */
  pageBreakAfter: boolean;
}

function docxAlignmentValue(raw: string | undefined): TextAlignment | null {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'left':
      return 'left';
    case 'center':
      return 'center';
    case 'right':
      return 'right';
    case 'both':
    case 'distribute':
      return 'justify';
    default:
      return null;
  }
}

function readRunText(run: XmlNode): string {
  let text = '';
  for (const child of run.children) {
    if (typeof child === 'string') {
      text += child;
      continue;
    }
    if (child.tag === 'w:t' || child.tag === 'w:delText') {
      // The text of a deleted run belongs to the paragraph: the reader keeps
      // it, so that the paragraph still lines up with the markup.
      text += child.children.filter((c): c is string => typeof c === 'string').join('');
    } else if (child.tag === 'w:tab') {
      text += '\t';
    } else if (child.tag === 'w:cr') {
      text += '\n';
    } else if (child.tag === 'w:br') {
      // A page break is a block boundary, not text; a line break is a newline.
      if ((child.attrs['w:type'] ?? '').toLowerCase() !== 'page') text += '\n';
    }
  }
  return text;
}

/**
 * The character typography a properties element carries, as inline CSS.
 *
 * Runs and the styles of the document carry their typography in the same
 * `w:rPr` shape, so the reader of a run and the reader of a style share it.
 */
export function runCssFromProps(props: XmlNode | undefined): string {
  if (!props) return '';

  const fonts = findChild(props, 'w:rFonts');
  const fontFamily = normalizeFontFamily(fonts?.attrs['w:ascii'] ?? fonts?.attrs['w:hAnsi']);

  const size = findChild(props, 'w:sz');
  const fontSize = size ? normalizeFontSize(Number.parseInt(size.attrs['w:val'] ?? '', 10) / 2) : null;

  const color = findChild(props, 'w:color');
  const colorValue = color?.attrs['w:val'];
  const textColor = colorValue && colorValue !== 'auto' ? normalizeColor(`#${colorValue}`) : null;

  const shading = findChild(props, 'w:shd');
  const fill = shading?.attrs['w:fill'];
  const background = fill && fill !== 'auto' ? normalizeColor(`#${fill}`) : null;

  return textStyleToCss({ fontFamily, fontSize, color: textColor, backgroundColor: background });
}

/**
 * The layout a properties element carries, as inline CSS.
 *
 * A style names the alignment and the line height the same way a paragraph
 * does, so the reader of a paragraph and the reader of a style share it.
 */
export function blockCssFromProps(props: XmlNode | undefined): string {
  const jc = props ? findChild(props, 'w:jc') : undefined;
  const spacing = props ? findChild(props, 'w:spacing') : undefined;

  const align = docxAlignmentValue(jc?.attrs['w:val']);
  const lineRule = (spacing?.attrs['w:lineRule'] ?? 'auto').toLowerCase();
  const lineValue = Number.parseInt(spacing?.attrs['w:line'] ?? '', 10);
  const lineHeight =
    lineRule === 'auto' && Number.isFinite(lineValue)
      ? docxLineSpacingToLineHeight(lineValue)
      : null;

  return paragraphLayoutToCss({
    textAlign: align,
    lineHeight: normalizeLineHeight(lineHeight),
  });
}

function readPageBreakFlags(node: XmlNode, props: XmlNode | undefined): {
  pageBreakBefore: boolean;
  pageBreakAfter: boolean;
} {
  const breakBeforeProp = props ? findChild(props, 'w:pageBreakBefore') : undefined;
  let before = false;
  if (breakBeforeProp) {
    const value = (breakBeforeProp.attrs['w:val'] ?? 'true').toLowerCase();
    before = value !== 'false' && value !== '0';
  }

  let after = false;
  let textSeen = false;

  const scanRun = (run: XmlNode) => {
    for (const child of run.children) {
      if (typeof child === 'string') continue;
      if (child.tag === 'w:t') {
        const text = child.children.filter((c): c is string => typeof c === 'string').join('');
        if (text.length > 0) textSeen = true;
      } else if (child.tag === 'w:br' && (child.attrs['w:type'] ?? '').toLowerCase() === 'page') {
        if (textSeen) after = true;
        else before = true;
      }
    }
  };

  for (const child of node.children) {
    if (typeof child === 'string') continue;
    if (child.tag === 'w:r') {
      scanRun(child);
    } else if (child.tag === 'w:hyperlink' || child.tag === 'w:ins' || child.tag === 'w:smartTag') {
      for (const nested of child.children) {
        if (typeof nested !== 'string' && nested.tag === 'w:r') scanRun(nested);
      }
    }
  }

  return { pageBreakBefore: before, pageBreakAfter: after };
}

/** The named character style a run follows, empty when it names none. */
function characterStyleOf(run: XmlNode): string {
  return findChild(findChild(run, 'w:rPr'), 'w:rStyle')?.attrs['w:val'] ?? '';
}

/**
 * The outline level a properties element carries directly, null when it
 * carries none. A paragraph and its style carry the level in the same
 * `w:pPr` shape, so the reader of a paragraph and the reader of a style
 * share it.
 */
export function outlineLevelOf(props: XmlNode | undefined): number | null {
  const raw = findChild(props, 'w:outlineLvl')?.attrs['w:val'];
  const level = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(level) ? level : null;
}

function readParagraph(node: XmlNode): DocxParagraphTypography {
  const props = findChild(node, 'w:pPr');
  const runs: DocxRunTypography[] = [];
  for (const child of node.children) {
    if (typeof child === 'string') continue;
    if (child.tag === 'w:r') {
      runs.push({
        text: readRunText(child),
        css: runCssFromProps(findChild(child, 'w:rPr')),
        characterStyleId: characterStyleOf(child),
      });
    } else if (
      child.tag === 'w:hyperlink' ||
      child.tag === 'w:ins' ||
      child.tag === 'w:del' ||
      child.tag === 'w:smartTag'
    ) {
      // The runs of a deleted text belong to the paragraph as well: the text
      // stays in the document, and the markup has to line up with the markup.
      for (const nested of child.children) {
        if (typeof nested === 'string' || nested.tag !== 'w:r') continue;
        runs.push({
          text: readRunText(nested),
          css: runCssFromProps(findChild(nested, 'w:rPr')),
          characterStyleId: characterStyleOf(nested),
        });
      }
    }
  }

  return {
    text: runs.map((run) => run.text).join(''),
    blockCss: blockCssFromProps(props),
    runs,
    styleId: props ? (findChild(props, 'w:pStyle')?.attrs['w:val'] ?? '') : '',
    outlineLevel: outlineLevelOf(props),
    ...readPageBreakFlags(node, props),
  };
}

/** Read the typography of the top-level paragraphs of a Word document. */
export async function readDocxTypography(
  arrayBuffer: ArrayBuffer,
): Promise<DocxParagraphTypography[]> {
  const zip = await loadDocumentArchive(arrayBuffer);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return [];

  const root = parseXml(await documentFile.async('string'));
  if (!root) return [];

  const body = findChild(root, 'w:body');
  if (!body) return [];

  return findChildren(body, 'w:p').map(readParagraph);
}
