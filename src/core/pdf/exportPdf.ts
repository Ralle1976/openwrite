/**
 * The client side PDF export.
 *
 * The document is laid out on the pages of the chosen paper size, drawn into
 * PDF content streams and written as a real PDF file — without a network call
 * and without a second copy of the document in the page. The record
 * preparation lives in `exportPdf/prepare.ts`, the render pass in
 * `exportPdf/render.ts`, the link annotations in `exportPdf/annotations.ts`.
 */
import type { DocumentComment, PageSetup, TipTapNode } from '../../types/document';
import { type PreparedPdfRecord, preparePdfRecord, DEFAULT_PDF_PAGE_SETUP } from './exportPdf/prepare';
import { renderPreparedRecordsPdf } from './exportPdf/render';
import { type PdfExportOptions, type PdfMergeRecord } from './exportPdf/shared';

export { type PdfExportOptions, type PdfMergeRecord } from './exportPdf/shared';

export { buildPageGeometry } from './exportPdf/prepare';

/** Export a TipTap document to PDF bytes. */
export async function exportPdfBytes(
  title: string,
  doc: TipTapNode,
  comments: DocumentComment[] = [],
  pageSetup?: PageSetup,
  options: PdfExportOptions = {},
): Promise<Uint8Array> {
  const prepared = await preparePdfRecord({
    title,
    doc,
    comments,
    pageSetup,
    sources: options.sources,
  });
  return renderPreparedRecordsPdf([prepared], title, options);
}

/** Export multiple mail-merge records into a single combined multi-page PDF. */
export async function exportMergedCombinedPdfBytes(
  records: PdfMergeRecord[],
  bundleTitle = 'Mail Merge Bundle',
  options: PdfExportOptions = {},
): Promise<Uint8Array> {
  if (records.length === 0) {
    return exportPdfBytes(
      bundleTitle,
      { type: 'doc', content: [{ type: 'paragraph' }] },
      [],
      DEFAULT_PDF_PAGE_SETUP,
      options,
    );
  }
  const prepared: PreparedPdfRecord[] = [];
  for (const record of records) {
    prepared.push(await preparePdfRecord(record));
  }
  return renderPreparedRecordsPdf(prepared, bundleTitle, options);
}
