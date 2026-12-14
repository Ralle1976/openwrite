import React from 'react';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  MessageSquare,
  PanelLeft,
  PenLine,
  RotateCcw,
  Ruler,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { EditorMode } from '../../types/document';

export interface RibbonViewTabProps {
  disabled?: boolean;
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  showOutline: boolean;
  onToggleOutline: () => void;
  showComments: boolean;
  onToggleComments: () => void;
  showReferencesRail?: boolean;
  onToggleReferencesRail?: () => void;
  showStatsDrawer?: boolean;
  onToggleStatsDrawer?: () => void;
  showRuler: boolean;
  onToggleRuler: () => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
}

const ZOOM_STEPS = [90, 100, 110, 125] as const;

export const RibbonViewTab: React.FC<RibbonViewTabProps> = ({
  disabled,
  mode,
  onModeChange,
  showOutline,
  onToggleOutline,
  showComments,
  onToggleComments,
  showReferencesRail = false,
  onToggleReferencesRail,
  showStatsDrawer = false,
  onToggleStatsDrawer,
  showRuler,
  onToggleRuler,
  zoom,
  onZoomChange,
}) => {
  const { t } = useI18n();
  const zoomIdx = ZOOM_STEPS.indexOf(zoom as (typeof ZOOM_STEPS)[number]);

  return (
    <>
      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${mode === 'write' ? 'is-active' : ''}`}
            disabled={disabled}
            aria-pressed={mode === 'write'}
            onClick={() => onModeChange('write')}
            title={t('topbar.modeWrite')}
          >
            <PenLine size={14} />
            <span>{t('topbar.modeWrite')}</span>
          </button>
          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${mode === 'preview' ? 'is-active' : ''}`}
            disabled={disabled}
            aria-pressed={mode === 'preview'}
            onClick={() => onModeChange('preview')}
            title={t('topbar.modePreview')}
          >
            <BookOpen size={14} />
            <span>{t('topbar.modePreview')}</span>
          </button>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.views')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${showOutline ? 'is-active' : ''}`}
            disabled={disabled}
            aria-pressed={showOutline}
            onClick={onToggleOutline}
            title={t('topbar.toggleOutline')}
          >
            <PanelLeft size={14} />
            <span>{t('ribbon.showOutline')}</span>
          </button>
          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${showComments ? 'is-active' : ''}`}
            disabled={disabled}
            aria-pressed={showComments}
            onClick={onToggleComments}
            title={t('topbar.toggleCommentsTitle')}
          >
            <MessageSquare size={14} />
            <span>{t('ribbon.showComments')}</span>
          </button>
          {onToggleReferencesRail && (
            <button
              type="button"
              className={`ow-tool-btn ow-ribbon-text-btn ${showReferencesRail ? 'is-active' : ''}`}
              disabled={disabled}
              aria-pressed={showReferencesRail}
              onClick={onToggleReferencesRail}
              title={t('ribbon.referencesTitle')}
            >
              <BookMarked size={14} />
              <span>{t('ribbon.references')}</span>
            </button>
          )}
          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${showRuler ? 'is-active' : ''}`}
            disabled={disabled}
            aria-pressed={showRuler}
            onClick={onToggleRuler}
            title={t('ribbon.showRulerTitle')}
          >
            <Ruler size={14} />
            <span>{t('ribbon.showRuler')}</span>
          </button>
          {onToggleStatsDrawer && (
            <button
              type="button"
              className={`ow-tool-btn ow-ribbon-text-btn ${showStatsDrawer ? 'is-active' : ''}`}
              disabled={disabled}
              aria-pressed={showStatsDrawer}
              onClick={onToggleStatsDrawer}
              title={t('stats.toggleTitle')}
            >
              <BarChart3 size={14} />
              <span>{t('stats.toggleLabel')}</span>
            </button>
          )}
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.panels')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className="ow-tool-btn"
            disabled={disabled || zoomIdx <= 0}
            onClick={() => onZoomChange(ZOOM_STEPS[Math.max(0, zoomIdx - 1)])}
            title={t('ribbon.zoomOut')}
          >
            <ZoomOut size={14} />
          </button>
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled || zoom === 100}
            onClick={() => onZoomChange(100)}
            title={t('ribbon.zoomReset')}
          >
            <RotateCcw size={13} />
            <span>100%</span>
          </button>
          <button
            type="button"
            className="ow-tool-btn"
            disabled={disabled || zoomIdx === -1 || zoomIdx >= ZOOM_STEPS.length - 1}
            onClick={() => onZoomChange(ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, zoomIdx + 1)])}
            title={t('ribbon.zoomIn')}
          >
            <ZoomIn size={14} />
          </button>
          <span className="ow-ribbon-metric-pill" aria-hidden="true">
            {zoom}%
          </span>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.zoom')}</span>
      </div>
    </>
  );
};
