import React from 'react';
import { useI18n } from '../i18n/context';
import { normalizePageBorder } from '../core/pageLayout';
import type { PageSetup } from '../types/document';

interface PageSetupPageBorderProps {
  pageSetup: PageSetup;
  onChange: (next: PageSetup) => void;
}

export const PageSetupPageBorder: React.FC<PageSetupPageBorderProps> = ({
  pageSetup,
  onChange,
}) => {
  const { t } = useI18n();

  return (
    <div className="ow-setup-group">
      <div className="ow-setup-label-row">
        <span className="ow-setup-label">{t('pageSetup.pageBorder')}</span>
      </div>
      <label className="ow-checkbox-row">
        <input
          type="checkbox"
          checked={Boolean(pageSetup.pageBorder)}
          onChange={(e) =>
            onChange(
              e.target.checked
                ? {
                    ...pageSetup,
                    pageBorder: normalizePageBorder({
                      style: 'solid',
                      widthPt: 0.75,
                      color: '#000000',
                    })!,
                  }
                : { ...pageSetup, pageBorder: undefined }
            )
          }
        />
        <span>{t('pageSetup.showPageBorder')}</span>
      </label>
      {pageSetup.pageBorder && (
        <div className="ow-border-grid">
          <label className="ow-border-field">
            <span>{t('pageSetup.borderStyle')}</span>
            <select
              value={pageSetup.pageBorder.style}
              onChange={(e) =>
                onChange({
                  ...pageSetup,
                  pageBorder: normalizePageBorder({
                    ...pageSetup.pageBorder,
                    style: e.target.value as 'solid' | 'dashed' | 'dotted',
                  })!,
                })
              }
              aria-label={t('pageSetup.borderStyleAria')}
            >
              <option value="solid">{t('pageSetup.borderSolid')}</option>
              <option value="dashed">{t('pageSetup.borderDashed')}</option>
              <option value="dotted">{t('pageSetup.borderDotted')}</option>
            </select>
          </label>
          <label className="ow-border-field">
            <span>{t('pageSetup.borderWidth')}</span>
            <input
              type="number"
              min={0.25}
              max={12}
              step={0.25}
              value={pageSetup.pageBorder.widthPt}
              onChange={(e) =>
                onChange({
                  ...pageSetup,
                  pageBorder: normalizePageBorder({
                    ...pageSetup.pageBorder,
                    widthPt: Number(e.target.value),
                  })!,
                })
              }
              aria-label={t('pageSetup.borderWidthAria')}
            />
            <span className="ow-unit">pt</span>
          </label>
          <label className="ow-border-field">
            <span>{t('pageSetup.borderColor')}</span>
            <input
              type="color"
              value={pageSetup.pageBorder.color}
              onChange={(e) =>
                onChange({
                  ...pageSetup,
                  pageBorder: normalizePageBorder({
                    ...pageSetup.pageBorder,
                    color: e.target.value,
                  })!,
                })
              }
              aria-label={t('pageSetup.borderColorAria')}
            />
          </label>
          <label className="ow-border-field">
            <span>{t('pageSetup.borderTint')}</span>
            <input
              type="color"
              value={pageSetup.pageBorder.tint ?? '#ffffff'}
              onChange={(e) =>
                onChange({
                  ...pageSetup,
                  pageBorder: normalizePageBorder({
                    ...pageSetup.pageBorder,
                    tint: e.target.value === '#ffffff' ? undefined : e.target.value,
                  })!,
                })
              }
              aria-label={t('pageSetup.borderTintAria')}
            />
          </label>
        </div>
      )}
    </div>
  );
};