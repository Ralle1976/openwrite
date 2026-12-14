import React from 'react';
import { useI18n } from '../i18n/context';
import type { TranslationKey } from '../i18n/types';
import type { PageSetupLoss } from '../core/importPageSetup';
import '../styles/importNotice.css';

/** The wording of every part of a page setup that OpenWrite cannot take over. */
const LOSS_KEYS: Record<PageSetupLoss, TranslationKey> = {
  paperSize: 'loss.paperSize',
  pageSetupDetails: 'loss.pageSetupDetails',
  firstPageBand: 'loss.firstPageBand',
  evenOddBands: 'loss.evenOddBands',
  sectionBands: 'loss.sectionBands',
  bandFields: 'loss.bandFields',
  bandLayout: 'loss.bandLayout',
  bandRevisions: 'loss.bandRevisions',
};

interface ImportNoticeProps {
  /** The name of the imported file. */
  fileName: string;
  /** What the import could not take over. */
  losses: PageSetupLoss[];
  /** Open the page setup, so the user can see what was taken over. */
  onOpenPageSetup: () => void;
  onDismiss: () => void;
}

/**
 * Says what an imported file carried that OpenWrite could not take over.
 *
 * The import takes over what fits and names the rest here, so a page that
 * looks different from the original is a known difference and not a silent
 * one.
 */
export const ImportNotice: React.FC<ImportNoticeProps> = ({
  fileName,
  losses,
  onOpenPageSetup,
  onDismiss,
}) => {
  const { t, tWith } = useI18n();

  if (losses.length === 0) return null;

  const items = losses.map((loss) => t(LOSS_KEYS[loss])).join(', ');

  return (
    <div className="ow-import-notice" role="alert">
      <p className="ow-import-text">
        <strong className="ow-import-lead">
          {tWith('notice.importPageSetup.lead', { name: fileName })}
        </strong>{' '}
        {tWith('notice.importPageSetup.lost', { items })}
      </p>
      <div className="ow-import-actions">
        <button
          type="button"
          className="ow-btn ow-btn-primary ow-import-open"
          onClick={onOpenPageSetup}
        >
          {t('notice.importPageSetup.openPageSetup')}
        </button>
        <button type="button" className="ow-btn ow-import-dismiss" onClick={onDismiss}>
          {t('notice.importPageSetup.dismiss')}
        </button>
      </div>
    </div>
  );
};
