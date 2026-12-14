import React from 'react';
import { useI18n } from '../i18n/context';
import type { TranslationKey } from '../i18n/types';
import type { BandVariant, HeaderFooterConfig, PageSetup } from '../types/document';
import { withBandValue, type HeaderFooterBand } from '../core/headerFooterEditing';

/** A kind of page that may carry bands of its own: the first page or the even pages. */
export type OwnBandsVariant = Exclude<BandVariant, 'running'>;

interface PageSetupOwnBandsProps {
  variant: OwnBandsVariant;
  pageSetup: PageSetup;
  onChange: (next: PageSetup) => void;
}

/** Where the bands of a kind of page live in the page setup. */
const KEY: Record<OwnBandsVariant, 'firstPage' | 'evenPage'> = {
  first: 'firstPage',
  even: 'evenPage',
};

/** The texts that differ between the title page and the backs of the sheets. */
const LABELS = {
  first: {
    toggle: 'pageSetup.firstPage',
    hint: 'pageSetup.firstPageHint',
    header: 'pageSetup.firstPageHeader',
    footer: 'pageSetup.firstPageFooter',
    showHeader: 'pageSetup.showFirstPageHeader',
    showFooter: 'pageSetup.showFirstPageFooter',
  },
  even: {
    toggle: 'pageSetup.evenPage',
    hint: 'pageSetup.evenPageHint',
    header: 'pageSetup.evenPageHeader',
    footer: 'pageSetup.evenPageFooter',
    showHeader: 'pageSetup.showEvenPageHeader',
    showFooter: 'pageSetup.showEvenPageFooter',
  },
} satisfies Record<OwnBandsVariant, Record<string, TranslationKey>>;

/** The name of a half's field follows the band it belongs to. */
const FIELD_LABEL: Record<HeaderFooterBand, { left: TranslationKey; right: TranslationKey }> = {
  header: { left: 'pageSetup.headerLeft', right: 'pageSetup.headerRight' },
  footer: { left: 'pageSetup.footerLeft', right: 'pageSetup.footerRight' },
};

/**
 * The bands of one kind of page while every other page shows the running
 * bands: those of the title page — "different first page" in Word — or those
 * of the backs of the sheets — "odd and even headers".
 */
export const PageSetupOwnBands: React.FC<PageSetupOwnBandsProps> = ({
  variant,
  pageSetup,
  onChange,
}) => {
  const { t } = useI18n();
  const labels = LABELS[variant];
  const own = pageSetup[KEY[variant]];

  const setBand = (band: HeaderFooterBand, patch: Partial<HeaderFooterConfig>) => {
    const current = own?.[band] ?? { enabled: false, left: '', right: '' };
    onChange({ ...pageSetup, [KEY[variant]]: { ...own, [band]: { ...current, ...patch } } });
  };

  const bandFields = (band: HeaderFooterBand) => {
    const config = own?.[band];
    if (!config?.enabled) return null;
    return (
      <div className="ow-hf-grid">
        {(['left', 'right'] as const).map((side: 'left' | 'right') => (
          <label key={side} className="ow-hf-field">
            <span>{t(side === 'left' ? FIELD_LABEL[band].left : FIELD_LABEL[band].right)}</span>
            <input
              type="text"
              value={config[side]}
              onChange={(e) => onChange(withBandValue(pageSetup, band, side, e.target.value, variant))}
            />
          </label>
        ))}
      </div>
    );
  };

  return (
    <div className="ow-setup-group">
      <label className="ow-checkbox-row">
        <input
          type="checkbox"
          checked={Boolean(own)}
          onChange={(e) =>
            // The page starts with the bands of the document, so nothing
            // vanishes from it; the two may then be changed one by one.
            onChange(
              e.target.checked
                ? {
                    ...pageSetup,
                    [KEY[variant]]: {
                      header: { ...pageSetup.header },
                      footer: { ...pageSetup.footer },
                    },
                  }
                : { ...pageSetup, [KEY[variant]]: undefined },
            )
          }
        />
        <span>{t(labels.toggle)}</span>
      </label>
      <p className="ow-setup-hint">{t(labels.hint)}</p>
      {own && (
        <>
          {(['header', 'footer'] as const).map((band) => (
            <React.Fragment key={band}>
              <div className="ow-setup-label-row">
                <span className="ow-setup-label">
                  {t(band === 'header' ? labels.header : labels.footer)}
                </span>
              </div>
              <label className="ow-checkbox-row">
                <input
                  type="checkbox"
                  checked={own[band]?.enabled ?? false}
                  onChange={(e) => setBand(band, { enabled: e.target.checked })}
                />
                <span>{t(band === 'header' ? labels.showHeader : labels.showFooter)}</span>
              </label>
              {bandFields(band)}
            </React.Fragment>
          ))}
        </>
      )}
    </div>
  );
};
