/** What a PDF export takes besides the document. */
import type { DocumentComment, DocumentSource, PageSetup, TipTapNode } from '../../../types/document';

export interface PdfExportOptions {
  /** The author of the change-tracking session, which the `{author}` token of a band shows. */
  author?: string;
  /** Document bibliography sources for rendering Bibliography blocks or trailing references. */
  sources?: DocumentSource[];
}

/** One record of a combined mail-merge PDF export. */
export interface PdfMergeRecord {
  title: string;
  doc: TipTapNode;
  comments?: DocumentComment[];
  pageSetup?: PageSetup;
  sources?: DocumentSource[];
}
