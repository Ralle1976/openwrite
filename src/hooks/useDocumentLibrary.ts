import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useI18n } from '../i18n/context';
import { TEMPLATE_KEYS } from '../i18n/templateKeys';
import {
  createLibraryStore,
  createLibraryEntry,
  type LibraryEntry,
} from '../core/documentLibrary';
import { sanitizeSidecarDoc, SidecarDepthError } from '../core/importGuards';
import { parseSessionDocument } from '../core/sessionHydration';
import { cloneTemplateContent, type DocumentTemplate } from '../core/templates';
import { DEFAULT_PAGE_SETUP, normalizePageSetup } from '../core/pageSetup';
import type { ActiveModal } from '../core/modalGuards';
import type { PendingCommentDraft } from '../components/CommentsRail';
import type { Editor } from '@tiptap/react';
import type { DocumentComment, DocumentSource, PageSetup, TipTapNode } from '../types/document';
import { useLibraryEntries } from './documentLibrary/useLibraryEntries';
import { useLibraryBundle } from './documentLibrary/useLibraryBundle';

export interface UseDocumentLibraryArgs {
  editor: Editor | null;
  docSnapshot: TipTapNode;
  title: string;
  comments: DocumentComment[];
  sources: DocumentSource[];
  pageSetup: PageSetup;
  wordCount: number;
  keeping: boolean;
  setTitle: Dispatch<SetStateAction<string>>;
  setComments: Dispatch<SetStateAction<DocumentComment[]>>;
  setSources: Dispatch<SetStateAction<DocumentSource[]>>;
  setPageSetup: Dispatch<SetStateAction<PageSetup>>;
  setDocSnapshot: Dispatch<SetStateAction<TipTapNode>>;
  setPendingDraft: Dispatch<SetStateAction<PendingCommentDraft | null>>;
  setActiveCommentId: Dispatch<SetStateAction<string | null>>;
  setActiveModal: Dispatch<SetStateAction<ActiveModal | null>>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
}

/**
 * The local document library beside the single session: the entries load at
 * the start when the keeping stands on, the document of the editor can be
 * stored, opened, renamed, duplicated and deleted, and the whole library
 * travels as one backup bundle. Nothing runs against the browser while the
 * keeping stands off — the store itself answers with nothing.
 */
export function useDocumentLibrary({
  editor,
  docSnapshot,
  title,
  comments,
  sources,
  pageSetup,
  wordCount,
  keeping,
  setTitle,
  setComments,
  setSources,
  setPageSetup,
  setDocSnapshot,
  setPendingDraft,
  setActiveCommentId,
  setActiveModal,
  setStatusMessage,
}: UseDocumentLibraryArgs) {
  const { t, tWith, locale } = useI18n();

  const store = useMemo(() => createLibraryStore(), []);
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  // Set by Clear All: a load still on its way must not bring the swept
  // entries back into the list.
  const forgottenRef = useRef(false);

  // The entries load once at the start: behind the keeping switch of the
  // store, so a browser without the keeping answers with an empty library.
  useEffect(() => {
    let cancelled = false;
    void store.load().then((result) => {
      if (cancelled) return;
      if (!forgottenRef.current) setEntries(result.value);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [store]);

  const setNextEntries = useCallback(
    (next: LibraryEntry[]) => {
      setEntries(next);
      void store.save(next);
    },
    [store],
  );

  /** Open the library over the workbench. */
  const openLibrary = useCallback(() => {
    setActiveModal('library');
  }, [setActiveModal]);

  const { renameEntry, duplicateEntry, deleteEntry } = useLibraryEntries({
    entries,
    activeEntryId,
    setNextEntries,
    setActiveEntryId,
    setTitle,
  });
  const { exportBundle, importBundle } = useLibraryBundle({
    entries,
    setNextEntries,
    setStatusMessage,
  });
  /** Store the document of the editor under its entry, or as a new one. */
  const saveActiveToLibrary = useCallback(() => {
    if (!keeping) {
      setStatusMessage(t('library.keepingOff'));
      return;
    }
    if (!docSnapshot) return;
    let sanitizedDoc: TipTapNode;
    try {
      sanitizedDoc = sanitizeSidecarDoc(docSnapshot, locale);
    } catch (error) {
      setStatusMessage(
        error instanceof SidecarDepthError ? t('library.saveTooDeep') : t('library.openFailed'),
      );
      return;
    }
    const now = new Date().toISOString();
    const existing = activeEntryId
      ? entries.find((entry) => entry.id === activeEntryId)
      : undefined;
    let next: LibraryEntry[];
    let id: string;
    if (existing) {
      next = entries.map((entry) =>
        entry.id === activeEntryId
          ? {
              ...entry,
              title: title || entry.title,
              doc: sanitizedDoc,
              comments: comments.map((c) => ({ ...c })),
              pageSetup,
              sources: sources.map((s) => ({ ...s })),
              wordCount,
              updatedAt: now,
            }
          : entry,
      );
      id = existing.id;
    } else {
      const entry = createLibraryEntry({
        title,
        doc: sanitizedDoc,
        comments,
        pageSetup,
        sources,
        wordCount,
      });
      next = [entry, ...entries];
      id = entry.id;
    }
    setNextEntries(next);
    setActiveEntryId(id);
    setStatusMessage(tWith('library.saved', { name: title || t('library.untitled') }));
  }, [
    activeEntryId,
    comments,
    docSnapshot,
    entries,
    keeping,
    locale,
    pageSetup,
    setNextEntries,
    setStatusMessage,
    sources,
    t,
    tWith,
    title,
    wordCount,
  ]);


  /** Open an entry: the editor reads it only when its schema can. */
  const openLibraryEntry = useCallback(
    (id: string) => {
      const entry = entries.find((candidate) => candidate.id === id);
      if (!entry || !editor) return;
      if (!parseSessionDocument(editor.schema, entry.doc)) {
        setStatusMessage(t('library.openFailed'));
        return;
      }
      editor.commands.setContent(entry.doc);
      setDocSnapshot(entry.doc);
      setTitle(entry.title);
      setComments(entry.comments.map((c) => ({ ...c })));
      setPageSetup(normalizePageSetup(entry.pageSetup));
      setSources(entry.sources.map((s) => ({ ...s })));
      setPendingDraft(null);
      setActiveCommentId(null);
      setActiveModal(null);
      setActiveEntryId(id);
      setStatusMessage(tWith('library.opened', { name: entry.title || t('library.untitled') }));
    },
    [
      editor,
      entries,
      setActiveCommentId,
      setActiveModal,
      setComments,
      setDocSnapshot,
      setPageSetup,
      setPendingDraft,
      setSources,
      setStatusMessage,
      setTitle,
      t,
      tWith,
    ],
  );

  /**
   * Start a document from a template inside the library: the editor takes
   * the content the template carries, and — while the keeping stands on —
   * a fresh entry holds it from the first moment. Without the keeping the
   * document starts without a place in the library, the way every new
   * document has always started.
   */
  const createLibraryDocument = useCallback(
    (template: DocumentTemplate) => {
      if (!editor) return;
      const cloned = cloneTemplateContent(template, locale);
      editor.commands.setContent(cloned);
      setDocSnapshot(cloned);
      const entryTitle = template.id === 'blank' ? '' : t(TEMPLATE_KEYS[template.id].defaultTitle);
      setTitle(entryTitle);
      const tplComments =
        locale === 'de' && template.deComments ? template.deComments : template.comments ?? [];
      setComments(tplComments.map((item) => ({ ...item })));
      const tplPageSetup =
        locale === 'de' && template.dePageSetup ? template.dePageSetup : template.pageSetup;
      const entryPageSetup = tplPageSetup
        ? normalizePageSetup({ ...DEFAULT_PAGE_SETUP, ...tplPageSetup })
        : DEFAULT_PAGE_SETUP;
      setPageSetup(entryPageSetup);
      setSources([]);
      setPendingDraft(null);
      setActiveCommentId(null);
      setActiveModal(null);
      if (!keeping) return;
      const entry = createLibraryEntry({
        title: entryTitle,
        doc: cloned,
        comments: tplComments.map((item) => ({ ...item })),
        pageSetup: entryPageSetup,
        sources: [],
        wordCount: 0,
      });
      setNextEntries([entry, ...entries]);
      setActiveEntryId(entry.id);
    },
    [
      editor,
      entries,
      keeping,
      locale,
      setActiveCommentId,
      setActiveModal,
      setComments,
      setDocSnapshot,
      setNextEntries,
      setPageSetup,
      setPendingDraft,
      setSources,
      setTitle,
      t,
    ],
  );

  /** The library is emptied: the list and the stored array are gone. */
  const discardLibrary = useCallback(() => {
    setEntries([]);
    setActiveEntryId(null);
    void store.save([]);
    setStatusMessage(t('library.discarded'));
  }, [setStatusMessage, store, t]);

  /**
   * Clear All: the list in memory goes with the stored array the sweep took.
   * Nothing is written and no status is set — the click says what it did.
   */
  const forgetLibrary = useCallback(() => {
    forgottenRef.current = true;
    setEntries([]);
    setActiveEntryId(null);
  }, []);

  return {
    entries,
    activeEntryId,
    loaded,
    keeping,
    openLibrary,
    saveActiveToLibrary,
    openLibraryEntry,
    createLibraryDocument,
    renameEntry,
    duplicateEntry,
    deleteEntry,
    discardLibrary,
    forgetLibrary,
    exportBundle,
    importBundle,
  };
}

/** The public surface of the library hook, shared by the shell wiring. */
export type UseDocumentLibrary = ReturnType<typeof useDocumentLibrary>;
