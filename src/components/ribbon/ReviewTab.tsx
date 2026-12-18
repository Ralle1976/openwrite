import React from 'react';
import type { Editor } from '@tiptap/react';
import { CheckCheck, FileDiff, GitCompareArrows, MessageSquare, MessageSquarePlus, Navigation, XCircle } from 'lucide-react';
import type { BandChange } from '../../core/bandChangeReview';
import type { ProofingController } from '../../hooks/useProofing';
import { useI18n } from '../../i18n/context';
import type { TipTapNode } from '../../types/document';
import { ChangesPanel } from '../ChangesPanel';
import { ProofingPanel } from '../ProofingPanel';

export interface RibbonReviewTabProps {
  editor: Editor;
  disabled?: boolean;
  proofing: ProofingController;
  canAddComment: boolean;
  onAddComment: () => void;
  showComments: boolean;
  openCommentCount: number;
  onToggleComments: () => void;
  showChangesRail?: boolean;
  openChangeCount?: number;
  onToggleChangesRail?: () => void;
  onOpenCompare?: () => void;
  onOpenGoTo?: () => void;
  trackingChanges: boolean;
  onTrackingChangesChange: (tracking: boolean) => void;
  author: string;
  onAuthorChange: (author: string) => void;
  docSnapshot: TipTapNode;
  bandChanges: BandChange[];
  onResolveBandChange: (changeId: string, decision: 'accept' | 'reject') => void;
  onResolveAllBandChanges: (decision: 'accept' | 'reject') => void;
}

export const RibbonReviewTab: React.FC<RibbonReviewTabProps> = ({
  editor,
  disabled,
  proofing,
  canAddComment,
  onAddComment,
  showComments,
  openCommentCount,
  onToggleComments,
  showChangesRail = false,
  openChangeCount = 0,
  onToggleChangesRail,
  onOpenCompare,
  onOpenGoTo,
  trackingChanges,
  onTrackingChangesChange,
  author,
  onAuthorChange,
  docSnapshot,
  bandChanges,
  onResolveBandChange,
  onResolveAllBandChanges,
}) => {
  const { t } = useI18n();

  return (
    <>
      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <ProofingPanel editor={editor} proofing={proofing} disabled={disabled} />
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.proofing')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled || !canAddComment}
            onClick={onAddComment}
            title={canAddComment ? t('toolbar.addComment') : t('toolbar.addCommentDisabled')}
          >
            <MessageSquarePlus size={14} />
            <span>{t('comments.add')}</span>
          </button>

          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${showComments ? 'is-active' : ''}`}
            disabled={disabled}
            onClick={onToggleComments}
            title={t('topbar.toggleCommentsTitle')}
            aria-pressed={showComments}
          >
            <MessageSquare size={14} />
            <span>{t('ribbon.showComments')}</span>
            {openCommentCount > 0 && <span className="ow-badge">{openCommentCount}</span>}
          </button>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.comments')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <ChangesPanel
            editor={editor}
            disabled={disabled}
            tracking={trackingChanges}
            onTrackingChange={onTrackingChangesChange}
            author={author}
            onAuthorChange={onAuthorChange}
            docSnapshot={docSnapshot}
            bandChanges={bandChanges}
            onResolveBandChange={onResolveBandChange}
            onResolveAllBandChanges={onResolveAllBandChanges}
          />
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled}
            onClick={() => {
              editor.commands.acceptAllChanges();
              onResolveAllBandChanges('accept');
            }}
            title={t('changes.acceptAll')}
          >
            <CheckCheck size={14} />
            <span>{t('changes.acceptAll')}</span>
          </button>
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled}
            onClick={() => {
              editor.commands.rejectAllChanges();
              onResolveAllBandChanges('reject');
            }}
            title={t('changes.rejectAll')}
          >
            <XCircle size={14} />
            <span>{t('changes.rejectAll')}</span>
          </button>
          {onToggleChangesRail && (
            <button
              type="button"
              className={`ow-tool-btn ow-ribbon-text-btn ${showChangesRail ? 'is-active' : ''}`}
              disabled={disabled}
              onClick={onToggleChangesRail}
              title={t('changes.railToggleTitle')}
              aria-pressed={showChangesRail}
            >
              <FileDiff size={14} />
              <span>{t('changes.railToggleLabel')}</span>
              {openChangeCount > 0 && <span className="ow-badge">{openChangeCount}</span>}
            </button>
          )}
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.trackChanges')}</span>
      </div>

      {(onOpenCompare || onOpenGoTo) && (
        <div className="ow-ribbon-group">
          <div className="ow-ribbon-group-body">
            {onOpenCompare && (
              <button
                type="button"
                className="ow-tool-btn ow-ribbon-text-btn"
                disabled={disabled}
                onClick={onOpenCompare}
                title={t('ribbon.compareDocsTitle')}
              >
                <GitCompareArrows size={14} />
                <span>{t('ribbon.compareDocs')}</span>
              </button>
            )}
            {onOpenGoTo && (
              <button
                type="button"
                className="ow-tool-btn ow-ribbon-text-btn"
                disabled={disabled}
                onClick={onOpenGoTo}
                title={t('ribbon.goToTitle')}
              >
                <Navigation size={14} />
                <span>{t('ribbon.goTo')}</span>
              </button>
            )}
          </div>
          <span className="ow-ribbon-group-label">{t('ribbon.group.compareNav')}</span>
        </div>
      )}
    </>
  );
};
