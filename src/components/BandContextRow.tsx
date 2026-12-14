import React from 'react';
import { HEADER_FOOTER_TOKENS, type BandTarget } from '../core/headerFooterEditing';
import { formatHeaderFooterText, type HeaderFooterContext, type HeaderFooterToken } from '../core/headerFooterTemplate';
import { bandsOfVariant } from '../core/pageSetup';
import { useBandName } from '../hooks/useBandName';
import { BAND_PLACEHOLDER_LABEL_KEYS } from '../i18n/bandPlaceholderLabels';
import { useI18n } from '../i18n/context';
import type { BandVariant, PageSetup } from '../types/document';

interface BandContextRowProps {
  band: BandTarget['band'];
  /** The variant of the band this row previews; the label names it. */
  variant?: BandVariant;
  /** The page the band is edited on; its numbers go into the live preview. */
  page: number;
  totalPages: number;
  title: string;
  pageSetup: PageSetup;
  /** The author of the change-tracking session, which the `{author}` token shows. */
  author: string;
  onInsertToken: (token: HeaderFooterToken) => void;
  onDone: () => void;
}

/**
 * The row above the sheet while a band is open: the band's name, the six
 * placeholder buttons, the band as the edited page will show it, and the
 * return button. It stays at the top of the work area while the pages pass
 * under it, and wraps onto another row instead of scrolling.
 */
export const BandContextRow: React.FC<BandContextRowProps> = ({
  band,
  variant = 'running',
  page,
  totalPages,
  title,
  pageSetup,
  author,
  onInsertToken,
  onDone,
}) => {
  const { t, tWith } = useI18n();

  const context: HeaderFooterContext = {
    title,
    page,
    total: totalPages,
    pageSize: pageSetup.pageSize,
    orientation: pageSetup.orientation,
    author,
  };
  const nameBand = useBandName();
  // The row previews the band that is open: a band of the first or the even
  // pages when the edited page carries one.
  const preview = bandsOfVariant(pageSetup, variant)[band] ?? pageSetup[band];
  const leftPreview = formatHeaderFooterText(preview.left, context);
  const rightPreview = formatHeaderFooterText(preview.right, context);
  const bandName = nameBand(band, variant);

  return (
    <div className="ow-band-row-bar">
      <div className="ow-band-row" role="toolbar" aria-label={t('band.rowAriaLabel')}>
        <span className="ow-band-row-name">{bandName}</span>
        {HEADER_FOOTER_TOKENS.map((token) => (
          <button
            key={token}
            type="button"
            className="ow-band-token-btn"
            title={tWith('band.insertTokenTitle', { token: t(BAND_PLACEHOLDER_LABEL_KEYS[token]) })}
            aria-label={tWith('band.insertTokenTitle', { token: t(BAND_PLACEHOLDER_LABEL_KEYS[token]) })}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onInsertToken(token)}
          >
            {`{${token}}`}
          </button>
        ))}
        <span className="ow-band-row-preview" aria-label={t('band.previewLabel')}>
          {leftPreview}
          {leftPreview && rightPreview ? <span aria-hidden="true"> · </span> : null}
          {rightPreview}
        </span>
        <button type="button" className="ow-band-row-done" title={t('band.returnTitle')} onClick={onDone}>
          {t('band.returnButton')}
        </button>
      </div>
    </div>
  );
};
