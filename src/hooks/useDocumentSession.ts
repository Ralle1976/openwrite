import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { Editor } from '@tiptap/react';

import {
  DEFAULT_COMMENTS,
  DEFAULT_DOCUMENT_CONTENT,
  DEFAULT_DOCUMENT_TITLE,
} from '../core/defaultDocument';
import { isKeepingOn, setKeepingOn } from '../core/keepSetting';
import { SidecarDepthError } from '../core/importGuards';
import { discardStoredSession } from '../core/sessionDiscard';
import { buildPrintPageCss } from '../core/exportHelpers';
import { findActiveHeadingIndexFromDoc } from '../core/metrics';
import type { ActiveModal } from '../core/modalGuards';
import { resetTour } from '../core/onboarding';
import { DEFAULT_PAGE_SETUP } from '../core/pageSetup';
import type { LocalSessionStore } from '../core/sessionStore';
import { DEFAULT_TRACK_CHANGES_SESSION } from '../core/trackChangesSession';
import { useI18n } from '../i18n/context';
import type {
  DocumentComment,
  DocumentSource,
  EditorMode,
  PageSetup,
  TipTapNode,
  UnreadableDocument,
} from '../types/document';
import { useDocumentEditor } from './useDocumentEditor';
import { applySessionDocument } from '../core/sessionHydration';
import { useSessionHydration } from './useSessionHydration';
import { initialDocumentContent, useSessionStores } from './useSessionStores';
import { useTrackChangesSession } from './useTrackChangesSession';
import type { WorkbenchState } from './useWorkbenchState';

/**
 * The session of the document: what it carries, what it is written into and
 * whether the editor may be used at all.
 *
 * Everything the shell shows about the document itself lives here — the
 * editor, the title, the margin notes, the page setup, the modal that may be
 * open and the recording of the changes. The composition root only reads it.
 */
export interface DocumentSession {
  editor: Editor | null;
  /** False until the stored session is loaded; the chrome follows the lock. */
  editingReleased: boolean;
  /** False until the stored session is loaded; nothing may be written before. */
  isSessionHydrated: () => boolean;
  title: string;
  setTitle: Dispatch<SetStateAction<string>>;
  comments: DocumentComment[];
  setComments: Dispatch<SetStateAction<DocumentComment[]>>;
  sources: DocumentSource[];
  setSources: Dispatch<SetStateAction<DocumentSource[]>>;
  mode: EditorMode;
  setMode: Dispatch<SetStateAction<EditorMode>>;
  pageSetup: PageSetup;
  setPageSetup: Dispatch<SetStateAction<PageSetup>>;
  docSnapshot: TipTapNode;
  setDocSnapshot: Dispatch<SetStateAction<TipTapNode>>;
  statusMessage: string;
  setStatusMessage: Dispatch<SetStateAction<string>>;
  /** A stored document the editor could not read. */
  unreadable: UnreadableDocument | null;
  setUnreadable: Dispatch<SetStateAction<UnreadableDocument | null>>;
  /** The one modal that may be open. */
  activeModal: ActiveModal | null;
  setActiveModal: Dispatch<SetStateAction<ActiveModal | null>>;
  /** The hidden file field of the command palette. */
  paletteImportInputRef: RefObject<HTMLInputElement | null>;
  /** The document store; the command palette writes the session with it. */
  docStore: LocalSessionStore<unknown>;
  /** Whether the session is kept in this browser — opt-in, off by default. */
  keeping: boolean;
  /** Throwing the switch on keeps the session; off takes what is stored away. */
  toggleKeeping: (on: boolean) => void;
  /** Opens the clear-all question. */
  openClearAll: () => void;
  /** The click that empties the browser and resets the session in memory. */
  clearEverything: () => void;
  /** True while the changes are recorded. */
  tracking: boolean;
  setTracking: (tracking: boolean) => void;
  /** The name new changes carry. */
  author: string;
  setAuthor: (author: string) => void;
  /** Toggles the recording of the changes on and off. */
  toggleTrackingChanges: () => void;
  /** Opens the template picker. */
  openTemplates: () => void;
  /** Starts the first-run tour again, from the help dialog. */
  restartTour: () => void;
}

/**
 * Owns the session of the document.
 *
 * The state of the workbench is handed in, because the editor writes the
 * selection of the document into the outline and the margin notes.
 */
export function useDocumentSession(workbenchState: WorkbenchState): DocumentSession {
  const { t } = useI18n();
  // The session stores are created once, so they read the translator through a
  // ref to stay correct after a language switch.
  const translateRef = useRef(t);
  translateRef.current = t;

  // The status note opens with what the switch of the keeping says: a browser
  // that keeps nothing must not announce a local save.
  const [statusMessage, setStatusMessage] = useState(() =>
    isKeepingOn() ? t('status.saved') : t('status.notKept'),
  );
  // The switch of the keeping: read once, thrown by the user in the top bar.
  const [keeping, setKeepingState] = useState(() => isKeepingOn());
  // The first start without the keeping throws a record an older version left
  // behind away: nothing of it is ever read (the gate of the stores sees to
  // that), and the sweep makes sure nothing stays in the browser either.
  useEffect(() => {
    if (!isKeepingOn()) void discardStoredSession();
  }, []);
  const [unreadable, setUnreadable] = useState<UnreadableDocument | null>(null);

  const { docStore, titleStore, commentsStore, pageSetupStore, sourcesStore } = useSessionStores(
    setStatusMessage,
    translateRef,
  );

  const [title, setTitle] = useState<string>(() => titleStore.readSync());
  const [comments, setComments] = useState<DocumentComment[]>(() => commentsStore.readSync());
  const [sources, setSources] = useState<DocumentSource[]>(() => sourcesStore.readSync());
  const sourcesRef = useRef<DocumentSource[]>(sources);
  sourcesRef.current = sources;
  const [mode, setMode] = useState<EditorMode>('write');
  const [pageSetup, setPageSetup] = useState<PageSetup>(() => pageSetupStore.readSync());
  // A single slot guarantees at most one SuiteModal (and one focus trap) at a time.
  const [activeModal, setActiveModal] = useState<ActiveModal | null>(null);
  const [docSnapshot, setDocSnapshot] = useState<TipTapNode>(DEFAULT_DOCUMENT_CONTENT);
  const paletteImportInputRef = useRef<HTMLInputElement>(null);

  const initialContent = useMemo(() => initialDocumentContent(docStore), [docStore]);

  const sessionHydratedRef = useRef(false);
  const isSessionHydrated = useCallback(() => sessionHydratedRef.current, []);

  // The setters of the workbench are stable, so the callback below stays
  // stable too — the hydration must run once per session and must not
  // re-apply the stored document over the editor.
  const { setActiveHeadingIndex, setCanCommentSelection, setActiveCommentId } = workbenchState;

  // TipTap does not report the selection of the rebuilt state, so the outline is told about it.
  const syncOutlineToSelection = useCallback(
    (activeEditor: Editor) =>
      setActiveHeadingIndex(
        findActiveHeadingIndexFromDoc(activeEditor.state.doc, activeEditor.state.selection.from),
      ),
    [setActiveHeadingIndex],
  );

  const editor = useDocumentEditor({
    content: initialContent,
    pageSetup,
    getSources: () => sourcesRef.current,
    onOpenSourcesPanel: () => workbenchState.setShowReferencesRail(true),
    onEditSignature: () => setActiveModal('signature'),
    hydratedRef: sessionHydratedRef,
    docStore,
    setDocSnapshot,
    setActiveHeadingIndex,
    setCanCommentSelection,
    setActiveCommentId,
    setSelectedWords: workbenchState.setSelectedWords,
    setStatusMessage,
  });

  const editingReleased = useSessionHydration({
    hydratedRef: sessionHydratedRef,
    editor,
    titleStore,
    commentsStore,
    pageSetupStore,
    sourcesStore,
    docStore,
    setTitle,
    setComments,
    setPageSetup,
    setSources,
    setDocSnapshot,
    setStatusMessage,
    onHydrated: syncOutlineToSelection,
    onUnreadable: setUnreadable,
  });

  const trackChanges = useTrackChangesSession(keeping);

  // The recording of the changes and change author belong to the editor, the
  // switch belongs to the chrome — one effect keeps both in step.
  useEffect(() => {
    if (!editor) return;
    editor.commands.setTrackChanges(trackChanges.tracking);
    editor.commands.setChangeAuthor(trackChanges.author);
  }, [editor, trackChanges.tracking, trackChanges.author, editingReleased]);

  // The saving effects carry `keeping` in their dependencies: throwing the
  // switch on re-runs them once, so the session of the moment is written at
  // once — and while the switch keeps nothing is written, and the gate of
  // the stores turns every save into a skipped write.
  useEffect(() => {
    if (!sessionHydratedRef.current) return;
    void titleStore.save(title);
  }, [title, titleStore, keeping]);

  useEffect(() => {
    if (!sessionHydratedRef.current) return;
    void commentsStore.save(comments);
  }, [comments, commentsStore, keeping]);

  useEffect(() => {
    if (!sessionHydratedRef.current) return;
    void sourcesStore.save(sources);
  }, [sources, sourcesStore, keeping]);

  useEffect(() => {
    if (sessionHydratedRef.current) {
      void pageSetupStore.save(pageSetup);
    }
    if (typeof document === 'undefined') return;
    let styleEl = document.getElementById('ow-print-page-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'ow-print-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = buildPrintPageCss(pageSetup);
  }, [pageSetup, pageSetupStore, keeping]);

  const toggleTrackingChanges = useCallback(() => {
    const next = !trackChanges.tracking;
    trackChanges.setTracking(next);
    if (next && typeof window !== 'undefined' && window.innerWidth > 900) {
      workbenchState.setShowChangesRail(true);
    }
  }, [trackChanges.setTracking, trackChanges.tracking, workbenchState.setShowChangesRail]);

  const openTemplates = useCallback(() => setActiveModal('templates'), []);

  const restartTour = useCallback(() => {
    resetTour();
    setActiveModal('tour');
  }, []);

  const openClearAll = useCallback(() => setActiveModal('clearAll'), []);

  /**
   * The click of Clear All: the browser is emptied first, so no write of a
   * resetting editor can land in it, and the session then resets in memory —
   * the default document, the default title, no margin notes, the default
   * page setup, the recording off and the notice cleared. The switch of the
   * keeping is thrown off with the click, like the entry it wrote. The note
   * draft of the margin goes too: it quotes the text of the document.
   */
  const clearEverything = useCallback(() => {
    setKeepingOn(false);
    setKeepingState(false);
    void discardStoredSession(true);
    if (editor && !editor.isDestroyed) {
      applySessionDocument(editor, DEFAULT_DOCUMENT_CONTENT);
      setDocSnapshot(editor.getJSON() as TipTapNode);
    }
    setTitle(DEFAULT_DOCUMENT_TITLE);
    setComments(DEFAULT_COMMENTS);
    setSources([]);
    setPageSetup(DEFAULT_PAGE_SETUP);
    setUnreadable(null);
    setActiveModal(null);
    workbenchState.setPendingDraft(null);
    workbenchState.setActiveCommentId(null);
    trackChanges.setTracking(false);
    trackChanges.setAuthor(DEFAULT_TRACK_CHANGES_SESSION.author);
    workbenchState.setStarterDismissed(false);
    workbenchState.setSelectedWords(0);
    setStatusMessage(t('status.clearedEverything'));
  }, [editor, trackChanges.setTracking, trackChanges.setAuthor, workbenchState.setPendingDraft, workbenchState.setActiveCommentId, workbenchState.setSelectedWords, workbenchState.setStarterDismissed, t]);

  /**
   * Throwing the switch: on, the keeping writes the entry and the session of
   * the moment at once — the save effects re-run with the flip, and the
   * document of the editor is saved here directly. Off, the entry is taken
   * away and what an earlier visit left behind is discarded, while the work
   * of this tab stays open for editing.
   */
  const toggleKeeping = useCallback(
    (on: boolean) => {
      setKeepingOn(on);
      setKeepingState(on);
      if (!on) {
        void discardStoredSession();
        return;
      }
      if (sessionHydratedRef.current && editor && !editor.isDestroyed) {
        void docStore.save(editor.getJSON() as unknown).then((res) => {
          if (res.error instanceof SidecarDepthError) {
            setStatusMessage(t('status.importTooDeep'));
          }
        });
      }
    },
    [docStore, editor, t],
  );

  return {
    editor,
    editingReleased,
    isSessionHydrated,
    title,
    setTitle,
    comments,
    setComments,
    sources,
    setSources,
    mode,
    setMode,
    pageSetup,
    setPageSetup,
    docSnapshot,
    setDocSnapshot,
    statusMessage,
    setStatusMessage,
    unreadable,
    setUnreadable,
    activeModal,
    setActiveModal,
    paletteImportInputRef,
    docStore,
    keeping,
    toggleKeeping,
    openClearAll,
    clearEverything,
    tracking: trackChanges.tracking,
    setTracking: trackChanges.setTracking,
    author: trackChanges.author,
    setAuthor: trackChanges.setAuthor,
    toggleTrackingChanges,
    openTemplates,
    restartTour,
  };
}
