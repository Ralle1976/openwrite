/**
 * The running head and foot of an OpenDocument file.
 *
 * OpenDocument keeps them on the master page in `styles.xml`. The page number
 * and the page count become real fields (`text:page-number`, `text:page-count`),
 * so the file shows the page it is on instead of a frozen "1 of 1"; the author
 * becomes `text:author-name`, which shows the author the document names.
 */
import { bandChunks, type BandChunk } from './bandChunks';
import {
  findHeaderFooterTokens,
  headerFooterTokenText,
  type HeaderFooterContext,
  type HeaderFooterSegment,
} from './headerFooterTemplate';
import { createChangeRegistry, type ChangeRegistry } from './odtChanges';
import { escapeXml } from './odtXml';
import type { HeaderFooterConfig } from '../types/document';

/** The author field of a band, a live field in every part of the band. */
const AUTHOR_FIELD = '<text:author-name/>';

/** Write one band half as OpenDocument markup. */
function writeSegments(parts: HeaderFooterSegment[]): string {
  return parts
    .map((part) => {
      if (part.kind === 'text') return escapeXml(part.text);
      if (part.kind === 'page') return '<text:page-number text:select-page="current"/>';
      if (part.kind === 'total') return '<text:page-count/>';
      return AUTHOR_FIELD;
    })
    .join('');
}

/**
 * Build the paragraph of a running head or foot.
 *
 * The left half is followed by a tab, so the right half lands on the tab stop
 * at the right margin. Returns an empty string when the band carries no
 * content at all.
 */
export function buildHeaderFooterOdt(
  segments: { left: HeaderFooterSegment[]; right: HeaderFooterSegment[] },
  styleName: string,
): string {
  const parts = [writeSegments(segments.left)];
  if (segments.right.length > 0) {
    parts.push('<text:tab/>');
    parts.push(writeSegments(segments.right));
  }

  const inner = parts.join('');
  if (!inner) return '';
  return `<text:p text:style-name="${styleName}">${inner}</text:p>`;
}

/**
 * The markup of one piece of band text, its fields resolved the way every
 * format writer resolves the fixed tokens of the band.
 */
function writeBandSegments(text: string, ctx: HeaderFooterContext): string {
  const pieces: string[] = [];
  let lastIndex = 0;

  for (const { start, end, token } of findHeaderFooterTokens(text)) {
    if (start > lastIndex) pieces.push(escapeXml(text.slice(lastIndex, start)));
    if (token === 'page') pieces.push('<text:page-number text:select-page="current"/>');
    else if (token === 'total') pieces.push('<text:page-count/>');
    else if (token === 'author') pieces.push(AUTHOR_FIELD);
    else pieces.push(escapeXml(headerFooterTokenText(token, ctx)));
    lastIndex = end;
  }
  if (lastIndex < text.length) pieces.push(escapeXml(text.slice(lastIndex)));
  return pieces.join('');
}

/**
 * The markup of the chunks of a band: changes marked, the rest resolved.
 *
 * An insertion wraps its text in the pair of change markers; a deletion
 * marks its place and keeps its raw template words in the region, the way
 * ODF stores the words of a deletion, so they come back exactly as they
 * went in. A change that reaches over two chunks keeps one region, its
 * words appending in file order.
 */
function writeMarkedChunks(
  chunks: BandChunk[],
  ctx: HeaderFooterContext,
  changes: ChangeRegistry,
): string {
  let xml = '';

  for (const chunk of chunks) {
    if (chunk.kind === 'deletion') {
      const revision = chunk.revision!;
      const region = changes.getRegion(
        revision.changeId,
        'deletion',
        revision.author,
        revision.date,
        chunk.text,
      );
      xml += `<text:change text:change-id="${region.id}"/>`;
      continue;
    }
    const open =
      chunk.kind === 'insertion'
        ? changes.getRegion(
            chunk.revision!.changeId,
            'insertion',
            chunk.revision!.author,
            chunk.revision!.date,
          )
        : null;
    if (open) xml += `<text:change-start text:change-id="${open.id}"/>`;
    xml += writeBandSegments(chunk.text, ctx);
    if (open) xml += `<text:change-end text:change-id="${open.id}"/>`;
  }

  return xml;
}

/**
 * Build the paragraph of a band that carries tracked changes.
 *
 * The halves are chunked by their records instead of resolved, so the file
 * keeps every change marked the way the band shows it. Returns an empty
 * string when the band carries no content at all.
 */
export function buildHeaderFooterTrackedOdt(
  config: HeaderFooterConfig,
  ctx: HeaderFooterContext,
  styleName: string,
): string {
  if (!config.enabled) return '';
  // One registry for the band: its region ids only have to stay apart
  // within the band's own tracked-changes block.
  const changes = createChangeRegistry();
  const left = writeMarkedChunks(bandChunks(config.left, config.revisions?.left), ctx, changes);
  const right = writeMarkedChunks(bandChunks(config.right, config.revisions?.right), ctx, changes);

  const inner = right.length > 0 ? `${left}<text:tab/>${right}` : left;
  if (!inner) return '';
  return `${changes.toXml()}<text:p text:style-name="${styleName}">${inner}</text:p>`;
}

/**
 * The tab stop that carries the right half of a band to the right margin.
 */
export function buildHeaderFooterTabStop(contentWidthMm: number): string {
  return `<style:tab-stops><style:tab-stop style:position="${contentWidthMm.toFixed(1)}mm" style:type="right"/></style:tab-stops>`;
}
