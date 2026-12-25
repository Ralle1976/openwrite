import type { PageSetupLoss } from './importPageSetup';
import type { DocumentComment, DocumentSource, OpenWriteSidecarDocument, PageSetup, TipTapNode } from '../types/document';
import type { TranslationKey } from '../i18n/types';
import { importHtmlDocument } from './htmlCodec';
import { isImportableSidecarDoc, sanitizeImportedComments, sanitizeImportedSources } from './importGuards';
import { importMarkdownDocument } from './markdown';
import { normalizePageSetup } from './pageSetup';

/** Content of an imported file, ready to be handed to the editor. */
export type ImportedContent =
  | { kind: 'html'; html: string }
  | { kind: 'json'; doc: TipTapNode };

export interface ImportedFile {
  content: ImportedContent;
  title: string;
  comments: DocumentComment[];
  pageSetup?: PageSetup;
  trackChanges?: { tracking: boolean; author: string };
  sources?: DocumentSource[];
  /** The parts of the file that OpenWrite could not take over. */
  losses: PageSetupLoss[];
}

export type ImportOutcome =
  | { ok: true; file: ImportedFile }
  | { ok: false; error: string };

/**
 * Validates the node structure of an imported sidecar document.
 *
 * Injected by the caller because only the editor knows which node types it
 * supports — TipTap silently substitutes an empty document for invalid
 * content, which would destroy the user's work on the next autosave.
 */
export type SidecarDocValidator = (doc: unknown) => boolean;

async function readSidecar(file: File, validateDoc: SidecarDocValidator): Promise<ImportOutcome> {
  let parsed: Partial<OpenWriteSidecarDocument>;
  try {
    parsed = JSON.parse(await file.text()) as Partial<OpenWriteSidecarDocument>;
  } catch {
    return { ok: false, error: 'Invalid OpenWrite JSON' };
  }

  if (!isImportableSidecarDoc(parsed.doc) || !validateDoc(parsed.doc)) {
    return { ok: false, error: 'Invalid OpenWrite JSON' };
  }

  const trackChanges =
    parsed.trackChanges && typeof parsed.trackChanges === 'object'
      ? {
          tracking: parsed.trackChanges.tracking === true,
          author: typeof parsed.trackChanges.author === 'string' ? parsed.trackChanges.author : '',
        }
      : undefined;

  const sources = Array.isArray(parsed.sources) ? sanitizeImportedSources(parsed.sources) : undefined;

  return {
    ok: true,
    file: {
      content: { kind: 'json', doc: parsed.doc as TipTapNode },
      title: typeof parsed.title === 'string' ? parsed.title : '',
      comments: sanitizeImportedComments(parsed.comments),
      pageSetup: parsed.pageSetup ? normalizePageSetup(parsed.pageSetup) : undefined,
      ...(trackChanges ? { trackChanges } : {}),
      ...(sources && sources.length > 0 ? { sources } : {}),
      losses: [],
    },
  };
}

/**
 * The largest file the editor reads.
 *
 * A document of this size is already far beyond what a person writes; a
 * bigger file is a zip bomb or a mistake, and reading it would freeze the
 * tab.
 */
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

/** The file types the editor reads; the pickers and the drop zone offer exactly these. */
export const IMPORT_EXTENSIONS = [
  'docx',
  'odt',
  'md',
  'markdown',
  'txt',
  'html',
  'htm',
  'json',
  'owrite',
] as const;

/** The importable file types as the `accept` attribute of a file picker states them. */
export const IMPORT_ACCEPT = IMPORT_EXTENSIONS.map((extension) => `.${extension}`).join(',');

/** Whether a file of that name is of a type the editor reads. */
export function isImportableFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return IMPORT_EXTENSIONS.some((extension) => lower.endsWith(`.${extension}`));
}

/**
 * The translation key that names an import failure on the status line.
 *
 * The importer names a failure the same way in every language; the status
 * line speaks of it in the words of the interface. A failure that has no key
 * here is shown as it is.
 */
export const IMPORT_FAILURE_KEYS: Partial<Record<string, TranslationKey>> = {
  'Invalid OpenWrite JSON': 'status.importInvalidJson',
  'File too large': 'status.importFileTooLarge',
  'Unsupported file type': 'status.importUnsupportedType',
  'Import failed': 'status.importFailed',
};

/** The type of a file as the status line names it: its extension, or its whole name. */
export function importTypeLabel(fileName: string): string {
  return /\.[^.]+$/.exec(fileName)?.[0] ?? fileName;
}

/**
 * Read an imported file into editor-ready content.
 *
 * Supported formats: `.docx`, `.odt`, `.md`, `.markdown`, `.txt`, `.html`,
 * `.htm` and the `.json`/`.owrite` sidecar. A file of any other type resolves
 * to an error outcome, as does a malformed payload.
 */
export async function readImportedFile(
  file: File,
  validateDoc: SidecarDocValidator,
): Promise<ImportOutcome> {
  const lower = file.name.toLowerCase();

  if (file.size > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'File too large' };
  }

  // A type the editor cannot read would end up as Markdown: the bytes of a
  // legacy Word file would push the open document away.
  if (!isImportableFileName(lower)) {
    return { ok: false, error: 'Unsupported file type' };
  }

  try {
    if (lower.endsWith('.docx')) {
      const [{ importDocxBuffer }, buffer] = await Promise.all([
        import('./docxCodec'),
        file.arrayBuffer(),
      ]);
      const imported = await importDocxBuffer(buffer);
      return {
        ok: true,
        file: {
          content: { kind: 'html', html: imported.html || '<p></p>' },
          title: imported.title || file.name.replace(/\.docx$/i, ''),
          comments: sanitizeImportedComments(imported.comments),
          pageSetup: imported.pageSetup ? normalizePageSetup(imported.pageSetup) : undefined,
          losses: imported.losses,
        },
      };
    }

    if (lower.endsWith('.odt')) {
      const [{ importOdtBuffer }, buffer] = await Promise.all([
        import('./odtCodec'),
        file.arrayBuffer(),
      ]);
      const imported = await importOdtBuffer(buffer, file.name);
      return {
        ok: true,
        file: {
          content: { kind: 'html', html: imported.html || '<p></p>' },
          title: imported.title,
          comments: sanitizeImportedComments(imported.comments),
          pageSetup: imported.pageSetup ? normalizePageSetup(imported.pageSetup) : undefined,
          losses: imported.losses,
        },
      };
    }

    if (lower.endsWith('.json') || lower.endsWith('.owrite')) {
      // Awaited, so that a validator that throws ends as an outcome too.
      return await readSidecar(file, validateDoc);
    }

    if (lower.endsWith('.html') || lower.endsWith('.htm')) {
      const imported = importHtmlDocument(await file.text(), file.name);
      return {
        ok: true,
        file: {
          content: { kind: 'html', html: imported.html },
          title: imported.title,
          comments: [],
          losses: [],
        },
      };
    }

    const imported = importMarkdownDocument(await file.text(), file.name);
    return {
      ok: true,
      file: {
        content: { kind: 'html', html: imported.html },
        title: imported.title,
        comments: [],
        losses: [],
      },
    };
  } catch {
    return { ok: false, error: 'Import failed' };
  }
}
