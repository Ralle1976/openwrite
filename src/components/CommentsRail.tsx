import React, { useState } from 'react';
import { Check, MessageSquarePlus, Reply, RotateCcw, Trash2, X } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { CommentComposer } from './CommentComposer';
import type { CommentFilter, DocumentComment } from '../types/document';

export interface PendingCommentDraft {
  from: number;
  to: number;
  quote: string;
}

interface CommentsRailProps {
  comments: DocumentComment[];
  filter: CommentFilter;
  onFilterChange: (filter: CommentFilter) => void;
  activeCommentId: string | null;
  onSelectComment: (commentId: string) => void;
  onToggleResolve: (commentId: string) => void;
  onDeleteComment: (commentId: string) => void;
  pendingDraft: PendingCommentDraft | null;
  onStartDraftFromSelection: () => void;
  onCancelDraft: () => void;
  onSubmitDraft: (author: string, text: string) => void;
  /** The answer of a thread: hands parent id, author and text of the reply. */
  onSubmitReply: (parentId: string, author: string, text: string) => void;
  canCommentSelection: boolean;
  onCloseMobile?: () => void;
}

export const CommentsRail: React.FC<CommentsRailProps> = ({
  comments,
  filter,
  onFilterChange,
  activeCommentId,
  onSelectComment,
  onToggleResolve,
  onDeleteComment,
  pendingDraft,
  onStartDraftFromSelection,
  onCancelDraft,
  onSubmitDraft,
  onSubmitReply,
  canCommentSelection,
  onCloseMobile,
}) => {
  const { t, tWith, locale } = useI18n();
  // The thread that is being answered; the composer stands under its parent.
  const [replyTo, setReplyTo] = useState<string | null>(null);

  const openCount = comments.filter((c) => !c.resolved).length;
  const resolvedCount = comments.length - openCount;

  const filteredComments = comments.filter((c) => {
    if (filter === 'open') return !c.resolved;
    if (filter === 'resolved') return c.resolved;
    return true;
  });

  // Replies ride under their parent as a thread; a reply whose parent is
  // filtered out or gone stands in the list on its own.
  const repliesByParent = new Map<string, DocumentComment[]>();
  for (const comment of comments) {
    if (!comment.parentId) continue;
    const list = repliesByParent.get(comment.parentId) ?? [];
    list.push(comment);
    repliesByParent.set(comment.parentId, list);
  }

  const visibleIds = new Set(filteredComments.map((c) => c.id));
  const claimed = new Set<string>();
  const threadGroups: Array<{ parent: DocumentComment; replies: DocumentComment[] }> = [];
  for (const comment of filteredComments) {
    if (claimed.has(comment.id)) continue;
    // A reply whose parent stands in the list is claimed by that parent's
    // group; it only stands alone when the parent is filtered out or gone.
    // Order is no help: a fresh reply is prepended ahead of its parent.
    if (comment.parentId && visibleIds.has(comment.parentId)) continue;
    const replies = (repliesByParent.get(comment.id) ?? []).filter(
      (r) => visibleIds.has(r.id) && !claimed.has(r.id),
    );
    replies.forEach((r) => claimed.add(r.id));
    claimed.add(comment.id);
    threadGroups.push({ parent: comment, replies });
  }

  const formatTime = (date: string): string => {
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime())
      ? ''
      : parsed.toLocaleDateString(locale, { dateStyle: 'short' });
  };

  const handleSubmitReply = (parentId: string, author: string, text: string) => {
    onSubmitReply(parentId, author, text);
    setReplyTo(null);
  };

  const renderCard = (comment: DocumentComment, replyCount = 0, isReply = false) => {
    const isActive = activeCommentId === comment.id;
    return (
      <article
        key={comment.id}
        className={`ow-comment-card ${isActive ? 'is-active' : ''} ${
          comment.resolved ? 'is-resolved' : ''
        } ${isReply ? 'is-reply' : ''}`}
        onClick={() => onSelectComment(comment.id)}
      >
        <div className="ow-comment-meta">
          <span className="ow-comment-author">{comment.author}</span>
          {replyCount > 0 && (
            <span className="ow-comment-thread-badge">
              {tWith('comments.threadBadge', { count: replyCount })}
            </span>
          )}
          <span className="ow-comment-date">{formatTime(comment.createdAt)}</span>
          <span className={`ow-comment-status ${comment.resolved ? 'is-resolved' : 'is-open'}`}>
            {comment.resolved ? t('comments.statusResolved') : t('comments.statusOpen')}
          </span>
        </div>

        {comment.quote && <div className="ow-comment-quote">“{comment.quote}”</div>}

        <p className="ow-comment-body">{comment.text}</p>

        <div className="ow-comment-actions" onClick={(e) => e.stopPropagation()}>
          {!isReply && (
            <button
              type="button"
              className="ow-btn ow-btn-compact"
              onClick={() => onToggleResolve(comment.id)}
              title={comment.resolved ? t('comments.reopenTitle') : t('comments.resolveTitle')}
            >
              {comment.resolved ? <RotateCcw size={12} /> : <Check size={12} />}
              <span>{comment.resolved ? t('comments.reopen') : t('comments.resolve')}</span>
            </button>
          )}
          {!isReply && (
            <button
              type="button"
              className="ow-btn ow-btn-compact"
              onClick={() => setReplyTo((prev) => (prev === comment.id ? null : comment.id))}
              aria-expanded={replyTo === comment.id}
              title={t('comments.replyTitle')}
            >
              <Reply size={12} />
              <span>{t('comments.reply')}</span>
            </button>
          )}
          <button
            type="button"
            className="ow-tool-btn ow-btn-danger-subtle"
            onClick={() => onDeleteComment(comment.id)}
            title={t('comments.deleteTitle')}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </article>
    );
  };

  return (
    <>
      {/* On a narrow screen the rail is a modal overlay: the backdrop closes
          it again, so it can never lock over the document. */}
      {onCloseMobile && (
        <div className="ow-drawer-backdrop" onClick={onCloseMobile} aria-hidden="true" />
      )}

      <aside className="ow-comments-rail" aria-label={t('comments.ariaLabel')}>
        <div className="ow-comments-header">
          <span className="ow-rail-title">{tWith('comments.title', { count: comments.length })}</span>
          <div className="ow-comments-header-actions">
            <button
              type="button"
              className="ow-btn ow-btn-compact"
              disabled={!canCommentSelection}
              onClick={onStartDraftFromSelection}
              title={
                canCommentSelection ? t('comments.addTitle') : t('comments.addTitleDisabled')
              }
            >
              <MessageSquarePlus size={13} />
              <span>{t('comments.add')}</span>
            </button>
            {onCloseMobile && (
              <button
                type="button"
                className="ow-tool-btn ow-mobile-only"
                onClick={onCloseMobile}
                aria-label={t('comments.closeAriaLabel')}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="ow-comments-filters" role="tablist" aria-label={t('comments.filtersAriaLabel')}>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'open'}
            className={`ow-filter-pill ${filter === 'open' ? 'is-active' : ''}`}
            onClick={() => onFilterChange('open')}
          >
            {tWith('comments.filterOpen', { count: openCount })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'resolved'}
            className={`ow-filter-pill ${filter === 'resolved' ? 'is-active' : ''}`}
            onClick={() => onFilterChange('resolved')}
          >
            {tWith('comments.filterResolved', { count: resolvedCount })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`ow-filter-pill ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => onFilterChange('all')}
          >
            {tWith('comments.filterAll', { count: comments.length })}
          </button>
        </div>

        <div className="ow-comments-list">
          {pendingDraft && (
            <CommentComposer
              quote={pendingDraft.quote}
              textPlaceholder={t('comments.textPlaceholder')}
              textAriaLabel={t('comments.textAriaLabel')}
              authorPlaceholder={t('comments.authorPlaceholder')}
              authorAriaLabel={t('comments.authorAriaLabel')}
              cancelLabel={t('comments.cancel')}
              submitLabel={t('comments.save')}
              onCancel={onCancelDraft}
              onSubmit={onSubmitDraft}
            />
          )}

          {filteredComments.length === 0 ? (
            <p className="ow-outline-empty">
              {filter === 'open' ? t('comments.emptyOpen') : t('comments.emptyFiltered')}
            </p>
          ) : (
            threadGroups.map(({ parent, replies }) => (
              <React.Fragment key={parent.id}>
                {renderCard(parent, replies.length)}
                {replies.map((reply) => renderCard(reply, 0, true))}
                {replyTo === parent.id && (
                  <CommentComposer
                    heading={t('comments.reply')}
                    textPlaceholder={t('comments.textPlaceholder')}
                    textAriaLabel={t('comments.textAriaLabel')}
                    authorPlaceholder={t('comments.authorPlaceholder')}
                    authorAriaLabel={t('comments.authorAriaLabel')}
                    cancelLabel={t('comments.cancel')}
                    submitLabel={t('comments.reply')}
                    onCancel={() => setReplyTo(null)}
                    onSubmit={(author, text) => handleSubmitReply(parent.id, author, text)}
                  />
                )}
              </React.Fragment>
            ))
          )}
        </div>
      </aside>
    </>
  );
};
