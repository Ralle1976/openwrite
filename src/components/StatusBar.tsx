import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { formatBuildTooltip, formatVersionLabel, getBuildInfo } from '../core/buildInfo';
import type { ProofIssue } from '../core/proofing/types';
import { readBuildEnv } from '../i18n/env';
import { useI18n } from '../i18n/context';
import type { DocumentMetrics, EditorMode } from '../types/document';
import { ProofQuickfix } from './statusbar/ProofQuickfix';
export interface StatusBarProps {
  metrics: DocumentMetrics;
  mode: EditorMode;
  onModeChange?: (mode: EditorMode) => void;
  totalPages?: number;
  currentPage?: number;
  selectedWords?: number;
  proofingIssuesCount?: number;
  proofingLanguage?: string | null;
  proofingIssues?: ProofIssue[];
  onApplyProofFix?: (issue: ProofIssue) => void;
  onIgnoreProofIssue?: (key: string) => void;
  onJumpToProofIssue?: (issue: ProofIssue) => void;
  onOpenProofing?: () => void;
  statsOpen?: boolean;
  onToggleStats?: () => void;
  zoom: number;
  fitScale?: number;
  onZoomChange: (zoom: number) => void;
  statusMessage: string;
}


const ZOOM_STEPS = [90, 100, 110, 125] as const;

export const StatusBar: React.FC<StatusBarProps> = ({
  metrics,
  mode,
  totalPages,
  currentPage,
  selectedWords = 0,
  proofingIssuesCount,
  proofingLanguage,
  proofingIssues = [],
  onApplyProofFix,
  onIgnoreProofIssue,
  onJumpToProofIssue,
  onOpenProofing,
  statsOpen,
  onToggleStats,
  zoom,
  fitScale = 1,
  onZoomChange,
  statusMessage,
}) => {
  const { t, tWith } = useI18n();
  const [showStatsPopover, setShowStatsPopover] = useState(false);
  const statsContainerRef = useRef<HTMLDivElement>(null);
  const buildEnv = useMemo(() => readBuildEnv(), []);
  const buildInfo = getBuildInfo();

  useEffect(() => {
    if (!showStatsPopover) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        statsContainerRef.current &&
        !statsContainerRef.current.contains(e.target as Node)
      ) {
        setShowStatsPopover(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowStatsPopover(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showStatsPopover]);

  // The bars that float above the status bar read its height: it wraps on a
  // narrow screen, and a fixed offset would lay them over the word count.
  const barRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = barRef.current;
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty('--ow-statusbar-h', `${bar.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--ow-statusbar-h');
    };
  }, []);

  const modeLabel = mode === 'write' ? t('statusBar.modeWrite') : t('statusBar.modePreview');
  const pageTotal = Math.max(1, totalPages ?? metrics.estimatedPages);
  const pageNow = Math.min(pageTotal, Math.max(1, currentPage ?? 1));
  const zoomIdx = ZOOM_STEPS.indexOf(zoom as (typeof ZOOM_STEPS)[number]);
  const isStatsActive = statsOpen ?? showStatsPopover;

  const handleStatsClick = () => {
    if (onToggleStats) {
      onToggleStats();
      return;
    }
    setShowStatsPopover((prev) => !prev);
  };

  return (
    <footer className="ow-statusbar" ref={barRef}>
      <div className="ow-stats-anchor" ref={statsContainerRef}>
        <button
          type="button"
          className={`ow-status-metrics ow-status-metrics-btn${isStatsActive ? ' is-active' : ''}`}
          onClick={handleStatsClick}
          aria-expanded={isStatsActive}
          aria-label={t('statusBar.statsToggleAriaLabel')}
          title={t('statusBar.statsTitle')}
        >
          <span>{tWith('statusBar.pageOfTotal', { page: pageNow, total: pageTotal })}</span>
          <span>
            {selectedWords > 0
              ? tWith('stats.selectedWordsInline', { selected: selectedWords, total: metrics.words })
              : metrics.words === 1
                ? tWith('statusBar.wordsOne', { count: metrics.words })
                : tWith('statusBar.wordsMany', { count: metrics.words })}
          </span>
          <span className="ow-status-verbose">{tWith('statusBar.characters', { count: metrics.characters })}</span>
          <span className="ow-status-verbose">
            {metrics.paragraphs === 1
              ? tWith('statusBar.paragraphsOne', { count: metrics.paragraphs })
              : tWith('statusBar.paragraphsMany', { count: metrics.paragraphs })}
          </span>
          <span className="ow-status-verbose">{tWith('statusBar.readingMinutes', { count: metrics.readingMinutes })}</span>
        </button>

        {!onToggleStats && showStatsPopover && (
          <div className="ow-stats-popover" role="dialog" aria-label={t('statusBar.popoverTitle')}>
            <div className="ow-stats-popover-title">{t('statusBar.popoverTitle')}</div>
            <dl className="ow-stats-grid">
              <dt>{t('statusBar.statWords')}</dt>
              <dd>{metrics.words}</dd>
              <dt>{t('statusBar.statCharactersWithSpaces')}</dt>
              <dd>{metrics.characters}</dd>
              <dt>{t('statusBar.statCharactersNoSpaces')}</dt>
              <dd>{metrics.charactersNoSpaces}</dd>
              <dt>{t('statusBar.statParagraphs')}</dt>
              <dd>{metrics.paragraphs}</dd>
              <dt>{t('statusBar.statReadingTime')}</dt>
              <dd>{metrics.readingMinutes} min</dd>
              <dt>{t('statusBar.statPages')}</dt>
              <dd>{pageTotal}</dd>
            </dl>
          </div>
        )}
      </div>

      <div className="ow-status-legal">
        {onOpenProofing && (
          <ProofQuickfix
            mode={mode}
            proofingIssues={proofingIssues}
            proofingIssuesCount={proofingIssuesCount}
            proofingLanguage={proofingLanguage}
            onApplyProofFix={onApplyProofFix}
            onIgnoreProofIssue={onIgnoreProofIssue}
            onJumpToProofIssue={onJumpToProofIssue}
            onOpenProofing={onOpenProofing}
          />
        )}
        <span className="ow-status-local">{t('statusBar.localOnly')}</span>
        {buildEnv.legalImprintUrl && (
          <a
            className="ow-status-link"
            href={buildEnv.legalImprintUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('statusBar.imprint')}
          </a>
        )}
        {buildEnv.legalPrivacyUrl && (
          <a
            className="ow-status-link"
            href={buildEnv.legalPrivacyUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('statusBar.privacy')}
          </a>
        )}
        {buildEnv.hubUrl && (
          <a
            className="ow-status-link"
            href={buildEnv.hubUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('statusBar.hub')}
          </a>
        )}
        <a
          className="ow-status-link"
          href="https://github.com/Ralle1976/openwrite"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('statusBar.githubRepo')}
        </a>
        <a
          className="ow-status-link"
          href="https://github.com/Ralle1976"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('statusBar.githubProfile')}
        </a>
        <a
          className="ow-status-link"
          href="https://showcase.ralle1976.cloud/"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('statusBar.suiteShowcase')}
        </a>
      </div>

      <div className="ow-status-right">
        <span className="ow-status-note" aria-live="polite">
          {statusMessage}
        </span>

        <span className="ow-status-mode">{tWith('statusBar.modeLabel', { mode: modeLabel })}</span>

        <div className="ow-status-zoom-group">
          <button
            type="button"
            className="ow-status-zoom-btn"
            disabled={zoomIdx <= 0}
            onClick={() => onZoomChange(ZOOM_STEPS[Math.max(0, zoomIdx - 1)])}
            title={t('ribbon.zoomOut')}
            aria-label={t('ribbon.zoomOut')}
          >
            <Minus size={11} />
          </button>
          <select
            className="ow-select"
            value={zoom}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            aria-label={t('statusBar.zoomAriaLabel')}
            title={
              fitScale < 0.995
                ? tWith('statusBar.zoomFitTooltip', {
                    effective: Math.round(zoom * fitScale),
                    zoom,
                  })
                : undefined
            }
          >
            {ZOOM_STEPS.map((step) => (
              <option key={step} value={step}>
                {fitScale < 0.995
                  ? `${Math.round(step * fitScale)}% (${t('statusBar.zoomFit')})`
                  : `${step}%`}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ow-status-zoom-btn"
            disabled={zoomIdx === -1 || zoomIdx >= ZOOM_STEPS.length - 1}
            onClick={() => onZoomChange(ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, zoomIdx + 1)])}
            title={t('ribbon.zoomIn')}
            aria-label={t('ribbon.zoomIn')}
          >
            <Plus size={11} />
          </button>
        </div>

        <span
          className="ow-version-badge"
          title={formatBuildTooltip(buildInfo)}
          aria-label={`Version ${buildInfo.version}, build ${buildInfo.sha}`}
        >
          {formatVersionLabel(buildInfo)}
        </span>
      </div>
    </footer>
  );
};
