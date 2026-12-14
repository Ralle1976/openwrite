import React from 'react';
import { HEADER_FOOTER_TOKENS } from '../core/headerFooterEditing';
import {
  clampMarginMm,
  DEFAULT_PAGE_SETUP,
  MARGIN_PRESETS,
  MAX_MARGIN_MM,
  MIN_MARGIN_MM,
} from '../core/pageSetup';
import { BAND_PLACEHOLDER_LABEL_KEYS } from '../i18n/bandPlaceholderLabels';
import { useI18n } from '../i18n/context';
import type { TranslationKey } from '../i18n/types';
import type { PageMargins, PageSetup } from '../types/document';
import { PageSetupOwnBands } from './PageSetupOwnBands';
import { PageSetupPaperRow } from './PageSetupPaperRow';
import { PageSetupColumns } from './PageSetupColumns';
import { PageSetupWatermark } from './PageSetupWatermark';
import { PageSetupPageBorder } from './PageSetupPageBorder';
import { SuiteModal } from './SuiteModal';

interface PageSetupModalProps {
  pageSetup: PageSetup;
  onChange: (next: PageSetup) => void;
  onClose: () => void;
}

const MARGIN_LABEL_KEYS: Record<keyof PageMargins, TranslationKey> = {
  top: 'pageSetup.marginTop',
  right: 'pageSetup.marginRight',
  bottom: 'pageSetup.marginBottom',
  left: 'pageSetup.marginLeft',
};

const MARGIN_ARIA_KEYS: Record<keyof PageMargins, TranslationKey> = {
  top: 'pageSetup.marginTopAriaLabel',
  right: 'pageSetup.marginRightAriaLabel',
  bottom: 'pageSetup.marginBottomAriaLabel',
  left: 'pageSetup.marginLeftAriaLabel',
};

export const PageSetupModal: React.FC<PageSetupModalProps> = ({
  pageSetup,
  onChange,
  onClose,
}) => {
  const { t } = useI18n();

  const setMarginField = (field: keyof PageMargins, rawValue: string) => {
    const parsed = Number(rawValue);
    onChange({
      ...pageSetup,
      marginsMm: {
        ...pageSetup.marginsMm,
        [field]: clampMarginMm(parsed, pageSetup.marginsMm[field]),
      },
    });
  };

  const applyPreset = (preset: keyof typeof MARGIN_PRESETS) => {
    onChange({
      ...pageSetup,
      marginsMm: { ...MARGIN_PRESETS[preset] },
    });
  };

  return (
    <SuiteModal
      title={t('pageSetup.title')}
      titleId="ow-page-setup-title"
      closeLabel={t('pageSetup.closeLabel')}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="ow-btn"
            onClick={() =>
              onChange({
                ...DEFAULT_PAGE_SETUP,
                marginsMm: { ...DEFAULT_PAGE_SETUP.marginsMm },
                header: { ...DEFAULT_PAGE_SETUP.header },
                footer: { ...DEFAULT_PAGE_SETUP.footer },
              })
            }
          >
            {t('pageSetup.reset')}
          </button>
          <button type="button" className="ow-btn ow-btn-primary" onClick={onClose}>
            {t('pageSetup.done')}
          </button>
        </>
      }
    >
      <PageSetupPaperRow pageSetup={pageSetup} onChange={onChange} />

      <div className="ow-setup-group">
        <div className="ow-setup-label-row">
          <span className="ow-setup-label">{t('pageSetup.margins')}</span>
          <div className="ow-setup-presets">
            <button type="button" className="ow-btn" onClick={() => applyPreset('normal')}>
              {t('pageSetup.presetNormal')}
            </button>
            <button type="button" className="ow-btn" onClick={() => applyPreset('narrow')}>
              {t('pageSetup.presetNarrow')}
            </button>
            <button type="button" className="ow-btn" onClick={() => applyPreset('wide')}>
              {t('pageSetup.presetWide')}
            </button>
          </div>
        </div>
        <div className="ow-margin-grid">
          {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
            <label key={side} className="ow-margin-field">
              <span>{t(MARGIN_LABEL_KEYS[side])}</span>
              <input
                type="number"
                min={MIN_MARGIN_MM}
                max={MAX_MARGIN_MM}
                value={pageSetup.marginsMm[side]}
                onChange={(e) => setMarginField(side, e.target.value)}
                aria-label={t(MARGIN_ARIA_KEYS[side])}
              />
            </label>
          ))}
        </div>
      </div>

      <PageSetupColumns pageSetup={pageSetup} onChange={onChange} />
      <PageSetupWatermark pageSetup={pageSetup} onChange={onChange} />
      <PageSetupPageBorder pageSetup={pageSetup} onChange={onChange} />

      <div className="ow-setup-group">
        <label className="ow-checkbox-row">
          <input
            type="checkbox"
            checked={pageSetup.header.enabled}
            onChange={(e) =>
              onChange({
                ...pageSetup,
                header: { ...pageSetup.header, enabled: e.target.checked },
              })
            }
          />
          <span>{t('pageSetup.showHeader')}</span>
        </label>
        {pageSetup.header.enabled && (
          <div className="ow-hf-grid">
            <label className="ow-hf-field">
              <span>{t('pageSetup.headerLeft')}</span>
              <input
                type="text"
                value={pageSetup.header.left}
                onChange={(e) =>
                  onChange({
                    ...pageSetup,
                    header: { ...pageSetup.header, left: e.target.value },
                  })
                }
              />
            </label>
            <label className="ow-hf-field">
              <span>{t('pageSetup.headerRight')}</span>
              <input
                type="text"
                value={pageSetup.header.right}
                onChange={(e) =>
                  onChange({
                    ...pageSetup,
                    header: { ...pageSetup.header, right: e.target.value },
                  })
                }
              />
            </label>
          </div>
        )}
      </div>

      <div className="ow-setup-group">
        <label className="ow-checkbox-row">
          <input
            type="checkbox"
            checked={pageSetup.footer.enabled}
            onChange={(e) =>
              onChange({
                ...pageSetup,
                footer: { ...pageSetup.footer, enabled: e.target.checked },
              })
            }
          />
          <span>{t('pageSetup.showFooter')}</span>
        </label>
        {pageSetup.footer.enabled && (
          <div className="ow-hf-grid">
            <label className="ow-hf-field">
              <span>{t('pageSetup.footerLeft')}</span>
              <input
                type="text"
                value={pageSetup.footer.left}
                onChange={(e) =>
                  onChange({
                    ...pageSetup,
                    footer: { ...pageSetup.footer, left: e.target.value },
                  })
                }
              />
            </label>
            <label className="ow-hf-field">
              <span>{t('pageSetup.footerRight')}</span>
              <input
                type="text"
                value={pageSetup.footer.right}
                onChange={(e) =>
                  onChange({
                    ...pageSetup,
                    footer: { ...pageSetup.footer, right: e.target.value },
                  })
                }
              />
            </label>
          </div>
        )}
        <p className="ow-setup-hint">
          <strong>{t('pageSetup.tokensLabel')}</strong>:{' '}
          {HEADER_FOOTER_TOKENS.map((token, index) => (
            <React.Fragment key={token}>
              {index > 0 && ', '}
              <code>{`{${token}}`}</code> — {t(BAND_PLACEHOLDER_LABEL_KEYS[token])}
            </React.Fragment>
          ))}
        </p>
        <p className="ow-setup-hint">{t('pageSetup.tokensHint')}</p>
      </div>

      <PageSetupOwnBands variant="first" pageSetup={pageSetup} onChange={onChange} />
      <PageSetupOwnBands variant="even" pageSetup={pageSetup} onChange={onChange} />

    </SuiteModal>
  );
};