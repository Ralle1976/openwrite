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

const RESERVED_WINDOWS_NAMES = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const MAX_FILENAME_STEM_LENGTH = 120;

/** Convert a document title into a safe lowercase filename stem. */
export function sanitizeFilename(title: string): string {
  const transliterated = title
    .trim()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/Ä/g, 'Ae')
    .replace(/Ö/g, 'Oe')
    .replace(/Ü/g, 'Ue')
    .replace(/ß/g, 'ss');
  let cleaned = (transliterated || 'untitled-document')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  if (cleaned.length > MAX_FILENAME_STEM_LENGTH) {
    cleaned = cleaned.slice(0, MAX_FILENAME_STEM_LENGTH).replace(/-+$/g, '');
  }
  if (!cleaned) return 'untitled-document';
  if (RESERVED_WINDOWS_NAMES.test(cleaned)) {
    return `${cleaned}-file`;
  }
  return cleaned;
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
