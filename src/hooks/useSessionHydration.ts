import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import type { Editor } from '@tiptap/react';
import { useI18n } from '../i18n/context';
import { restoreSessionDocument } from '../core/sessionHydration';
import { createLocalSessionStore, type LocalSessionStore } from '../core/sessionStore';
import { DOCUMENT_RECOVERY_KEY } from '../core/sessionKeys';
import type {
  DocumentComment,
  DocumentSource,
  PageSetup,
  TipTapNode,
  UnreadableDocument,
} from '../types/document';

interface SessionHydrationArgs {
  /** Set once the session is loaded. Gates every write into the session stores. */
  hydratedRef: RefObject<boolean>;
  editor: Editor | null;
  titleStore: LocalSessionStore<string>;
  commentsStore: LocalSessionStore<DocumentComment[]>;
  pageSetupStore: LocalSessionStore<PageSetup>;
  sourcesStore?: LocalSessionStore<DocumentSource[]>;
  docStore: LocalSessionStore<unknown>;
  setTitle: Dispatch<SetStateAction<string>>;
  setComments: Dispatch<SetStateAction<DocumentComment[]>>;
  setPageSetup: Dispatch<SetStateAction<PageSetup>>;
  setSources?: Dispatch<SetStateAction<DocumentSource[]>>;
  setDocSnapshot: Dispatch<SetStateAction<TipTapNode>>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
  /** Runs once the editor state was rebuilt, for UI that is derived from the editor selection. */
  onHydrated: (editor: Editor) => void;
  /** Receives a stored document the editor could not read, with the raw value. */
  onUnreadable: Dispatch<SetStateAction<UnreadableDocument | null>>;
}

/**
 * Load the persisted session once, start the editing session at the stored
 * document and release the editor. Until then the editor is read-only and the
 * `hydratedRef` flag stays false, so nothing can overwrite the stored session.
 *
 * A stored document the editor cannot read (for example one written by a
 * newer build) is reported instead of being replaced silently. The raw value is
 * kept under `DOCUMENT_RECOVERY_KEY`, and the editor is released only after
 * that copy is stored: when it cannot be stored, editing stays locked so that
 * the blank page cannot replace the only copy of the document. Either way the
 * raw value is passed to `onUnreadable`, so a notice can offer it as a file.
 *
 * The editor's own `update` and `selectionUpdate` listeners do not run for the
 * rebuilt state, so the document snapshot is published here and `onHydrated`
 * lets the UI catch up with the selection.
 *
 * Returns whether the editor has been released for editing, so chrome that
 * edits can follow the lock instead of offering formatting that cannot be saved.
 */
export function useSessionHydration({
  hydratedRef,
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
  onHydrated,
  onUnreadable,
}: SessionHydrationArgs): boolean {
  const { t } = useI18n();
  // The translator is read through a ref: the hydration must run once per
  // session. A language switch changes `t`, and with it in the dependency list
  // the effect would re-apply the stored document over the editor — silently
  // rolling back every edit that the 400 ms autosave had not written yet.
  const translateRef = useRef(t);
  translateRef.current = t;
  // False while the session loads, from the moment the editor is released.
  const [editingReleased, setEditingReleased] = useState(false);
  const recoveryStore = useMemo(
    () => createLocalSessionStore<unknown>({ key: DOCUMENT_RECOVERY_KEY, fallback: null }),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      titleStore.load(),
      commentsStore.load(),
      pageSetupStore.load(),
      docStore.load(),
      sourcesStore ? sourcesStore.load() : Promise.resolve({ value: [] as DocumentSource[], ok: true, kept: true }),
    ])
      .then(async ([titleRes, commentsRes, pageSetupRes, docRes, sourcesRes]) => {
        if (cancelled) return;
        setTitle(titleRes.value);
        setComments(commentsRes.value);
        setPageSetup(pageSetupRes.value);
        setSources?.(sourcesRes.value);

        if (editor && !editor.isDestroyed) {
          const keepCopy = async (raw: unknown) => {
            const result = await recoveryStore.save(raw);
            // A skipped write is not a kept copy: while the keeping stands off
            // nothing of the document may reach the browser, so the editor
            // stays locked instead of dropping the only copy of the document.
            return result.ok && result.kept !== false;
          };
          const outcome = await restoreSessionDocument(editor, docRes.value, keepCopy);
          if (cancelled) return;
          setDocSnapshot(editor.getJSON() as TipTapNode);
          onHydrated(editor);
          if (outcome !== 'applied') {
            onUnreadable({ value: docRes.value, locked: outcome === 'unreadable-locked' });
          }
          if (outcome === 'unreadable-locked') {
            setStatusMessage(translateRef.current('status.unreadableLocked'));
            return;
          }
          if (outcome === 'unreadable') {
            setStatusMessage(translateRef.current('status.unreadableCopyKept'));
          }

          // The editor was read-only during hydration, so no user edit can be lost here.
          editor.setEditable(true, false);
          setEditingReleased(true);
          // `autofocus` ran while the editor was still read-only, and ProseMirror
          // does not focus a read-only view: without this the first keystroke of a
          // session would go nowhere.
          if (document.activeElement === document.body) editor.commands.focus();
        }

        hydratedRef.current = true;
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // The editor stays read-only, which keeps the stored session untouched.
        setStatusMessage(translateRef.current('status.sessionLoadFailed'));
        throw error;
      });
    return () => {
      cancelled = true;
    };
  }, [
    hydratedRef,
    editor,
    titleStore,
    commentsStore,
    pageSetupStore,
    sourcesStore,
    docStore,
    recoveryStore,
    setTitle,
    setComments,
    setPageSetup,
    setSources,
    setDocSnapshot,
    setStatusMessage,
    onHydrated,
    onUnreadable,
  ]);

  return editingReleased;
}
