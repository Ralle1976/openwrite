import { useMemo, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { createLocalSessionStore, type LocalSessionStore } from '../core/sessionStore';
import { guardSessionDocStore } from '../core/sessionHydration';
import { sanitizeImportedComments } from '../core/importGuards';
import {
  DEFAULT_COMMENTS,
  DEFAULT_DOCUMENT_CONTENT,
  DEFAULT_DOCUMENT_TITLE,
} from '../core/defaultDocument';
import { DEFAULT_PAGE_SETUP, normalizePageSetup } from '../core/pageSetup';
import {
  COMMENTS_KEY,
  DOCUMENT_KEY,
  PAGE_SETUP_KEY,
  SOURCES_KEY,
  TITLE_KEY,
} from '../core/sessionKeys';
import { normalizeSources } from '../core/sources';
import type { DocumentComment, DocumentSource, PageSetup, TipTapNode } from '../types/document';
import type { TranslationKey } from '../i18n/types';

export interface SessionStores {
  docStore: LocalSessionStore<unknown>;
  titleStore: LocalSessionStore<string>;
  commentsStore: LocalSessionStore<DocumentComment[]>;
  pageSetupStore: LocalSessionStore<PageSetup>;
  sourcesStore: LocalSessionStore<DocumentSource[]>;
}

/**
 * The margin notes a stored session carries, read the way an import reads
 * them: a note without a usable id falls out, as on every other way in.
 */
export function normalizeStoredComments(raw: unknown): DocumentComment[] {
  return Array.isArray(raw) ? sanitizeImportedComments(raw) : DEFAULT_COMMENTS;
}

/**
 * The four IndexedDB-backed stores a session consists of, created once.
 *
 * A stored document is passed through untouched: the schema check in
 * `applySessionDocument` decides whether the editor can read it, so that a
 * value it cannot read is reported and kept instead of being swapped for the
 * demo document.
 */
export function useSessionStores(
  setStatusMessage: Dispatch<SetStateAction<string>>,
  /** Read through a ref so the once-created stores stay correct after a language switch. */
  translateRef: RefObject<(key: TranslationKey) => string>,
): SessionStores {
  const docStore = useMemo(
    () =>
      guardSessionDocStore(
        createLocalSessionStore<unknown>({
          key: DOCUMENT_KEY,
          fallback: DEFAULT_DOCUMENT_CONTENT,
          onQuotaError: () => setStatusMessage(translateRef.current('status.autosaveUnavailable')),
        }),
      ),
    [],
  );

  const titleStore = useMemo(
    () =>
      createLocalSessionStore<string>({
        key: TITLE_KEY,
        fallback: DEFAULT_DOCUMENT_TITLE,
        normalize: (raw) =>
          typeof raw === 'string' && raw.trim() ? raw : DEFAULT_DOCUMENT_TITLE,
        serialize: (v) => v,
        deserialize: (raw) => raw,
      }),
    [],
  );

  const commentsStore = useMemo(
    () =>
      createLocalSessionStore<DocumentComment[]>({
        key: COMMENTS_KEY,
        fallback: DEFAULT_COMMENTS,
        normalize: normalizeStoredComments,
      }),
    [],
  );

  const pageSetupStore = useMemo(
    () =>
      createLocalSessionStore<PageSetup>({
        key: PAGE_SETUP_KEY,
        fallback: DEFAULT_PAGE_SETUP,
        normalize: (raw) => normalizePageSetup((raw ?? {}) as Partial<PageSetup>),
      }),
    [],
  );

  const sourcesStore = useMemo(
    () =>
      createLocalSessionStore<DocumentSource[]>({
        key: SOURCES_KEY,
        fallback: [],
        normalize: (raw) => normalizeSources(raw),
      }),
    [],
  );

  return { docStore, titleStore, commentsStore, pageSetupStore, sourcesStore };
}

/** What the editor shows, read-only, until the stored session has been loaded. */
export function initialDocumentContent(docStore: LocalSessionStore<unknown>): TipTapNode {
  const stored = docStore.readSync();
  return stored && typeof stored === 'object' && (stored as TipTapNode).type === 'doc'
    ? (stored as TipTapNode)
    : DEFAULT_DOCUMENT_CONTENT;
}
