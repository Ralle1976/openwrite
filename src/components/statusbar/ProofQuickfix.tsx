import React, { useEffect, useRef, useState } from 'react';
import { SpellCheck, Sparkles } from 'lucide-react';
import type { ProofIssue } from '../../core/proofing/types';
import type { EditorMode } from '../../types/document';
import { useI18n } from '../../i18n/context';

interface ProofQuickfixProps {
  mode: EditorMode;
  proofingIssues: ProofIssue[];
  proofingIssuesCount?: number;
  proofingLanguage?: string | null;
  onApplyProofFix?: (issue: ProofIssue) => void;
  onIgnoreProofIssue?: (key: string) => void;
  onJumpToProofIssue?: (issue: ProofIssue) => void;
  onOpenProofing: () => void;
}

/** The proofing status button and quickfix popover of the status bar. */
export const ProofQuickfix: React.FC<ProofQuickfixProps> = ({
  mode,
  proofingIssues,
  proofingIssuesCount,
  proofingLanguage,
  onApplyProofFix,
  onIgnoreProofIssue,
  onJumpToProofIssue,
  onOpenProofing,
}) => {
  const { t, tWith } = useI18n();
  const [showQuickfixPopover, setShowQuickfixPopover] = useState(false);
  const quickfixContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showQuickfixPopover) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        quickfixContainerRef.current &&
        !quickfixContainerRef.current.contains(e.target as Node)
      ) {
        setShowQuickfixPopover(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowQuickfixPopover(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showQuickfixPopover]);

  useEffect(() => {
    if (proofingIssues.length === 0 && showQuickfixPopover) {
      setShowQuickfixPopover(false);
    }
  }, [proofingIssues.length, showQuickfixPopover]);

  return (
    <div className="ow-status-quickfix-anchor" ref={quickfixContainerRef}>
            <button
              type="button"
              className={`ow-status-proofing-btn${(proofingIssuesCount ?? 0) > 0 ? ' has-issues' : ''}`}
              onClick={() => {
                if ((proofingIssuesCount ?? 0) > 0 && onApplyProofFix) {
                  setShowQuickfixPopover((prev) => !prev);
                } else {
                  onOpenProofing();
                }
              }}
              aria-expanded={showQuickfixPopover}
              title={t('toolbar.proofing')}
            >
              <SpellCheck size={12} />
              <span>
                {(proofingIssuesCount ?? 0) > 0
                  ? tWith('statusBar.proofingIssues', { count: proofingIssuesCount ?? 0 })
                  : t('statusBar.proofingOk')}
                {proofingLanguage ? ` (${proofingLanguage.toUpperCase()})` : ''}
              </span>
            </button>

            {mode === 'write' && proofingIssues.length > 0 && onApplyProofFix && (
              <button
                type="button"
                className="ow-status-quickfix-pill"
                onClick={() => onApplyProofFix(proofingIssues[0])}
                title={tWith('statusBar.quickfixTitle', {
                  from: proofingIssues[0].text,
                  to: proofingIssues[0].replacement,
                })}
              >
                <Sparkles size={11} />
                <span>
                  {tWith('statusBar.quickfixApply', { to: proofingIssues[0].replacement })}
                </span>
              </button>
            )}

            {showQuickfixPopover && proofingIssues.length > 0 && onApplyProofFix && (
              <div
                className="ow-status-quickfix-popover"
                role="dialog"
                aria-label={t('statusBar.quickfixPopoverTitle')}
              >
                <div className="ow-stats-popover-title">{t('statusBar.quickfixPopoverTitle')}</div>
                <ul className="ow-status-quickfix-list">
                  {proofingIssues.slice(0, 6).map((issue) => (
                    <li
                      key={`${issue.kind}-${issue.from}-${issue.to}`}
                      className="ow-status-quickfix-row"
                    >
                      <button
                        type="button"
                        className="ow-status-quickfix-jump"
                        onClick={() => onJumpToProofIssue?.(issue)}
                        title={t('proofing.jumpToIssue')}
                      >
                        <span className="ow-status-quickfix-from">{issue.text}</span>
                        <span aria-hidden="true"> → </span>
                        <span className="ow-status-quickfix-to">{issue.replacement}</span>
                      </button>
                      <div className="ow-status-quickfix-actions">
                        <button
                          type="button"
                          className="ow-btn ow-btn-primary ow-btn-compact"
                          onClick={() => onApplyProofFix(issue)}
                        >
                          {tWith('statusBar.quickfixApply', { to: issue.replacement })}
                        </button>
                        {onIgnoreProofIssue && (
                          <button
                            type="button"
                            className="ow-btn ow-btn-compact"
                            onClick={() => onIgnoreProofIssue(issue.key)}
                          >
                            {t('proofing.ignore')}
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="ow-btn ow-btn-compact ow-status-quickfix-full"
                  onClick={() => {
                    setShowQuickfixPopover(false);
                    onOpenProofing();
                  }}
                >
                  {t('statusBar.quickfixOpenFull')}
                </button>
              </div>
            )}
          </div>
  );
};
