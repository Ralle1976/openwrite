/**
 * The named styles of a Word document.
 *
 * mammoth maps the structure of a Word file but drops the typography its
 * styles carry, and a style whose id or name is none of the ones mammoth
 * knows loses even its structure: a German file's "Überschrift 2" imports
 * as a plain paragraph. This module reads `word/styles.xml`, resolves the
 * styles through their basedOn chains and the file's own defaults, folds
 * the typography into the paragraphs and runs that follow them, and gives
 * a style with an outline level a mammoth entry so the structure survives.
 */
import { loadDocumentArchive } from './zipGuards';
import { findChild, findChildren, parseXml, type XmlNode } from './odtXml';
import { mergeCss } from './typographyOverlay';
import {
  blockCssFromProps,
  outlineLevelOf,
  runCssFromProps,
  type DocxParagraphTypography,
} from './docxTypography';

/** The resolved typography of one paragraph style. */
export interface DocxStyleTypography {
  /** Human name of the style, e.g. "Überschrift 2". */
  name: string;
  /** The layout the style carries, from the style itself and its chain. */
  blockCss: string;
  /** The character typography the style carries, from itself and its chain. */
  runCss: string;
  /** The outline level the style carries, null when it carries none. */
  outlineLevel: number | null;
}

/** The styles of a Word file, resolved and ready to be folded in. */
export interface DocxStyleTable {
  /** The character typography every run inherits from the file's defaults. */
  defaultRunCss: string;
  /** The layout every paragraph inherits from the file's defaults. */
  defaultBlockCss: string;
  /** The resolved paragraph styles, by style id. */
  paragraphStyles: Map<string, DocxStyleTypography>;
  /** The resolved character styles, by style id. */
  characterStyles: Map<string, string>;
  /** The typography of the file's default paragraph style, when it has one. */
  defaultParagraph: DocxStyleTypography | null;
  /** mammoth entries that give styles mammoth does not know their structure. */
  mammothEntries: string[];
}

/** The parts of a style as the file writes them, before the chain resolves. */
interface RawStyle {
  id: string;
  type: 'paragraph' | 'character';
  name: string;
  basedOn: string | null;
  blockCss: string;
  runCss: string;
  outlineLevel: number | null;
  isDefault: boolean;
}

/** One style of the file, as the file writes it. */
function readStyle(node: XmlNode): RawStyle | null {
  const type = node.attrs['w:type'];
  if (type !== 'paragraph' && type !== 'character') return null;

  const id = node.attrs['w:styleId'];
  if (!id) return null;

  return {
    id,
    type,
    name: findChild(node, 'w:name')?.attrs['w:val'] ?? '',
    basedOn: findChild(node, 'w:basedOn')?.attrs['w:val'] ?? null,
    blockCss: type === 'paragraph' ? blockCssFromProps(findChild(node, 'w:pPr')) : '',
    runCss: runCssFromProps(findChild(node, 'w:rPr')),
    outlineLevel: type === 'paragraph' ? outlineLevelOf(findChild(node, 'w:pPr')) : null,
    isDefault: (node.attrs['w:default'] ?? '').toLowerCase() === '1',
  };
}

/** The typography a style resolves to, with its own values winning. */
interface ResolvedStyle {
  blockCss: string;
  runCss: string;
  outlineLevel: number | null;
}

/**
 * Resolve a style through its basedOn chain, the child winning per property.
 *
 * The chain ends at a style without a basedOn; a style that closes the chain
 * on itself keeps only what it carries itself.
 */
function resolveChain(
  id: string,
  styles: Map<string, RawStyle>,
  visiting: Set<string>,
): ResolvedStyle | null {
  const style = styles.get(id);
  if (!style || visiting.has(id)) return null;
  visiting.add(id);

  const parent = style.basedOn ? resolveChain(style.basedOn, styles, visiting) : null;
  const own = {
    blockCss: style.blockCss,
    runCss: style.runCss,
    outlineLevel: style.outlineLevel,
  };

  visiting.delete(id);
  return parent
    ? {
        blockCss: mergeCss(parent.blockCss, own.blockCss),
        runCss: mergeCss(parent.runCss, own.runCss),
        outlineLevel: own.outlineLevel ?? parent.outlineLevel,
      }
    : own;
}

/**
 * The mammoth entries of the styles mammoth does not know.
 *
 * A style with an outline level is a heading in the file's own language,
 * whatever its id or name says. mammoth already matches the canonical ids
 * and names, so an entry is written only for the styles it would miss —
 * and only when the id works as a selector, which ids with characters
 * outside a class name do not.
 */
function mammothEntriesOf(styles: RawStyle[], resolved: Map<string, ResolvedStyle>): string[] {
  const knownByMammoth = (style: RawStyle): boolean =>
    /^Heading[1-6]$/i.test(style.id) || /^heading [1-6]$/i.test(style.name);

  const entries: string[] = [];
  for (const style of styles) {
    if (style.type !== 'paragraph') continue;
    const outlineLevel = resolved.get(style.id)?.outlineLevel ?? null;
    if (outlineLevel === null || outlineLevel < 0 || outlineLevel > 5) continue;
    if (knownByMammoth(style)) continue;
    if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(style.id)) continue;

    entries.push(`p.${style.id} => h${outlineLevel + 1}:fresh`);
  }
  return entries;
}

/**
 * The styles of a Word file, read and resolved.
 *
 * A file without styles leaves an empty table; nothing of the import
 * depends on the file carrying one.
 */
export async function readDocxStyles(arrayBuffer: ArrayBuffer): Promise<DocxStyleTable> {
  const empty: DocxStyleTable = {
    defaultRunCss: '',
    defaultBlockCss: '',
    paragraphStyles: new Map(),
    characterStyles: new Map(),
    defaultParagraph: null,
    mammothEntries: [],
  };

  const zip = await loadDocumentArchive(arrayBuffer);
  const stylesFile = zip.file('word/styles.xml');
  if (!stylesFile) return empty;

  const root = parseXml(await stylesFile.async('string'));
  if (!root) return empty;

  const defaults = findChild(root, 'w:docDefaults');
  const defaultRunCss = runCssFromProps(findChild(findChild(defaults, 'w:rPrDefault'), 'w:rPr'));
  const defaultBlockCss = blockCssFromProps(findChild(findChild(defaults, 'w:pPrDefault'), 'w:pPr'));

  const raw = new Map<string, RawStyle>();
  for (const node of findChildren(root, 'w:style')) {
    const style = readStyle(node);
    if (style) raw.set(style.id, style);
  }

  const resolved = new Map<string, ResolvedStyle>();
  const visiting = new Set<string>();
  const resolve = (id: string): ResolvedStyle | null => {
    if (!resolved.has(id)) {
      const chain = resolveChain(id, raw, visiting);
      if (chain) resolved.set(id, { ...chain, runCss: mergeCss(defaultRunCss, chain.runCss) });
    }
    return resolved.get(id) ?? null;
  };

  const paragraphStyles = new Map<string, DocxStyleTypography>();
  let defaultParagraph: DocxStyleTypography | null = null;
  for (const style of raw.values()) {
    if (style.type !== 'paragraph') continue;
    const chain = resolve(style.id);
    if (!chain) continue;
    const typography: DocxStyleTypography = {
      name: style.name,
      blockCss: mergeCss(defaultBlockCss, chain.blockCss),
      runCss: chain.runCss,
      outlineLevel: chain.outlineLevel,
    };
    paragraphStyles.set(style.id, typography);
    const namedDefault = style.isDefault || style.id === 'Normal' || style.name === 'Normal';
    if (namedDefault && !defaultParagraph) defaultParagraph = typography;
  }

  const characterStyles = new Map<string, string>();
  for (const style of raw.values()) {
    if (style.type !== 'character') continue;
    const chain = resolve(style.id);
    if (chain) characterStyles.set(style.id, mergeCss(defaultRunCss, chain.runCss));
  }

  return {
    defaultRunCss,
    defaultBlockCss,
    paragraphStyles,
    characterStyles,
    defaultParagraph,
    mammothEntries: mammothEntriesOf([...raw.values()], resolved),
  };
}

/**
 * Fold the typography of the named styles into the paragraphs of the file.
 *
 * The style carries what the file's defaults and its basedOn chain give it;
 * the paragraph and its runs keep what they carry directly, and a character
 * style of a run sits between the two. A paragraph without a style follows
 * the file's default style, the way Word shows it.
 */
function styleRoleForName(styleId: string, styleName?: string): 'title' | 'subtitle' | null {
  const candidates = [styleId, styleName ?? ''].map((s) => s.trim().toLowerCase());
  if (candidates.some((c) => c === 'title' || c === 'titel')) return 'title';
  if (candidates.some((c) => c === 'subtitle' || c === 'untertitel')) return 'subtitle';
  return null;
}

const STOCK_TITLE_RUN_CSS = "font-family: 'Georgia'; font-size: 24pt";
const STOCK_SUBTITLE_RUN_CSS = 'font-size: 13pt; color: #525866';

export function foldParagraphStyles(
  paragraphs: DocxParagraphTypography[],
  table: DocxStyleTable | null,
): DocxParagraphTypography[] {
  if (!table) return paragraphs;

  return paragraphs.map((paragraph) => {
    const style = table.paragraphStyles.get(paragraph.styleId) ?? table.defaultParagraph;
    const styleRole = styleRoleForName(paragraph.styleId, style?.name);
    const rawStyleRunCss = style?.runCss ?? table.defaultRunCss;
    const isStockRoleCss =
      (styleRole === 'title' && rawStyleRunCss === STOCK_TITLE_RUN_CSS) ||
      (styleRole === 'subtitle' && rawStyleRunCss === STOCK_SUBTITLE_RUN_CSS);
    const styleRunCss = isStockRoleCss ? '' : rawStyleRunCss;

    const runs = paragraph.runs.map((run) => {
      const own = run.css || table.characterStyles.get(run.characterStyleId) || '';
      if (!own && !styleRunCss) return run;
      return { ...run, css: mergeCss(styleRunCss, own) };
    });

    return {
      ...paragraph,
      ...(styleRole ? { styleRole } : {}),
      blockCss: style ? mergeCss(style.blockCss, paragraph.blockCss) : paragraph.blockCss,
      runs,
    };
  });
}
