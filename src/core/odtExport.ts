import JSZip from 'jszip';
import type { DocumentComment, PageSetup, TipTapNode } from '../types/document';
import { BASE_PAGE_DIMENSIONS, bandsCarryAuthor, normalizePageSetup } from './pageSetup';
import { buildHeaderFooterTabStop } from './odtHeaderFooter';
import { buildDocumentStylesXml } from './odtDocumentStyles';
import {
  buildOdtColumns,
  buildOdtPageBorder,
  buildOdtWatermarkHeader,
  buildOdtWatermarkStyles,
} from './odtPageLayout';
import { createChangeRegistry } from './odtChanges';
import { createOdtNoteRenderer } from './odtNotes';
import { createOdtCommentRenderer } from './odtComments';
import {
  createCellStyleRegistry,
  createColumnStyleRegistry,
  createInlineStyleRegistry,
  createParagraphStyleRegistry,
} from './odtStyles';
import { bandParagraphXml, ownBandXml } from './odtExport/bands';
import {
  FIXED_ZIP_DATE,
  ODT_MIME,
  buildMetaXml,
  type OdtExportOptions,
} from './odtExport/serializeHelpers';
import { serializeBodyBlocks } from './odtExport/bodyBlocks';
import { buildAutoStyles, buildContentXml, buildManifestXml } from './odtExport/package';

export type { OdtExportOptions } from './odtExport/serializeHelpers';

/** Export a TipTap JSON document to native OpenDocument Text (.odt) bytes. */
export async function exportOdtBytes(
  title: string,
  doc: TipTapNode,
  comments?: DocumentComment[],
  pageSetup?: PageSetup,
  options?: OdtExportOptions,
): Promise<Uint8Array> {
  const safeTitle = title.trim() || 'Untitled Document';
  const normalizedSetup = normalizePageSetup(pageSetup ?? undefined);
  const paper = BASE_PAGE_DIMENSIONS[normalizedSetup.pageSize];
  const isLandscape = normalizedSetup.orientation === 'landscape';
  const pageWidthMm = isLandscape ? paper.heightMm : paper.widthMm;
  const pageHeightMm = isLandscape ? paper.widthMm : paper.heightMm;

  const registry = createInlineStyleRegistry();
  const paragraphRegistry = createParagraphStyleRegistry();
  const cellRegistry = createCellStyleRegistry();
  const columnRegistry = createColumnStyleRegistry();
  const changes = createChangeRegistry();

  // The notes of the document: a reference in the body names its note, the
  // first reference numbers it, and the note rides inside its reference the
  // way OpenDocument stores notes.
  const noteXml = createOdtNoteRenderer(doc, registry, changes);
  // The comments of the document: an annotation opens with the first text
  // it marks and ends with the last one.
  const commentXml = createOdtCommentRenderer(comments ?? [], doc);

  // The width the text of the page carries, the width a table may use.
  const contentWidthMm = Math.max(
    40,
    pageWidthMm - normalizedSetup.marginsMm.left - normalizedSetup.marginsMm.right,
  );
  const { bodyChunks, pictures } = serializeBodyBlocks({
    doc,
    registry,
    paragraphRegistry,
    cellRegistry,
    columnRegistry,
    changes,
    noteXml,
    commentXml,
    contentWidthMm,
    sources: options?.sources ?? [],
  });

  // The author field of a band shows the author the document names, so the
  // session's author is named only when a band carries the token.
  const namedAuthor = bandsCarryAuthor(normalizedSetup) ? (options?.author ?? '') : null;
  const metaXml = buildMetaXml(safeTitle, options?.timestamp?.trim() ?? '', namedAuthor);

  const hfCtx = {
    title: safeTitle,
    page: 1,
    total: 1,
    pageSize: normalizedSetup.pageSize,
    orientation: normalizedSetup.orientation,
    author: namedAuthor ?? undefined,
  };
  const headerParagraph = bandParagraphXml(normalizedSetup.header, hfCtx, 'Header');
  const footerParagraph = bandParagraphXml(normalizedSetup.footer, hfCtx, 'Footer');
  const watermarkHeaderXml = normalizedSetup.watermark
    ? buildOdtWatermarkHeader(normalizedSetup.watermark, pageWidthMm)
    : '';
  const watermarkStylesXml = normalizedSetup.watermark
    ? buildOdtWatermarkStyles(normalizedSetup.watermark)
    : '';
  const columnsXml = normalizedSetup.columns ? buildOdtColumns(normalizedSetup.columns) : '';
  const pageBorderAttrs = normalizedSetup.pageBorder
    ? buildOdtPageBorder(normalizedSetup.pageBorder)
    : '';

  const headerInner = `${headerParagraph}${watermarkHeaderXml}`;
  const headerXml = headerInner ? `<style:header>${headerInner}</style:header>` : '';
  const footerXml = footerParagraph ? `<style:footer>${footerParagraph}</style:footer>` : '';

  // The title page and the even pages may carry bands of their own;
  // OpenDocument keeps them on the master page next to the running bands.
  const ownBand = (variant: 'first' | 'even', band: 'header' | 'footer'): string =>
    ownBandXml(normalizedSetup, variant, band, hfCtx);
  const firstHeaderXml = ownBand('first', 'header');
  const firstFooterXml = ownBand('first', 'footer');
  const evenHeaderXml = ownBand('even', 'header');
  const evenFooterXml = ownBand('even', 'footer');

  // The tab stop that carries the right half of a band to the right margin.
  const bandContentWidthMm = Math.max(
    40,
    pageWidthMm - normalizedSetup.marginsMm.left - normalizedSetup.marginsMm.right,
  );
  const bandTabStop = buildHeaderFooterTabStop(bandContentWidthMm);

  const stylesXml = buildDocumentStylesXml({
    pageWidthMm,
    pageHeightMm,
    orientation: normalizedSetup.orientation,
    marginsMm: normalizedSetup.marginsMm,
    bandTabStop,
    headerXml,
    footerXml,
    firstHeaderXml,
    firstFooterXml,
    evenHeaderXml,
    evenFooterXml,
    columnsXml,
    pageBorderAttrs,
    watermarkStylesXml,
  });
  const autoStyles = buildAutoStyles(registry, paragraphRegistry, cellRegistry, columnRegistry);
  const contentXml = buildContentXml(autoStyles, changes.toXml(), bodyChunks);
  const manifestXml = buildManifestXml(pictures);

  const zip = new JSZip();
  zip.file('mimetype', ODT_MIME, { compression: 'STORE', date: FIXED_ZIP_DATE });
  zip.file('META-INF/manifest.xml', manifestXml, { date: FIXED_ZIP_DATE });
  zip.file('meta.xml', metaXml, { date: FIXED_ZIP_DATE });
  zip.file('styles.xml', stylesXml, { date: FIXED_ZIP_DATE });
  zip.file('content.xml', contentXml, { date: FIXED_ZIP_DATE });
  for (const pic of pictures) {
    zip.file(pic.href, pic.data, { date: FIXED_ZIP_DATE });
  }

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
