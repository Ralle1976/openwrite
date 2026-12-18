/**
 * The record preparation of the PDF export.
 *
 * Lays the document, its footnotes, the trailing bibliography and the margin
 * notes out and paginates them into the pages of one record.
 */
import type { DocumentComment, DocumentSource, PageSetup, PageSize, TipTapNode } from '../../../types/document';
import { BAND_HEIGHT } from '../draw';
import { collectFootnoteEntries, collectFootnoteReferenceIds } from '../../footnotes';
import { extractPlainText } from '../../metrics';
import { docHasBibliographyNode, formatBibliographyEntry } from '../../sources';
import { documentHasToc } from '../../toc';
import { collectImages } from '../images';
import { layoutBlocks, type LaidBlock, type LaidImage, type TocTargetLocation } from '../layout';
import { nestOutline, outlineEntries, type OutlineItem } from '../outlines';
import { paginate, type PdfPage, type PdfPageGeometry } from '../pagination';
import type { PdfMergeRecord } from './shared';

function buildFootnoteData(doc: TipTapNode): {
  numbers: Map<string, number>;
  blocks: TipTapNode[];
} {
  const entries = collectFootnoteEntries(doc);
  if (entries.length === 0) return { numbers: new Map(), blocks: [] };

  const entryMap = new Map(entries.map((entry) => [entry.id, entry]));
  const numbers = new Map<string, number>();
  const orderedIds: string[] = [];

  for (const id of collectFootnoteReferenceIds(doc)) {
    if (!entryMap.has(id) || numbers.has(id)) continue;
    numbers.set(id, orderedIds.length + 1);
    orderedIds.push(id);
  }
  for (const entry of entries) {
    if (numbers.has(entry.id)) continue;
    numbers.set(entry.id, orderedIds.length + 1);
    orderedIds.push(entry.id);
  }

  const hasEndnote = orderedIds.some((id) => entryMap.get(id)?.kind === 'endnote');
  const blocks: TipTapNode[] = [
    { type: 'horizontalRule' },
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: hasEndnote ? 'Notes' : 'Footnotes' }],
    },
  ];
  for (const id of orderedIds) {
    const entry = entryMap.get(id)!;
    const num = numbers.get(id)!;
    const text = entry.blocks.map((b) => extractPlainText(b)).join(' ').trim();
    blocks.push({
      type: 'paragraph',
      content: [{ type: 'text', text: `[${num}] ${text}` }],
    });
  }
  return { numbers, blocks };
}

/** The margin notes as the blocks of the appendix they are printed as. */
function marginNoteBlocks(comments: DocumentComment[]): TipTapNode[] {
  if (comments.length === 0) return [];
  const blocks: TipTapNode[] = [
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Margin Notes' }],
    },
  ];
  for (const comment of comments) {
    blocks.push({
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: `${comment.author} (${comment.resolved ? 'resolved' : 'open'}): ${comment.text}`,
        },
      ],
    });
  }
  return blocks;
}

/**
 * Take the heading level off a block: the appendix is printed like the
 * document, but its headings are not the document's and stay out of the outline.
 */
function withoutHeading(block: LaidBlock): LaidBlock {
  if (block.kind !== 'text' || block.headingLevel === undefined) return block;
  const plain = { ...block };
  delete plain.headingLevel;
  return plain;
}

function bibliographyTipTapBlocks(sources: readonly DocumentSource[], headingText = 'Bibliography'): TipTapNode[] {
  if (sources.length === 0) return [];
  const blocks: TipTapNode[] = [
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: headingText }],
    },
  ];
  for (const src of sources) {
    const baseText = formatBibliographyEntry({ ...src, url: '' });
    const content: TipTapNode[] = [{ type: 'text', text: baseText }];
    if (src.url) {
      content.push({ type: 'text', text: ' ' });
      content.push({
        type: 'text',
        text: src.url,
        marks: [{ type: 'link', attrs: { href: src.url } }],
      });
    }
    blocks.push({ type: 'paragraph', content });
  }
  return blocks;
}

function expandBibliographyNodes(doc: TipTapNode, sources: readonly DocumentSource[]): TipTapNode {
  if (!doc.content) return doc;
  const expanded: TipTapNode[] = [];
  for (const node of doc.content) {
    if (node.type === 'bibliography') {
      const bibHeading = String(node.attrs?.title ?? '').trim() || 'Bibliography';
      expanded.push(...bibliographyTipTapBlocks(sources, bibHeading));
    } else {
      expanded.push(node);
    }
  }
  return { ...doc, content: expanded };
}

export const DEFAULT_PDF_PAGE_SETUP: PageSetup = {
  pageSize: 'A4',
  orientation: 'portrait',
  marginsMm: { top: 18, right: 20, bottom: 18, left: 20 },
  header: { enabled: false, left: '', right: '' },
  footer: { enabled: false, left: '', right: '' },
};

function collectTocTargets(
  pages: PdfPage[],
  geometry: PdfPageGeometry,
): Map<number, TocTargetLocation> {
  const targets = new Map<number, TocTargetLocation>();
  pages.forEach((page, pageIndex) => {
    for (const placed of page.blocks) {
      if (placed.block.kind !== 'text' || placed.start !== 0) continue;
      const whole = placed.whole ?? placed.block;
      if (whole.headingIndex === undefined) continue;
      targets.set(whole.headingIndex, {
        page: pageIndex,
        left: geometry.marginLeft,
        top: geometry.height - (geometry.marginTop + geometry.headerHeight + placed.offset),
      });
    }
  });
  return targets;
}

export interface PreparedPdfRecord {
  title: string;
  setup: PageSetup;
  geometry: PdfPageGeometry;
  images: Map<string, LaidImage>;
  pages: PdfPage[];
  outline: OutlineItem[];
}

export async function preparePdfRecord(record: PdfMergeRecord): Promise<PreparedPdfRecord> {
  const setup = record.pageSetup ?? DEFAULT_PDF_PAGE_SETUP;
  const geometry = buildPageGeometry(setup);
  const flowWidth = geometry.columnWidth ?? geometry.contentWidth;
  const sources = record.sources ?? [];
  const hasExplicitBib = docHasBibliographyNode(record.doc);
  const effectiveDoc = hasExplicitBib ? expandBibliographyNodes(record.doc, sources) : record.doc;
  const images = await collectImages(effectiveDoc, flowWidth);
  const footnotes = buildFootnoteData(effectiveDoc);
  const trailingBib = !hasExplicitBib && sources.length > 0 ? bibliographyTipTapBlocks(sources) : [];

  const appendix = layoutBlocks(
    { type: 'doc', content: [...footnotes.blocks, ...trailingBib, ...marginNoteBlocks(record.comments ?? [])] },
    flowWidth,
    images,
    footnotes.numbers,
  ).map(withoutHeading);

  const passOneBlocks = layoutBlocks(effectiveDoc, flowWidth, images, footnotes.numbers);
  let pages = paginate([...passOneBlocks, ...appendix], geometry);

  if (documentHasToc(effectiveDoc)) {
    const tocTargets = collectTocTargets(pages, geometry);
    const passTwoBlocks = layoutBlocks(
      effectiveDoc,
      flowWidth,
      images,
      footnotes.numbers,
      tocTargets,
    );
    pages = paginate([...passTwoBlocks, ...appendix], geometry);
  }

  return {
    title: record.title,
    setup,
    geometry,
    images,
    pages,
    outline: nestOutline(outlineEntries(pages, geometry)),
  };
}
const MM_TO_PT = 72 / 25.4;
/** The paper sizes in PDF points; a size the writer does not know does not compile. */
const PAGE_SIZES_PT: Record<PageSize, { width: number; height: number }> = {
  A4: { width: 595.28, height: 841.89 },
  Letter: { width: 612, height: 792 },
  A5: { width: 419.53, height: 595.28 },
};

/** The page geometry in PDF points. */
export function buildPageGeometry(pageSetup: PageSetup): PdfPageGeometry {
  const size = PAGE_SIZES_PT[pageSetup.pageSize];
  const landscape = pageSetup.orientation === 'landscape';
  const width = landscape ? size.height : size.width;
  const height = landscape ? size.width : size.height;

  const marginTop = (pageSetup.marginsMm.top ?? 0) * MM_TO_PT;
  const marginRight = (pageSetup.marginsMm.right ?? 0) * MM_TO_PT;
  const marginBottom = (pageSetup.marginsMm.bottom ?? 0) * MM_TO_PT;
  const marginLeft = (pageSetup.marginsMm.left ?? 0) * MM_TO_PT;

  const headerHeight = pageSetup.header.enabled ? BAND_HEIGHT : 0;
  const footerHeight = pageSetup.footer.enabled ? BAND_HEIGHT : 0;
  const contentTop = marginTop + headerHeight;
  const contentBottom = height - marginBottom - footerHeight;
  const contentWidth = Math.max(40, width - marginLeft - marginRight);
  const colCount = pageSetup.columns?.count && pageSetup.columns.count > 1 ? Math.min(3, pageSetup.columns.count) : 1;
  const colGap = colCount > 1 ? Math.max(0, (pageSetup.columns?.gapMm ?? 8) * MM_TO_PT) : 0;
  const columnWidth = colCount > 1 ? Math.max(40, (contentWidth - colGap * (colCount - 1)) / colCount) : contentWidth;

  return {
    width,
    height,
    marginTop,
    marginRight,
    marginBottom,
    marginLeft,
    contentWidth,
    contentHeight: Math.max(40, contentBottom - contentTop),
    headerHeight,
    footerHeight,
    ...(colCount > 1
      ? {
          columnCount: colCount,
          columnGap: colGap,
          columnDivider: Boolean(pageSetup.columns?.divider),
          columnWidth,
        }
      : {}),
    ...(pageSetup.watermark?.text?.trim() ? { watermark: pageSetup.watermark } : {}),
    ...(pageSetup.pageBorder ? { pageBorder: pageSetup.pageBorder } : {}),
  };
}
