import { useCallback, useEffect, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { useI18n } from '../i18n/context';
import type { Editor } from '@tiptap/react';
import type { PendingCommentDraft } from '../components/CommentsRail';
import type {
  CommentFilter,
  DocumentComment,
  EditorMode,
  TipTapNode,
} from '../types/document';
import { dropOrphanReplies, setThreadResolved, threadMembers } from '../core/commentThreads';

interface CommentActionsArgs {
  editor: Editor | null;
  comments: DocumentComment[];
  activeCommentId: string | null;
  pendingDraft: PendingCommentDraft | null;
  docSnapshot: TipTapNode;
  mode: EditorMode;
  canvasRef: RefObject<HTMLDivElement | null>;
  setShowComments: Dispatch<SetStateAction<boolean>>;
  setComments: Dispatch<SetStateAction<DocumentComment[]>>;
  setPendingDraft: Dispatch<SetStateAction<PendingCommentDraft | null>>;
  setActiveCommentId: Dispatch<SetStateAction<string | null>>;
  setCommentFilter: Dispatch<SetStateAction<CommentFilter>>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
}

/**
 * The margin notes: starting one on a selection, submitting, resolving and
 * deleting it, and keeping its marks in the editor DOM in step with it.
 */
export function useCommentActions({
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
}: CommentActionsArgs) {
  const { t } = useI18n();

  // Sync visual attributes on <mark data-comment-id> elements in the editor DOM
  useEffect(() => {
    const container = canvasRef.current;
    if (!container) return;
    const resolvedSet = new Set(comments.filter((c) => c.resolved).map((c) => c.id));
    const marks = container.querySelectorAll<HTMLElement>('mark[data-comment-id]');
    marks.forEach((el) => {
      const cid = el.getAttribute('data-comment-id') ?? '';
      el.dataset.resolved = resolvedSet.has(cid) ? 'true' : 'false';
      el.dataset.active = activeCommentId === cid ? 'true' : 'false';
    });
  }, [comments, activeCommentId, docSnapshot, mode]);

  const startDraftFromSelection = useCallback(() => {
    if (!editor) return;
    const { from, to, empty } = editor.state.selection;
    if (empty || to <= from) return;
    const quote = editor.state.doc.textBetween(from, to, ' ').trim().slice(0, 140);
    if (!quote) return;
    setShowComments(true);
    setPendingDraft({ from, to, quote });
  }, [editor]);

  const handleSubmitDraft = useCallback(
    (author: string, text: string) => {
      if (!editor || !pendingDraft) return;
      const id = `note-${Date.now().toString(36)}`;
      editor
        .chain()
        .focus()
        .setTextSelection({ from: pendingDraft.from, to: pendingDraft.to })
        .setComment(id)
        .run();

      const newComment: DocumentComment = {
        id,
        author,
        text,
        quote: pendingDraft.quote,
        createdAt: new Date().toISOString(),
        resolved: false,
      };
      setComments((prev) => [newComment, ...prev]);
      setActiveCommentId(id);
      setCommentFilter('open');
      setPendingDraft(null);
      setStatusMessage(t('status.marginNoteAdded'));
    },
    [editor, pendingDraft, t],
  );

  /**
   * The answer of a thread: the reply joins under its parent without a range
   * of its own — the thread resolves as one, so a reply needs no anchor. An
   * answer on a resolved thread opens it again, the way Word reopens it.
   */
  const handleSubmitReply = useCallback(
    (parentId: string, author: string, text: string) => {
      const parent = comments.find((c) => c.id === parentId);
      if (!parent) return;
      const id = `note-${Date.now().toString(36)}`;
      const reply: DocumentComment = {
        id,
        parentId,
        author,
        text,
        quote: '',
        createdAt: new Date().toISOString(),
        resolved: false,
      };
      setComments((prev) => {
        const withReply = [reply, ...prev];
        // A parent that stands resolved carries its thread resolved; the
        // answer opens the conversation again, every member with it.
        return dropOrphanReplies(
          parent.resolved ? setThreadResolved(withReply, parentId, false) : withReply,
        );
      });
      setActiveCommentId(id);
      setStatusMessage(t('status.marginNoteAdded'));
    },
    [comments, setComments, setActiveCommentId, setStatusMessage, t],
  );

  /**
   * The state of a thread switches as one: the resolve of the parent carries
   * every reply with it, so a conversation never stands half done.
   */
  const handleToggleResolveComment = useCallback(
    (commentId: string) => {
      setComments((prev) => {
        const comment = prev.find((c) => c.id === commentId);
        if (!comment) return prev;
        return setThreadResolved(prev, commentId, !comment.resolved);
      });
    },
    [setComments],
  );

  /**
   * A deleted comment takes its replies with it, and the marks of the whole
   * thread leave the document with the cards.
   */
  const handleDeleteComment = useCallback(
    (commentId: string) => {
      if (editor) {
        const { state, view } = editor;
        const members = threadMembers(comments, commentId);
        const tr = state.tr;
        state.doc.descendants((node, pos) => {
          if (!node.isText) return;
          for (const mark of node.marks) {
            if (
              mark.type.name === 'comment' &&
              typeof mark.attrs.commentId === 'string' &&
              members.has(mark.attrs.commentId)
            ) {
              tr.removeMark(pos, pos + node.nodeSize, mark);
            }
          }
        });
        if (tr.docChanged) {
          view.dispatch(tr);
        }
      }
      setComments((prev) => prev.filter((c) => !threadMembers(prev, commentId).has(c.id)));
      setActiveCommentId((prev) => (prev === commentId ? null : prev));
    },
    [editor, comments, setComments, setActiveCommentId],
  );

  return {
    startDraftFromSelection,
    handleSubmitDraft,
    handleSubmitReply,
    handleToggleResolveComment,
    handleDeleteComment,
  };
}
