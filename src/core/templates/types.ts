/**
 * Public shape of the built-in document templates.
 */
import type { DocumentComment, PageSetup, TipTapNode } from '../../types/document';

export type DocumentTemplateId =
  | 'blank'
  | 'business-letter'
  | 'invoice-quote'
  | 'review-contract'
  | 'executive-cv'
  | 'mail-merge-letter'
  | 'handbook-toc'
  | 'project-report'
  | 'technical-spec'
  | 'meeting-minutes';

export interface DocumentTemplate {
  id: DocumentTemplateId;
  name: string;
  category: string;
  description: string;
  defaultTitle: string;
  content: TipTapNode;
  /** Optional localized German content so DE users receive idiomatic Word-ready drafts. */
  deContent?: TipTapNode;
  comments?: DocumentComment[];
  deComments?: DocumentComment[];
  pageSetup?: Partial<PageSetup>;
  dePageSetup?: Partial<PageSetup>;
  /** Automatically enable Track Changes + Review Sidebar on template apply. */
  enableTracking?: boolean;
  /** Preload embedded CSV records and open Mail Merge navigator on template apply. */
  sampleMergeCsv?: string;
}
