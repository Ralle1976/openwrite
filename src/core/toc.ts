/**
 * Automatic Table of Contents (TOC) extraction, deterministic page-number
 * calculation, and HTML rendering.
 */
import type { PageSetup, TipTapNode } from '../types/document';
import { escapeHtml } from './htmlText';
import { extractPlainText } from './metrics';
import { paginateHtmlBlocks, splitTopLevelHtmlBlocks, type PaginatedSlice } from './pagination';
import { serializeBlockHtml } from './htmlSerializer';

export interface TocEntry {
  id: string;
  index: number;
  level: 1 | 2 | 3;
  text: string;
  slug: string;
  pageNumber: number;
}

export function slugifyHeading(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u00c0-\u024f]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'section'
  );
}

/** Extract all H1-H3 headings from a TipTap document (ignoring pending deletions). */
export function extractTocHeadings(
  doc: TipTapNode | undefined | null,
  maxLevel = 3,
): Array<Omit<TocEntry, 'pageNumber'>> {
  if (!doc) return [];
  const cap = Math.min(3, Math.max(1, maxLevel));
  const entries: Array<Omit<TocEntry, 'pageNumber'>> = [];
  let headingIndex = 0;

  const walk = (node: TipTapNode) => {
    if (node.type === 'heading') {
      const rawLevel = Number(node.attrs?.level ?? 1);
      if (rawLevel >= 1 && rawLevel <= 3) {
        const text = extractPlainText(node, { finalText: true }).trim() || 'Untitled Section';
        if (rawLevel <= cap) {
          entries.push({
            id: `toc-${headingIndex}`,
            index: headingIndex,
            level: rawLevel as 1 | 2 | 3,
            text,
            slug: slugifyHeading(text),
          });
        }
        headingIndex += 1;
      }
      return;
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
    }
  };

  walk(doc);
  return entries;
}

/** Map each heading index (0..N-1) to its 1-based page number from paginated HTML slices. */
export function headingPagesFromSlices(pages: PaginatedSlice[]): Map<number, number> {
  const map = new Map<number, number>();
  let headingIndex = 0;
  for (const page of pages) {
    for (const block of page.htmlBlocks) {
      if (/^<h[1-3]\b/i.test(block)) {
        map.set(headingIndex, page.pageNumber);
        headingIndex += 1;
      }
    }
  }
  return map;
}

/**
 * Compute TOC entries with accurate page numbers matching PagedPreview pagination.
 * Uses the live editor HTML when available (preserving tracked-change structure),
 * otherwise serializes the TipTap AST.
 */
export function computeTocEntriesWithPages(
  doc: TipTapNode | undefined | null,
  pageSetup: PageSetup,
  options?: { maxLevel?: number; html?: string },
): TocEntry[] {
  const headings = extractTocHeadings(doc, options?.maxLevel ?? 3);
  if (headings.length === 0) return [];

  const html =
    options?.html ??
    (doc?.content ?? []).map((block) => serializeBlockHtml(block)).filter(Boolean).join('\n');
  const blocks = splitTopLevelHtmlBlocks(html);
  const pages = paginateHtmlBlocks(blocks, pageSetup);
  const pageByIndex = headingPagesFromSlices(pages);

  return headings.map((entry) => ({
    ...entry,
    pageNumber: pageByIndex.get(entry.index) ?? 1,
  }));
}

/** Render a resolved, clickable HTML TOC block for PagedPreview and standalone HTML export. */
export function renderTocHtml(
  entries: TocEntry[],
  options: { headingTitle: string; emptyLabel: string },
): string {
  const heading = `<p class="ow-toc-heading">${escapeHtml(options.headingTitle)}</p>`;
  if (entries.length === 0) {
    return `<nav class="ow-toc-block" data-ow-toc="" aria-label="${escapeHtml(options.headingTitle)}">${heading}<p class="ow-toc-empty">${escapeHtml(options.emptyLabel)}</p></nav>`;
  }
  const items = entries
    .map(
      (entry) =>
        `<li class="ow-toc-item is-level-${entry.level}"><a href="#${escapeHtml(entry.slug)}" class="ow-toc-link" data-toc-heading-index="${entry.index}"><span class="ow-toc-label">${escapeHtml(entry.text)}</span><span class="ow-toc-leader" aria-hidden="true"></span><span class="ow-toc-page">${entry.pageNumber}</span></a></li>`,
    )
    .join('\n');
  return `<nav class="ow-toc-block" data-ow-toc="" aria-label="${escapeHtml(options.headingTitle)}">${heading}<ol class="ow-toc-list">\n${items}\n</ol></nav>`;
}

/** Check whether a document already contains a Table of Contents block. */
export function documentHasToc(doc: TipTapNode | undefined | null): boolean {
  return Boolean(doc?.content?.some((node) => node.type === 'tableOfContents'));
}

/**
 * Replace any `<div data-ow-toc...></div>` placeholder block inside serialized
 * HTML with resolved clickable TOC entries and accurate page numbers.
 */
export function resolveTocInHtml(
  html: string,
  doc: TipTapNode | undefined | null,
  pageSetup: PageSetup,
  options?: { defaultTitle?: string; emptyLabel?: string },
): string {
  if (!/data-ow-toc/i.test(html)) return html;

  const tocPlaceholderRe = /<div\b[^>]*\bdata-ow-toc\b[^>]*>(?:[\s\S]*?<\/div>)?/gi;
  // Pass 1: estimate with dummy single-digit page numbers so pagination reflects real TOC height.
  const maxLevelMatch = /data-max-level=["']?([1-3])["']?/i.exec(html);
  const maxLevel = maxLevelMatch ? Number(maxLevelMatch[1]) : 3;
  const headingMatch = /<p class="ow-toc-heading">([\s\S]*?)<\/p>/i.exec(html);
  const attrTitleMatch = /data-toc-title="([^"]*)"/i.exec(html);
  const headingTitle =
    (headingMatch ? headingMatch[1].replace(/<[^>]+>/g, '').trim() : '') ||
    (attrTitleMatch ? attrTitleMatch[1].trim() : '') ||
    options?.defaultTitle ||
    'Table of Contents';
  const emptyLabel = options?.emptyLabel || 'Add H1–H3 headings to populate the Table of Contents.';

  const rawHeadings = extractTocHeadings(doc, maxLevel);
  const draftTocHtml = renderTocHtml(
    rawHeadings.map((item) => ({ ...item, pageNumber: 1 })),
    { headingTitle, emptyLabel },
  );
  const pass1Html = html.replace(tocPlaceholderRe, draftTocHtml);
  const pass1Pages = paginateHtmlBlocks(splitTopLevelHtmlBlocks(pass1Html), pageSetup);
  const pageByIndex = headingPagesFromSlices(pass1Pages);
  const resolvedEntries: TocEntry[] = rawHeadings.map((item) => ({
    ...item,
    pageNumber: pageByIndex.get(item.index) ?? 1,
  }));
  const finalTocHtml = renderTocHtml(resolvedEntries, { headingTitle, emptyLabel });
  return html.replace(tocPlaceholderRe, finalTocHtml);
}
