import React from 'react';
import { buildRecoveryFile } from '../core/recoveryFile';
import { downloadBlob } from '../core/sessionStore';
import { useI18n } from '../i18n/context';
import type { DocumentComment, PageSetup, UnreadableDocument } from '../types/document';
import '../styles/recoveryNotice.css';

interface RecoveryNoticeProps {
  unreadable: UnreadableDocument;
  /** Go into the recovery file: the session keeps them while it cannot read the document. */
  title: string;
  comments: DocumentComment[];
  pageSetup: PageSetup;
  onDismiss: () => void;
}

/**
 * Stays for the rest of the session. The status-bar note alone is not enough:
 * the first autosave replaces it, and it is not announced to screen readers.
 */
export const RecoveryNotice: React.FC<RecoveryNoticeProps> = ({
  unreadable,
  title,
  comments,
  pageSetup,
  onDismiss,
}) => {
  const { t } = useI18n();

  const downloadStoredCopy = () => {
    const file = buildRecoveryFile(title, unreadable.value, comments, pageSetup);
    downloadBlob(new Blob([file.content], { type: file.type }), file.filename);
  };

  return (
    <div className="ow-recovery-notice" role="alert">
      <p className="ow-recovery-text">
        <strong className="ow-recovery-lead">{t('notice.lead')}</strong>{' '}
        {t('notice.body')}{' '}
        {unreadable.locked ? t('notice.lockedBody') : t('notice.copyKeptBody')}
      </p>
      <div className="ow-recovery-actions">
        <button
          type="button"
          className="ow-btn ow-btn-primary ow-recovery-download"
          onClick={downloadStoredCopy}
        >
          {t('notice.downloadCopy')}
        </button>
        {!unreadable.locked && (
          <button type="button" className="ow-btn ow-recovery-dismiss" onClick={onDismiss}>
            {t('notice.dismiss')}
          </button>
        )}
      </div>
    </div>
  );
};
