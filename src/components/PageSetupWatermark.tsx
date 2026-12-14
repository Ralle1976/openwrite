import React from 'react';
import { useI18n } from '../i18n/context';
import { normalizePageWatermark } from '../core/pageLayout';
import type { PageSetup } from '../types/document';

interface PageSetupWatermarkProps {
  pageSetup: PageSetup;
  onChange: (next: PageSetup) => void;
}

export const PageSetupWatermark: React.FC<PageSetupWatermarkProps> = ({
  pageSetup,
  onChange,
}) => {
  const { t } = useI18n();

  return (
    <div className="ow-setup-group">
      <div className="ow-setup-label-row">
        <span className="ow-setup-label">{t('pageSetup.watermark')}</span>
      </div>
      <label className="ow-checkbox-row">
        <input
          type="checkbox"
          checked={Boolean(pageSetup.watermark)}
          onChange={(e) =>
            onChange(
              e.target.checked
                ? {
                    ...pageSetup,
                    watermark: normalizePageWatermark({
                      text: '',
                      angle: 45,
                      opacity: 0.15,
                      color: '#999999',
                    })!,
                  }
                : { ...pageSetup, watermark: undefined }
            )
          }
        />
        <span>{t('pageSetup.showWatermark')}</span>
      </label>
      {pageSetup.watermark && (
        <div className="ow-watermark-grid">
          <label className="ow-watermark-field">
            <span>{t('pageSetup.watermarkText')}</span>
            <input
              type="text"
              maxLength={200}
              value={pageSetup.watermark.text}
              onChange={(e) =>
                onChange({
                  ...pageSetup,
                  watermark: normalizePageWatermark({
                    ...pageSetup.watermark,
                    text: e.target.value,
                  })!,
                })
              }
              aria-label={t('pageSetup.watermarkTextAria')}
            />
          </label>
          <label className="ow-watermark-field">
            <span>{t('pageSetup.watermarkAngle')}</span>
            <input
              type="number"
              min={-180}
              max={180}
              value={pageSetup.watermark.angle}
              onChange={(e) =>
                onChange({
                  ...pageSetup,
                  watermark: normalizePageWatermark({
                    ...pageSetup.watermark,
                    angle: Number(e.target.value),
                  })!,
                })
              }
              aria-label={t('pageSetup.watermarkAngleAria')}
            />
            <span className="ow-unit">°</span>
          </label>
          <label className="ow-watermark-field">
            <span>{t('pageSetup.watermarkOpacity')}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((pageSetup.watermark.opacity ?? 0.15) * 100)}
              onChange={(e) =>
                onChange({
                  ...pageSetup,
                  watermark: normalizePageWatermark({
                    ...pageSetup.watermark,
                    opacity: Number(e.target.value) / 100,
                  })!,
                })
              }
              aria-label={t('pageSetup.watermarkOpacityAria')}
            />
            <span className="ow-unit">{Math.round((pageSetup.watermark.opacity ?? 0.15) * 100)}%</span>
          </label>
          <label className="ow-watermark-field">
            <span>{t('pageSetup.watermarkColor')}</span>
            <input
              type="color"
              value={pageSetup.watermark.color}
              onChange={(e) =>
                onChange({
                  ...pageSetup,
                  watermark: normalizePageWatermark({
                    ...pageSetup.watermark,
                    color: e.target.value,
                  })!,
                })
              }
              aria-label={t('pageSetup.watermarkColorAria')}
            />
          </label>
        </div>
      )}
    </div>
  );
};