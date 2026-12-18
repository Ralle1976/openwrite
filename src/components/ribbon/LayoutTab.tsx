import React from 'react';
import { Columns2, PanelBottom, PanelTop, SlidersHorizontal } from 'lucide-react';
import { normalizePageColumns } from '../../core/pageLayout';
import { MARGIN_PRESETS } from '../../core/pageSetup';
import { useI18n } from '../../i18n/context';
import type { PageSetup, PageSize } from '../../types/document';

export interface RibbonLayoutTabProps {
  disabled?: boolean;
  pageSetup: PageSetup;
  onPageSetupChange: React.Dispatch<React.SetStateAction<PageSetup>>;
  onOpenPageSetup: () => void;
}

export const RibbonLayoutTab: React.FC<RibbonLayoutTabProps> = ({
  disabled,
  pageSetup,
  onPageSetupChange,
  onOpenPageSetup,
}) => {
  const { t } = useI18n();

  const matchesPreset = (preset: keyof typeof MARGIN_PRESETS) => {
    const p = MARGIN_PRESETS[preset];
    return (
      pageSetup.marginsMm.top === p.top &&
      pageSetup.marginsMm.right === p.right &&
      pageSetup.marginsMm.bottom === p.bottom &&
      pageSetup.marginsMm.left === p.left
    );
  };

  return (
    <>
      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled}
            onClick={onOpenPageSetup}
            title={t('topbar.pageSetupTitle')}
          >
            <SlidersHorizontal size={14} />
            <span>{t('topbar.pageSetup')}</span>
          </button>

          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${pageSetup.orientation === 'portrait' ? 'is-active' : ''}`}
            disabled={disabled}
            aria-pressed={pageSetup.orientation === 'portrait'}
            onClick={() => onPageSetupChange((prev) => ({ ...prev, orientation: 'portrait' }))}
            title={t('ribbon.orientationPortrait')}
          >
            <span>{t('ribbon.orientationPortrait')}</span>
          </button>

          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${pageSetup.orientation === 'landscape' ? 'is-active' : ''}`}
            disabled={disabled}
            aria-pressed={pageSetup.orientation === 'landscape'}
            onClick={() => onPageSetupChange((prev) => ({ ...prev, orientation: 'landscape' }))}
            title={t('ribbon.orientationLandscape')}
          >
            <span>{t('ribbon.orientationLandscape')}</span>
          </button>

          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${pageSetup.header.enabled ? 'is-active' : ''}`}
            disabled={disabled}
            aria-pressed={pageSetup.header.enabled}
            onClick={() =>
              onPageSetupChange((prev) => ({
                ...prev,
                header: { ...prev.header, enabled: !prev.header.enabled },
              }))
            }
            title={t('pageSetup.showHeader')}
          >
            <PanelTop size={14} />
            <span>{t('ribbon.toggleHeaderBand')}</span>
          </button>

          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${pageSetup.footer.enabled ? 'is-active' : ''}`}
            disabled={disabled}
            aria-pressed={pageSetup.footer.enabled}
            onClick={() =>
              onPageSetupChange((prev) => ({
                ...prev,
                footer: { ...prev.footer, enabled: !prev.footer.enabled },
              }))
            }
            title={t('pageSetup.showFooter')}
          >
            <PanelBottom size={14} />
            <span>{t('ribbon.toggleFooterBand')}</span>
          </button>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.pageSetup')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <select
            className="ow-select ow-ribbon-select"
            value={pageSetup.pageSize}
            disabled={disabled}
            onChange={(e) =>
              onPageSetupChange((prev) => ({ ...prev, pageSize: e.target.value as PageSize }))
            }
            aria-label={t('topbar.pageSizeAriaLabel')}
          >
            <option value="A4">A4</option>
            <option value="A5">A5</option>
            <option value="Letter">Letter</option>
          </select>

          {(['normal', 'narrow', 'wide'] as const).map((preset) => {
            const labelKey =
              preset === 'normal'
                ? 'pageSetup.presetNormal'
                : preset === 'narrow'
                  ? 'pageSetup.presetNarrow'
                  : 'pageSetup.presetWide';
            const active = matchesPreset(preset);
            return (
              <button
                key={preset}
                type="button"
                className={`ow-tool-btn ow-ribbon-text-btn ${active ? 'is-active' : ''}`}
                disabled={disabled}
                aria-pressed={active}
                onClick={() =>
                  onPageSetupChange((prev) => ({
                    ...prev,
                    marginsMm: { ...MARGIN_PRESETS[preset] },
                  }))
                }
                title={t(labelKey)}
              >
                <span>{t(labelKey)}</span>
              </button>
            );
          })}

          <span className="ow-ribbon-metric-pill" aria-hidden="true">
            {pageSetup.marginsMm.left}/{pageSetup.marginsMm.top} mm
          </span>

          <label className="ow-ribbon-inline-select" title={t('pageSetup.columns')}>
            <Columns2 size={13} aria-hidden="true" />
            <select
              className="ow-select ow-ribbon-select"
              value={pageSetup.columns?.count ?? 1}
              disabled={disabled}
              onChange={(e) => {
                const nextCount = Number(e.target.value) as 1 | 2 | 3;
                onPageSetupChange((prev) => ({
                  ...prev,
                  columns: normalizePageColumns({ ...prev.columns, count: nextCount }),
                }));
              }}
              aria-label={t('ribbon.columnsAria')}
            >
              <option value={1}>{t('pageSetup.columns1')}</option>
              <option value={2}>{t('pageSetup.columns2')}</option>
              <option value={3}>{t('pageSetup.columns3')}</option>
            </select>
          </label>

          {pageSetup.watermark?.text && (
            <button
              type="button"
              className="ow-tool-btn ow-ribbon-text-btn is-active"
              disabled={disabled}
              onClick={onOpenPageSetup}
              title={t('pageSetup.watermark')}
            >
              <span>{t('ribbon.watermarkActive')}</span>
            </button>
          )}
          {pageSetup.pageBorder && (
            <button
              type="button"
              className="ow-tool-btn ow-ribbon-text-btn is-active"
              disabled={disabled}
              onClick={onOpenPageSetup}
              title={t('pageSetup.pageBorder')}
            >
              <span>{t('ribbon.pageBorderActive')}</span>
            </button>
          )}
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.marginsSize')}</span>
      </div>
    </>
  );
};
