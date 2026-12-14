import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { FileDiff, ListChecks } from 'lucide-react';
import { changeExcerpt, formatChangeTimestamp } from '../core/trackChanges';
import { pendingChanges } from '../extensions/trackChanges';
import { useI18n } from '../i18n/context';
import { useBandName } from '../hooks/useBandName';
import type { BandChange } from '../core/bandChangeReview';
import type { TipTapNode } from '../types/document';
import { ToolbarPopover } from './ToolbarPopover';

interface ChangesPanelProps {
  editor: Editor | null;
  disabled?: boolean;
  /** True while the changes are recorded. */
  tracking: boolean;
  onTrackingChange: (tracking: boolean) => void;
  /** The document snapshot; it rebuilds the list when the document changes. */
  docSnapshot: TipTapNode;
  /** The name new changes carry; it lives in the session next to the switch. */
  author: string;
  onAuthorChange: (author: string) => void;
  /** The open changes of the bands, listed under the ones of the body. */
  bandChanges?: BandChange[];
  onResolveBandChange?: (changeId: string, decision: 'accept' | 'reject') => void;
  onResolveAllBandChanges?: (decision: 'accept' | 'reject') => void;
}

/**
 * The review of the tracked changes.
 *
 * The first button switches the recording on and off, the second opens the
 * list of the open changes; every change can be accepted or rejected on its
 * own, and the whole list at once.
 */
export const ChangesPanel: React.FC<ChangesPanelProps> = ({
  editor,
  disabled,
  tracking,
  onTrackingChange,
  author,
  onAuthorChange,
  docSnapshot,
  bandChanges,
  onResolveBandChange,
  onResolveAllBandChanges,
}) => {
  const { t, tWith, locale } = useI18n();
  const nameBand = useBandName();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // The author of a change is the name the writer types into the panel.
  useEffect(() => {
    if (!editor) return;
    editor.commands.setChangeAuthor(author);
  }, [editor, author]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const changes = useMemo(
    () => (editor ? pendingChanges(editor.schema, editor.state.doc) : []),
    // The snapshot changes with every edit and rebuilds the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor, docSnapshot],
  );

  const openCount = changes.length + (bandChanges?.length ?? 0);

  if (!editor) return null;

  const scrollToChange = (changeId: string) => {
    const sheet = document.querySelector('.ow-prose');
    const target =
      sheet?.querySelector(`ins[data-change-id="${CSS.escape(changeId)}"]`) ??
      sheet?.querySelector(`del[data-change-id="${CSS.escape(changeId)}"]`) ??
      // A change of a paragraph mark sits on the block, not on text.
      sheet?.querySelector(`[data-mark-change-id="${CSS.escape(changeId)}"]`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const scrollToBandChange = (change: BandChange) => {
    const sheet = document.querySelector('.ow-prose');
    const target =
      sheet?.querySelector(`.ow-band [data-change-id="${CSS.escape(change.changeId)}"]`) ??
      document.querySelector(`.ow-band [data-change-id="${CSS.escape(change.changeId)}"]`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="ow-changes">
      <button
        type="button"
        className={`ow-tool-btn ow-ribbon-text-btn ${tracking ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() => onTrackingChange(!tracking)}
        title={tracking ? t('toolbar.stopTracking') : t('toolbar.trackChanges')}
        aria-pressed={tracking}
      >
        <FileDiff size={14} />
        <span>{tracking ? t('changes.trackingOn') : t('changes.trackingOff')}</span>
      </button>
      <button
        ref={buttonRef}
        type="button"
        className="ow-tool-btn ow-changes-open"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : setOpen(true))}
        title={t('toolbar.openChanges')}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <ListChecks size={14} />
        {openCount > 0 && (
          <span className="ow-changes-count" aria-hidden="true">
            {openCount}
          </span>
        )}
      </button>

      <ToolbarPopover
        open={open}
        anchorRef={buttonRef}
        label={t('changes.panelLabel')}
        align="right"
        width={320}
        className="ow-changes-panel"
        onClose={() => setOpen(false)}
      >
        <div className="ow-changes-header">
          <span className="ow-changes-title">{t('changes.title')}</span>
          <span className="ow-changes-subtitle">
            {tWith('changes.pending', { count: String(openCount) })}
          </span>
        </div>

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

        {openCount === 0 ? (
          <p className="ow-changes-empty">{t('changes.empty')}</p>
        ) : (
          <ul className="ow-changes-list">
            {changes.map((change) => (
              <li key={change.changeId} className={`ow-change is-${change.kind}`}>
                <button
                  type="button"
                  className="ow-change-text"
                  onClick={() => scrollToChange(change.changeId)}
                  title={t('changes.jumpToChange')}
                >
                  <span className="ow-change-kind">
                    {change.block
                      ? t('changes.paragraph')
                      : change.kind === 'insertion'
                        ? t('changes.insertion')
                        : t('changes.deletion')}
                  </span>
                  <span className="ow-change-excerpt">{changeExcerpt(change.text)}</span>
                  <span className="ow-change-meta">
                    {[change.author, formatChangeTimestamp(change.date, locale)].filter(Boolean).join(' · ')}
                  </span>
                </button>
                <span className="ow-change-actions">
                  <button
                    type="button"
                    className="ow-btn ow-btn-compact"
                    onClick={() => editor.commands.acceptChange(change.changeId)}
                    title={t('changes.accept')}
                  >
                    {t('changes.accept')}
                  </button>
                  <button
                    type="button"
                    className="ow-btn ow-btn-compact"
                    onClick={() => editor.commands.rejectChange(change.changeId)}
                    title={t('changes.reject')}
                  >
                    {t('changes.reject')}
                  </button>
                </span>
              </li>
            ))}
            {(bandChanges ?? []).map((change) => (
              <li
                key={`${change.changeId}-${change.variant}-${change.band}-${change.side}-${change.start}`}
                className={`ow-change is-${change.kind}`}
              >
                <button
                  type="button"
                  className="ow-change-text"
                  onClick={() => scrollToBandChange(change)}
                  title={t('changes.jumpToChange')}
                >
                  <span className="ow-change-kind">
                    {change.kind === 'insertion'
                      ? t('changes.insertion')
                      : t('changes.deletion')}
                    {' · '}
                    {nameBand(change.band, change.variant)} ·{' '}
                    {change.side === 'left' ? t('band.sideLeft') : t('band.sideRight')}
                  </span>
                  <span className="ow-change-excerpt">{changeExcerpt(change.text)}</span>
                  <span className="ow-change-meta">
                    {[change.author, formatChangeTimestamp(change.date, locale)].filter(Boolean).join(' · ')}
                  </span>
                </button>
                <span className="ow-change-actions">
                  <button
                    type="button"
                    className="ow-btn ow-btn-compact"
                    onClick={() => onResolveBandChange?.(change.changeId, 'accept')}
                    title={t('changes.accept')}
                  >
                    {t('changes.accept')}
                  </button>
                  <button
                    type="button"
                    className="ow-btn ow-btn-compact"
                    onClick={() => onResolveBandChange?.(change.changeId, 'reject')}
                    title={t('changes.reject')}
                  >
                    {t('changes.reject')}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="ow-changes-footer">
        <button
          type="button"
          className="ow-btn ow-btn-compact"
          disabled={openCount === 0}
          onClick={() => {
            editor.commands.acceptAllChanges();
            onResolveAllBandChanges?.('accept');
          }}
        >
          {t('changes.acceptAll')}
        </button>
        <button
          type="button"
          className="ow-btn ow-btn-compact"
          disabled={openCount === 0}
          onClick={() => {
            editor.commands.rejectAllChanges();
            onResolveAllBandChanges?.('reject');
          }}
        >
          {t('changes.rejectAll')}
        </button>
        </div>
      </ToolbarPopover>
    </div>
  );
};
