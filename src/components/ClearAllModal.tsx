import React from 'react';
import { useI18n } from '../i18n/context';
import { SuiteModal } from './SuiteModal';

interface ClearAllModalProps {
  onClose: () => void;
  /** The accepted click: the browser is emptied and the session resets. */
  onConfirm: () => void;
}

/**
 * The question of Clear All: it names what the click throws away, and the
 * accepted click hands back to the shell, which empties the browser and
 * resets the session — and what stands beside it in memory — through the
 * session hook. Cancel leaves everything standing.
 */
export const ClearAllModal: React.FC<ClearAllModalProps> = ({ onClose, onConfirm }) => {
  const { t } = useI18n();
  return (
    <SuiteModal
      title={t('clearAll.title')}
      titleId="ow-clear-all-title"
      closeLabel={t('clearAll.cancel')}
      onClose={onClose}
      footer={
        <div className="ow-help-actions">
          <button type="button" className="ow-btn" onClick={onClose}>
            {t('clearAll.cancel')}
          </button>
          <button type="button" className="ow-btn ow-btn-danger" onClick={onConfirm}>
            {t('clearAll.confirm')}
          </button>
        </div>
      }
    >
      <p className="ow-clear-all-body">{t('clearAll.body')}</p>
    </SuiteModal>
  );
};
