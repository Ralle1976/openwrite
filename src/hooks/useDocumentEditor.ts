import { useCallback, useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import TableRow from '@tiptap/extension-table-row';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';

import type { LocalSessionStore } from '../core/sessionStore';
import { IMAGE_DROP_EXTENSION_RE, sanitizeHtmlUrl } from '../core/htmlSanitizer';
import { SidecarDepthError } from '../core/importGuards';
import { findActiveHeadingIndexFromDoc } from '../core/metrics';
import { DEFAULT_PAGE_SETUP } from '../core/pageSetup';
import { useI18n } from '../i18n/context';
import { Bibliography } from '../extensions/bibliography';
import { Citation } from '../extensions/citation';
import { CommentMark } from '../extensions/commentMark';
import { FootnoteExtension } from '../extensions/footnote';
import { FormattingMarks } from '../extensions/formattingMarks';
import { ImageBlock } from '../extensions/imageBlock';
import { PageBreak } from '../extensions/pageBreak';
import { ParagraphWithSpacing, HeadingWithSpacing } from '../extensions/paragraphSpacing';
import { Proofing } from '../extensions/proofing';
import { ResizableTable } from '../extensions/resizableTable';
import { TableColumnShares } from '../extensions/tableColumnWidths';
import { SearchHighlight } from '../extensions/searchHighlight';
import { SignatureBlock } from '../extensions/signatureBlock';
import { TableCell, TableHeader } from '../extensions/tableCell';
import { TableOfContents } from '../extensions/tableOfContents';
import { TextStyle } from '../extensions/textStyle';
import { Deletion, Insertion, TrackChanges } from '../extensions/trackChanges';
import { Subscript } from '../extensions/subscript';
import { Superscript } from '../extensions/superscript';
import type { DocumentSource, PageSetup, TipTapNode } from '../types/document';

/** The autosave waits for a short pause in typing before it writes. */
const AUTOSAVE_DEBOUNCE_MS = 400;

/** TipTap Link extension constrained to OpenWrite's URL-scheme allowlist. */
export function createLinkExtension() {
  const isAllowed = (url: string) => Boolean(url && sanitizeHtmlUrl(url, false));
  return Link.configure({
    openOnClick: false,
    isAllowedUri: (url) => isAllowed(url),
    shouldAutoLink: (url) => isAllowed(url),
  });
}

interface DocumentEditorArgs {
  content: TipTapNode;
  pageSetup?: PageSetup;
  getSources?: () => DocumentSource[];
  onOpenSourcesPanel?: () => void;
  onEditSignature?: () => void;
  /** Gates the autosave until the stored session is loaded. */
  hydratedRef: RefObject<boolean>;
  docStore: LocalSessionStore<unknown>;
  setDocSnapshot: Dispatch<SetStateAction<TipTapNode>>;
  setActiveHeadingIndex: Dispatch<SetStateAction<number>>;
  setCanCommentSelection: Dispatch<SetStateAction<boolean>>;
  setActiveCommentId: Dispatch<SetStateAction<string | null>>;
  setSelectedWords?: Dispatch<SetStateAction<number>>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
}

/**
 * Creates the editor and keeps React state in step with it: the document
 * snapshot, the state derived from the selection, and the autosave.
 */
export function useDocumentEditor({
  content,
  pageSetup = DEFAULT_PAGE_SETUP,
  getSources,
  onOpenSourcesPanel,
  onEditSignature,
  hydratedRef,
  docStore,
  setDocSnapshot,
  setActiveHeadingIndex,
  setCanCommentSelection,
  setActiveCommentId,
  setSelectedWords,
  setStatusMessage,
}: DocumentEditorArgs): Editor | null {
  const { t, locale } = useI18n();
  const pageSetupRef = useRef<PageSetup>(pageSetup);
  pageSetupRef.current = pageSetup;
  const sourcesGetterRef = useRef(getSources);
  sourcesGetterRef.current = getSources;
  const openSourcesPanelRef = useRef(onOpenSourcesPanel);
  openSourcesPanelRef.current = onOpenSourcesPanel;
  const editSignatureRef = useRef(onEditSignature);
  editSignatureRef.current = onEditSignature;

  // The placeholder text is read through a ref so a language switch updates
  // the decoration without recreating the editor (the W1 i18n seam).
  const placeholderRef = useRef(t('editor.placeholder'));
  placeholderRef.current = t('editor.placeholder');
  const unsupportedImageRef = useRef(t('status.unsupportedImage'));
  unsupportedImageRef.current = t('status.unsupportedImage');

  // The autosave is debounced: typing a word writes the document once
  // instead of once per keystroke.
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDocRef = useRef<TipTapNode | null>(null);
  const saveSequenceRef = useRef(0);

  const flushSave = useCallback(async () => {
    const json = pendingDocRef.current;
    if (!json) return;
    pendingDocRef.current = null;
    const sequence = saveSequenceRef.current + 1;
    saveSequenceRef.current = sequence;
    const result = await docStore.save(json);
    // A newer save already reported its own result.
    if (sequence !== saveSequenceRef.current) return;
    // A skipped write is silent: nothing was stored, so the status note must
    // not claim a save, and the standing note of the keeping stays.
    if (result.kept === false) return;
    setStatusMessage(
      result.ok
        ? t('status.saved')
        : result.error instanceof SidecarDepthError
          ? t('status.importTooDeep')
          : t('status.autosaveUnavailable'),
    );
  }, [docStore, setStatusMessage, t]);

  const flushSaveRef = useRef(flushSave);
  flushSaveRef.current = flushSave;

  const editor = useEditor({
      extensions: [
        StarterKit.configure({ paragraph: false, heading: false }),
        ParagraphWithSpacing,
        HeadingWithSpacing,
        Underline,
        TaskList,
        TaskItem.configure({ nested: true }),
        ResizableTable,
        TableColumnShares,
        TableRow,
        TableHeader,
        TableCell,
        createLinkExtension(),
        CommentMark,
        ImageBlock,
        SignatureBlock.configure({
          onEditSignature: () => editSignatureRef.current?.(),
        }),
        PageBreak,
        FootnoteExtension,
        Citation,
        Bibliography.configure({
          getSources: () => sourcesGetterRef.current?.() ?? [],
          onOpenSourcesPanel: () => openSourcesPanelRef.current?.(),
        }),
        TableOfContents.configure({
          getPageSetup: () => pageSetupRef.current,
        }),
        SearchHighlight,
        TextStyle,
        Insertion,
        Deletion,
        TrackChanges,
        Proofing,
        Subscript,
        Superscript,
        FormattingMarks,
        Placeholder.configure({
          placeholder: () => placeholderRef.current,
        }),
      ],
    content,
    autofocus: 'start',
    // The persisted session is hydrated asynchronously (IndexedDB is async-only),
    // so the editor stays read-only until the stored document has been applied.
    editable: false,
    editorProps: {
      attributes: {
        class: 'ow-prose',
        spellcheck: 'true',
      },
      handlePaste: (view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter(
          (file) => file.type.startsWith('image/') || IMAGE_DROP_EXTENSION_RE.test(file.name),
        );
        if (files.length === 0) return false;
        const imageFile = files[0];
        const reader = new FileReader();
        reader.onload = () => {
          if (view.isDestroyed) return;
          const src = typeof reader.result === 'string' ? reader.result : '';
          if (!src) {
            setStatusMessage(unsupportedImageRef.current);
            return;
          }
          const alt = imageFile.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
          const inserted = editorRef.current?.chain().focus().setImageBlock({ src, alt, width: 75 }).run();
          if (!inserted) {
            setStatusMessage(unsupportedImageRef.current);
          }
        };
        reader.readAsDataURL(imageFile);
        return true;
      },
      handleDrop: (view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []).filter(
          (file) => file.type.startsWith('image/') || IMAGE_DROP_EXTENSION_RE.test(file.name),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        const imageFile = files[0];
        const reader = new FileReader();
        reader.onload = () => {
          if (view.isDestroyed) return;
          const src = typeof reader.result === 'string' ? reader.result : '';
          if (!src) {
            setStatusMessage(unsupportedImageRef.current);
            return;
          }
          const alt = imageFile.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
          const inserted = editorRef.current?.chain().focus().setImageBlock({ src, alt, width: 75 }).run();
          if (!inserted) {
            setStatusMessage(unsupportedImageRef.current);
          }
        };
        reader.readAsDataURL(imageFile);
        return true;
      },
    },
    onUpdate: ({ editor: activeEditor }) => {
      const json = activeEditor.getJSON() as TipTapNode;
      setDocSnapshot(json);
      setActiveHeadingIndex(
        findActiveHeadingIndexFromDoc(activeEditor.state.doc, activeEditor.state.selection.from),
      );
      if (!hydratedRef.current) {
        // Only a command can change a read-only editor, for example applying a template.
        setStatusMessage(t('status.autosaveBlockedWhileLoading'));
        return;
      }
      pendingDocRef.current = json;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        void flushSaveRef.current();
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    onSelectionUpdate: ({ editor: activeEditor }) => {
      const { from, to, empty } = activeEditor.state.selection;
      setCanCommentSelection(!empty && to > from);
      setActiveHeadingIndex(findActiveHeadingIndexFromDoc(activeEditor.state.doc, from));
      if (setSelectedWords) {
        const selected = !empty && to > from ? activeEditor.state.doc.textBetween(from, to, ' ').trim() : '';
        const count = selected ? selected.split(/\s+/).filter(Boolean).length : 0;
        setSelectedWords(count);
      }
      const commentAttr = activeEditor.getAttributes('comment').commentId as string | undefined;
      if (commentAttr) {
        setActiveCommentId(commentAttr);
      }
    },
  });
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;

  useEffect(() => {
    if (editor) {
      setDocSnapshot(editor.getJSON() as TipTapNode);
    }
  }, [editor]);

  // An empty transaction refreshes the placeholder decoration without touching
  // the document (no autosave, no selection change) — the W1 i18n seam.
  useEffect(() => {
    if (!editor) return;
    editor.view.dispatch(editor.state.tr);
  }, [editor, locale]);

  // The last change before the editor goes away is still written.
  useEffect(
    () => () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      void flushSaveRef.current();
    },
    [],
  );

  return editor;
}
