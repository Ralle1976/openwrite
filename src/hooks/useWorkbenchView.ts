import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import type { Editor } from '@tiptap/react';
import { useCommentActions } from './useCommentActions';
import type { WorkbenchState } from './useWorkbenchState';
import { findHeadingPositionInDoc } from '../core/metrics';
import type { DocumentComment, EditorMode, TipTapNode } from '../types/document';

interface WorkbenchViewArgs {
  editor: Editor | null;
  mode: EditorMode;
  docSnapshot: TipTapNode;
  comments: DocumentComment[];
  setComments: Dispatch<SetStateAction<DocumentComment[]>>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
  /** The find bar belongs to the continuous sheet, so it leaves the preview. */
  setMode: Dispatch<SetStateAction<EditorMode>>;
  state: WorkbenchState;
}

/**
 * The behaviour of the workbench: the navigation between the headings and the
 * margin notes, the find bar and the draft of a note.
 *
 * The state of the columns lives in `useWorkbenchState`; this hook owns what
 * the columns do.
 */
export function useWorkbenchView({
  editor,
  mode,
  docSnapshot,
  comments,
  setComments,
  setStatusMessage,
  setMode,
  state,
}: WorkbenchViewArgs) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const {
    activeCommentId,
    pendingDraft,
    setShowComments,
    setCommentFilter,
    setActiveCommentId,
    setPendingDraft,
    setFindInitialQuery,
    setFindFocusTick,
    setFindFocusTarget,
    setActiveHeadingIndex,
  } = state;

  const openFindBar = useCallback(
    (target: 'find' | 'replace' = 'find') => {
      if (mode !== 'write') {
        setMode('write');
      }
      if (editor) {
        const { from, to, empty } = editor.state.selection;
        if (!empty && to > from) {
          const selected = editor.state.doc.textBetween(from, to, ' ').trim();
          if (selected && selected.length <= 120 && !selected.includes('\n')) {
            setFindInitialQuery(selected);
          }
        }
      }
      setFindFocusTarget(target);
      state.setShowFind(true);
      setFindFocusTick((tick) => tick + 1);
    },
    [editor, mode, setFindFocusTick, setFindFocusTarget, setFindInitialQuery, setMode, state],
  );

  const closeFindBar = useCallback(() => state.setShowFind(false), [state]);

  const handleSelectHeading = useCallback(
    (headingIndex: number) => {
      setActiveHeadingIndex(headingIndex);
      const container = canvasRef.current;
      if (container) {
        const selector =
          mode === 'write'
            ? '.ProseMirror h1, .ProseMirror h2, .ProseMirror h3'
            : '.ow-paged-stack h1, .ow-paged-stack h2, .ow-paged-stack h3';
        const headings = container.querySelectorAll(selector);
        const target = headings[headingIndex];
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
      if (editor && mode === 'write') {
        const pos = findHeadingPositionInDoc(editor.state.doc, headingIndex);
        if (pos !== null) {
          editor.chain().focus().setTextSelection(pos).run();
        }
      }
    },
    [editor, mode, setActiveHeadingIndex],
  );

  const handleSelectComment = useCallback(
    (commentId: string) => {
      setActiveCommentId(commentId);
      const container = canvasRef.current;
      if (!container) return;
      const mark = container.querySelector(`mark[data-comment-id="${CSS.escape(commentId)}"]`);
      if (mark) {
        mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    },
    [setActiveCommentId],
  );

  const commentActions = useCommentActions({
    editor,
    comments,
    activeCommentId,
    pendingDraft,
    docSnapshot,
    mode,
    canvasRef,
    setShowComments,
    setComments,
    setPendingDraft,
    setActiveCommentId,
    setCommentFilter,
    setStatusMessage,
  });

  return {
    canvasRef,
    openFindBar,
    closeFindBar,
    handleSelectHeading,
    handleSelectComment,
    ...commentActions,
  };
}

/** The behaviour of the workbench, as the hook hands it over. */
export type WorkbenchView = ReturnType<typeof useWorkbenchView>;
