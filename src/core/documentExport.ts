/**
 * The one way a document leaves the editor: title, document, comments and
 * page setup turned into the file of a format. The export menu, the print
 * and a record of the mail merge all go through here — a merged record is
 * written by nothing but the pipeline every other export uses.
 */
import type { DocumentComment, DocumentSource, PageSetup, TipTapNode } from '../types/document';
import { resolveCleanDoc, resolveCleanPageSetup } from './cleanExport';
import { buildExportFilename, type ExportExtension } from './exportHelpers';
import { jsonToStandaloneHtml } from './htmlCodec';
import { jsonToMarkdown } from './markdown';

export type ExportFormat = 'docx' | 'odt' | 'pdf' | 'html' | 'markdown';

export interface ExportRequest {
  format: ExportFormat;
  /** The file is named after it. */
  title: string;
  doc: TipTapNode;
  comments: DocumentComment[];
  pageSetup: PageSetup;
  /** The author of the change-tracking session, which the exports name. */
  author: string;
  /** Registered document bibliography sources. */
  sources?: DocumentSource[];
  /** Strip all tracked-change markup (accept insertions, drop deletions) before writing. */
  cleanExport?: boolean;
}

export interface ExportFile {
  blob: Blob;
  fileName: string;
}

const MIME_TYPES: Record<ExportFormat, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  pdf: 'application/pdf',
  html: 'text/html;charset=utf-8',
  markdown: 'text/markdown;charset=utf-8',
};

const FILE_EXTENSIONS: Record<ExportFormat, ExportExtension> = {
  docx: 'docx',
  odt: 'odt',
  pdf: 'pdf',
  html: 'html',
  markdown: 'md',
};

/** The bytes of a codec as the part of a blob: an array over a buffer of its own. */
const blobPartOf = (bytes: Uint8Array): ArrayBuffer => new Uint8Array(bytes).buffer;

/**
 * The file of one export. The codecs that pack a container of their own
 * load with the format that needs them.
 */
export async function buildExportFile({
  format,
  title,
  doc,
  comments,
  pageSetup,
  author,
  sources = [],
  cleanExport = false,
}: ExportRequest): Promise<ExportFile> {
  const effectiveDoc = cleanExport ? resolveCleanDoc(doc) : doc;
  const effectiveSetup = cleanExport ? resolveCleanPageSetup(pageSetup) : pageSetup;
  const effectiveComments = cleanExport ? [] : comments;
  let data: ArrayBuffer | string;
  if (format === 'docx') {
    const { exportDocxBytes } = await import('./docxCodec');
    data = blobPartOf(await exportDocxBytes(title, effectiveDoc, effectiveComments, effectiveSetup, { author, sources }));
  } else if (format === 'odt') {
    const { exportOdtBytes } = await import('./odtCodec');
    data = blobPartOf(await exportOdtBytes(title, effectiveDoc, effectiveComments, effectiveSetup, { author, sources }));
  } else if (format === 'pdf') {
    const { exportPdfBytes } = await import('./pdf/exportPdf');
    data = blobPartOf(await exportPdfBytes(title, effectiveDoc, effectiveComments, effectiveSetup, { author, sources }));
  } else if (format === 'html') {
    data = jsonToStandaloneHtml(title, effectiveDoc, {
      comments: effectiveComments,
      pageSetup: effectiveSetup,
      sources,
    });
  } else {
    data = jsonToMarkdown(effectiveDoc, effectiveComments, sources, title);
  }
  return {
    blob: new Blob([data], { type: MIME_TYPES[format] }),
    fileName: buildExportFilename(title, FILE_EXTENSIONS[format]),
  };
}
