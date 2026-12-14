import type {
  DocumentComment,
  DocumentSource,
  OpenWriteSidecarDocument,
  PageSize,
  PageSetup,
  TipTapNode,
} from '../types/document';
import { normalizePageSetup } from './pageSetup';

export type ExportExtension = 'docx' | 'odt' | 'html' | 'md' | 'pdf' | 'openwrite.json';

/** The name of each paper size in a CSS `@page` rule. */
const PRINT_SIZE_TOKENS: Record<PageSize, string> = { A4: 'A4', Letter: 'letter', A5: 'A5' };

/** Convert a document title into a safe lowercase filename stem. */
export function sanitizeFilename(title: string): string {
  const cleaned = (title.trim() || 'untitled-document')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'untitled-document';
}

/** Build a complete export filename from a document title and extension. */
export function buildExportFilename(title: string, extension: ExportExtension): string {
  return `${sanitizeFilename(title)}.${extension}`;
}

/** Build a versioned OpenWrite sidecar JSON payload including optional page setup and tracking state. */
export function buildSidecarDocument(
  title: string,
  doc: TipTapNode,
  comments: DocumentComment[],
  pageSetup?: PageSetup,
  trackChanges?: { tracking: boolean; author: string },
  sources?: DocumentSource[],
): OpenWriteSidecarDocument {
  return {
    version: '0.4',
    title: title.trim() || 'Untitled Document',
    doc,
    comments,
    ...(pageSetup ? { pageSetup: normalizePageSetup(pageSetup) } : {}),
    ...(trackChanges ? { trackChanges } : {}),
    ...(sources && sources.length > 0 ? { sources } : {}),
  };
}

/** Generate dynamic @page CSS rules matching the active PageSetup for print/PDF output. */
export function buildPrintPageCss(pageSetup: PageSetup): string {
  const normalized = normalizePageSetup(pageSetup);
  const sizeToken = PRINT_SIZE_TOKENS[normalized.pageSize];
  return `@page { size: ${sizeToken} ${normalized.orientation}; margin: 0; }`;
}
