import React, { useMemo } from 'react';
import type { Editor } from '@tiptap/react';
import { Check, CheckCheck, FileDiff, X, XCircle } from 'lucide-react';
import type { BandChange } from '../core/bandChangeReview';
import { changeExcerpt, formatChangeTimestamp } from '../core/trackChanges';
import { pendingChanges } from '../extensions/trackChanges';
import { useBandName } from '../hooks/useBandName';
import { useI18n } from '../i18n/context';
import type { TipTapNode } from '../types/document';

export interface ChangesRailProps {
  editor: Editor | null;
  tracking: boolean;
  onTrackingChange: (tracking: boolean) => void;
  author: string;
  onAuthorChange: (author: string) => void;
  docSnapshot: TipTapNode;
  bandChanges: BandChange[];
  onResolveBandChange: (changeId: string, decision: 'accept' | 'reject') => void;
  onResolveAllBandChanges: (decision: 'accept' | 'reject') => void;
  onCloseMobile?: () => void;
}

/**
 * Docked Review / Track Changes Sidebar with action cards ("Annehmen",
 * "Verwerfen", "Alle annehmen", "Alle verwerfen") and author/tracking controls.
 */
export const ChangesRail: React.FC<ChangesRailProps> = ({
  editor,
  tracking,
  onTrackingChange,
  author,
  onAuthorChange,
  docSnapshot,
  bandChanges,
  onResolveBandChange,
  onResolveAllBandChanges,
  onCloseMobile,
}) => {
  const { t, tWith, locale } = useI18n();
  const nameBand = useBandName();

  const changes = useMemo(
    () => (editor ? pendingChanges(editor.schema, editor.state.doc) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor, docSnapshot],
  );

  const openCount = changes.length + bandChanges.length;

  const scrollToChange = (changeId: string) => {
    const sheet = document.querySelector('.ow-prose');
    const target =
      sheet?.querySelector(`ins[data-change-id="${CSS.escape(changeId)}"]`) ??
      sheet?.querySelector(`del[data-change-id="${CSS.escape(changeId)}"]`) ??
      sheet?.querySelector(`[data-mark-change-id="${CSS.escape(changeId)}"]`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const scrollToBandChange = (change: BandChange) => {
    const target = document.querySelector(
      `.ow-band [data-change-id="${CSS.escape(change.changeId)}"]`,
    );
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  if (!editor) return null;

  return (
    <>
      {onCloseMobile && (
        <div className="ow-drawer-backdrop" onClick={onCloseMobile} aria-hidden="true" />
      )}
      <aside
        className="ow-comments-rail ow-changes-rail"
        aria-label={t('changes.sidebarAriaLabel')}
      >
        <div className="ow-comments-header">
          <span className="ow-rail-title">
            {tWith('changes.sidebarTitle', { count: String(openCount) })}
          </span>
          {onCloseMobile && (
            <button
              type="button"
              className="ow-tool-btn ow-mobile-only"
              onClick={onCloseMobile}
              aria-label={t('changes.closeSidebarAriaLabel')}
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="ow-changes-rail-controls">
          <button
            type="button"
            className={`ow-btn ow-btn-compact ow-changes-rail-track-btn${tracking ? ' is-active' : ''}`}
            aria-pressed={tracking}
            onClick={() => onTrackingChange(!tracking)}
            title={tracking ? t('toolbar.stopTracking') : t('toolbar.trackChanges')}
          >
            <FileDiff size={13} />
            <span>{tracking ? t('changes.trackingOn') : t('changes.trackingOff')}</span>
          </button>
          <label className="ow-changes-author">
            <span>{t('changes.author')}</span>
            <input
              type="text"
              value={author}
              placeholder={t('changes.authorPlaceholder')}
              onChange={(event) => onAuthorChange(event.target.value)}
              aria-label={t('changes.author')}
            />
          </label>
          <div className="ow-changes-rail-bulk">
            <button
              type="button"
              className="ow-btn ow-btn-compact"
              disabled={openCount === 0}
              onClick={() => {
                editor.commands.acceptAllChanges();
                onResolveAllBandChanges('accept');
              }}
            >
              <CheckCheck size={12} />
              <span>{t('changes.acceptAll')}</span>
            </button>
            <button
              type="button"
              className="ow-btn ow-btn-compact"
              disabled={openCount === 0}
              onClick={() => {
                editor.commands.rejectAllChanges();
                onResolveAllBandChanges('reject');
              }}
            >
              <XCircle size={12} />
              <span>{t('changes.rejectAll')}</span>
            </button>
          </div>
        </div>

        <div className="ow-comments-list">
          {openCount === 0 ? (
            <p className="ow-outline-empty">{t('changes.empty')}</p>
          ) : (
            <>
              {changes.map((change) => (
                <article
                  key={change.changeId}
                  className={`ow-comment-card ow-change-card is-${change.kind}`}
                  onClick={() => scrollToChange(change.changeId)}
                >
                  <div className="ow-comment-meta">
                    <span className={`ow-change-badge is-${change.kind}`}>
                      {change.block
                        ? t('changes.paragraph')
                        : change.kind === 'insertion'
                          ? t('changes.insertion')
                          : t('changes.deletion')}
                    </span>
                    <span className="ow-comment-author">
                      {change.author || t('comments.authorDefault')}
                    </span>
                    <span className="ow-comment-date">
                      {formatChangeTimestamp(change.date, locale)}
                    </span>
                  </div>
                  <p className={`ow-change-card-quote is-${change.kind}`}>
                    {changeExcerpt(change.text)}
                  </p>
                  <div className="ow-comment-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="ow-btn ow-btn-compact ow-btn-primary"
                      onClick={() => editor.commands.acceptChange(change.changeId)}
                    >
                      <Check size={12} />
                      <span>{t('changes.accept')}</span>
                    </button>
                    <button
                      type="button"
                      className="ow-btn ow-btn-compact"
                      onClick={() => editor.commands.rejectChange(change.changeId)}
                    >
                      <X size={12} />
                      <span>{t('changes.reject')}</span>
                    </button>
                  </div>
                </article>
              ))}
              {bandChanges.map((change) => (
                <article
                  key={`${change.changeId}-${change.variant}-${change.band}-${change.side}-${change.start}`}
                  className={`ow-comment-card ow-change-card is-${change.kind}`}
                  onClick={() => scrollToBandChange(change)}
                >
                  <div className="ow-comment-meta">
                    <span className={`ow-change-badge is-${change.kind}`}>
                      {change.kind === 'insertion'
                        ? t('changes.insertion')
                        : t('changes.deletion')}
                    </span>
                    <span className="ow-comment-author">
                      {nameBand(change.band, change.variant)} ·{' '}
                      {change.side === 'left' ? t('band.sideLeft') : t('band.sideRight')}
                    </span>
                    <span className="ow-comment-date">
                      {formatChangeTimestamp(change.date, locale)}
                    </span>
                  </div>
                  <p className={`ow-change-card-quote is-${change.kind}`}>
                    {changeExcerpt(change.text)}
                  </p>
                  <div className="ow-comment-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="ow-btn ow-btn-compact ow-btn-primary"
                      onClick={() => onResolveBandChange(change.changeId, 'accept')}
                    >
                      <Check size={12} />
                      <span>{t('changes.accept')}</span>
                    </button>
                    <button
                      type="button"
                      className="ow-btn ow-btn-compact"
                      onClick={() => onResolveBandChange(change.changeId, 'reject')}
                    >
                      <X size={12} />
                      <span>{t('changes.reject')}</span>
                    </button>
                  </div>
                </article>
              ))}
            </>
          )}
        </div>
      </aside>
    </>
  );
};
