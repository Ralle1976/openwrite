/**
 * The local document library.
 *
 * A second store beside the single session: the entries stand in their own
 * IndexedDB database, behind the same opt-in switch as the session — while
 * the keeping stands off, nothing is read and nothing is written. An entry
 * carries the document with its comments, its page setup and its sources,
 * so opening it restores the whole review state.
 */
import {
  createLocalSessionStore,
  type AsyncKeyValueBackend,
  type LocalSessionStore,
} from './sessionStore';
import {
  exceedsSidecarDocDepth,
  isImportableSidecarDoc,
  isSafeCommentId,
  sanitizeImportedComments,
  sanitizeImportedSources,
  sanitizeSidecarDoc,
  SidecarDepthError,
} from './importGuards';
import { normalizePageSetup } from './pageSetup';
import type { DocumentComment, DocumentSource, PageSetup, TipTapNode } from '../types/document';

/** The library stands in its own database, so the sweep can name it alone. */
export const LIBRARY_DB_NAME = 'openwrite.library.v1';

/** All entries share the one key, the way the session stores share theirs. */
export const LIBRARY_STORE_KEY = 'library';

/** How many documents the library keeps — the oldest by update fall out. */
export const MAX_LIBRARY_ENTRIES = 50;

/** The JSON size of one stored document, capped so an entry stays readable. */
export const MAX_ENTRY_DOC_CHARS = 1_572_864; // 1.5 MiB

/** A title the list shows is short enough to lay out on one line. */
export const MAX_ENTRY_TITLE_CHARS = 200;

/** One document of the library, with everything the review state carries. */
export interface LibraryEntry {
  id: string;
  title: string;
  doc: TipTapNode;
  comments: DocumentComment[];
  pageSetup: PageSetup;
  sources: DocumentSource[];
  wordCount: number;
  createdAt: string;
  updatedAt: string;
}

/** The id of a new entry: a timestamp and a tail of noise against collisions. */
export function makeLibraryEntryId(): string {
  return `lib-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Whether a raw value can serve as an entry id (selector-safe, bounded). */
export function isSafeEntryId(id: unknown): id is string {
  return isSafeCommentId(id);
}

/** The date an entry names, or now when none or an unreadable one. */
function entryDate(raw: unknown): string {
  if (typeof raw !== 'string' || raw === '') return new Date().toISOString();
  return Number.isNaN(new Date(raw).getTime()) ? new Date().toISOString() : raw;
}

/** One entry out of stored or imported data, or null when unusable. */
function normalizeLibraryEntry(raw: unknown): LibraryEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<LibraryEntry>;
  if (!isSafeEntryId(candidate.id)) return null;
  // Shape-level only: the editor schema decides at open time whether it can
  // read the document (the same gate an imported sidecar passes).
  if (!isImportableSidecarDoc(candidate.doc)) return null;
  if (JSON.stringify(candidate.doc).length > MAX_ENTRY_DOC_CHARS) return null;

  let sanitizedDoc: TipTapNode;
  try {
    sanitizedDoc = sanitizeSidecarDoc(candidate.doc as TipTapNode);
  } catch {
    return null;
  }

  return {
    id: candidate.id,
    title:
      typeof candidate.title === 'string' ? candidate.title.slice(0, MAX_ENTRY_TITLE_CHARS) : '',
    doc: sanitizedDoc,
    comments: sanitizeImportedComments(candidate.comments),
    pageSetup: normalizePageSetup(candidate.pageSetup ?? null),
    sources: sanitizeImportedSources(candidate.sources),
    wordCount:
      typeof candidate.wordCount === 'number' && Number.isFinite(candidate.wordCount)
        ? Math.max(0, Math.floor(candidate.wordCount))
        : 0,
    createdAt: entryDate(candidate.createdAt),
    updatedAt: entryDate(candidate.updatedAt),
  };
}

/**
 * The entries of the library out of stored or imported data: unusable ones
 * fall out, the rest stand newest first and at most the cap of them — the
 * same list the modal shows, whatever came in.
 */
export function normalizeLibraryEntries(raw: unknown): LibraryEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: LibraryEntry[] = [];
  for (const candidate of raw) {
    const entry = normalizeLibraryEntry(candidate);
    if (entry) entries.push(entry);
  }
  entries.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  return entries.slice(0, MAX_LIBRARY_ENTRIES);
}

/** The store of the library: the session store over its own database. */
export function createLibraryStore(
  backend?: AsyncKeyValueBackend | null,
): LocalSessionStore<LibraryEntry[]> {
  const base = createLocalSessionStore<LibraryEntry[]>({
    key: LIBRARY_STORE_KEY,
    fallback: [],
    normalize: normalizeLibraryEntries,
    dbName: LIBRARY_DB_NAME,
    // A backend handed in wins — the tests bring a memory backend so they
    // never touch a browser; without one the store opens IndexedDB itself.
    ...(backend !== undefined ? { backend } : {}),
  });

  return {
    ...base,
    async save(entries) {
      // Reject depth > MAX_SIDECAR_DOC_DEPTH before persisting so an entry
      // cannot report save success and vanish when normalized on reload.
      for (const entry of entries) {
        if (exceedsSidecarDocDepth(entry.doc)) {
          return {
            ok: false,
            backend: backend?.name ?? 'indexeddb',
            error: new SidecarDepthError(),
          };
        }
      }
      return base.save(entries);
    },
  };
}

/** A fresh entry for a document the session hands over. */
export function createLibraryEntry(params: {
  title: string;
  doc: TipTapNode;
  comments: DocumentComment[];
  pageSetup: PageSetup;
  sources: DocumentSource[];
  wordCount: number;
}): LibraryEntry {
  const sanitizedDoc = sanitizeSidecarDoc(params.doc);
  const now = new Date().toISOString();
  return {
    id: makeLibraryEntryId(),
    title: params.title.slice(0, MAX_ENTRY_TITLE_CHARS),
    doc: sanitizedDoc,
    comments: params.comments,
    pageSetup: params.pageSetup,
    sources: params.sources,
    wordCount: Math.max(0, Math.floor(params.wordCount)),
    createdAt: now,
    updatedAt: now,
  };
}
