import React from 'react';
import { BASE_PAGE_DIMENSIONS } from '../core/pageSetup';
import { useI18n } from '../i18n/context';
import type { TranslationKey } from '../i18n/types';
import type { PageSetup, PageSize } from '../types/document';

const PAPER_SIZES: readonly PageSize[] = ['A4', 'A5', 'Letter'];

const PAPER_LABEL_KEYS: Record<PageSize, TranslationKey> = {
  A4: 'pageSetup.a4',
  A5: 'pageSetup.a5',
  Letter: 'pageSetup.letter',
};

/** The sheet of a paper, named by its short and its long side whatever the orientation. */
const paperMeasureMm = (pageSize: PageSize): string => {
  const { widthMm, heightMm } = BASE_PAGE_DIMENSIONS[pageSize];
  return `${Math.round(widthMm)} × ${Math.round(heightMm)} mm`;
};

interface PageSetupPaperRowProps {
  pageSetup: PageSetup;
  onChange: (next: PageSetup) => void;
}

/** The paper size and the orientation of the page setup dialog. */
export const PageSetupPaperRow: React.FC<PageSetupPaperRowProps> = ({ pageSetup, onChange }) => {
  const { t } = useI18n();

  return (
    <div className="ow-setup-row">
      <div className="ow-setup-group">
        <span className="ow-setup-label">{t('pageSetup.paperSize')}</span>
        <div className="ow-segmented" role="group" aria-label={t('pageSetup.paperSize')}>
          {PAPER_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              className={`ow-segmented-btn ow-segmented-btn-paper ${
                pageSetup.pageSize === size ? 'is-active' : ''
              }`}
              onClick={() => onChange({ ...pageSetup, pageSize: size })}
            >
              <span>{t(PAPER_LABEL_KEYS[size])}</span>
              <span className="ow-segmented-note">{paperMeasureMm(size)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="ow-setup-group">
        <span className="ow-setup-label">{t('pageSetup.orientation')}</span>
        <div className="ow-segmented" role="group" aria-label={t('pageSetup.orientationAriaLabel')}>
          <button
            type="button"
            className={`ow-segmented-btn ${pageSetup.orientation === 'portrait' ? 'is-active' : ''}`}
            onClick={() => onChange({ ...pageSetup, orientation: 'portrait' })}
          >
            {t('pageSetup.portrait')}
          </button>
          <button
            type="button"
            className={`ow-segmented-btn ${pageSetup.orientation === 'landscape' ? 'is-active' : ''}`}
            onClick={() => onChange({ ...pageSetup, orientation: 'landscape' })}
          >
            {t('pageSetup.landscape')}
          </button>
        </div>
      </div>
    </div>
  );
};
