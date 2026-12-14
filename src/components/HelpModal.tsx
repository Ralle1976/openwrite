import React from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { SuiteModal } from './SuiteModal';

interface HelpModalProps {
  onClose: () => void;
  onRestartTour: () => void;
  onOpenShortcuts: () => void;
  onOpenTemplates?: () => void;
}

const REPO_DOCS_URL = 'https://github.com/Ralle1976/openwrite/blob/main/docs/wiki/Home.md';
const PRO_GUIDE_URL = 'https://github.com/Ralle1976/openwrite/blob/main/docs/wiki/Pro-Workflows.md';
const GITHUB_WIKI_URL = 'https://github.com/Ralle1976/openwrite/wiki';

/**
 * Permanent help entry point in the top bar.
 *
 * Lists Pro Writer workflows (Templates & Examples, Track Changes + Clean Export,
 * Table of Contents, Mail Merge, Image Handles & Statistics) and links directly
 * to the online repository documentation and wiki.
 */
export const HelpModal: React.FC<HelpModalProps> = ({
  onClose,
  onRestartTour,
  onOpenShortcuts,
  onOpenTemplates,
}) => {
  const { t } = useI18n();

  return (
    <SuiteModal
      title={t('help.title')}
      titleId="ow-help-title"
      closeLabel={t('help.closeLabel')}
      onClose={onClose}
      footer={
        <button type="button" className="ow-btn ow-btn-primary" onClick={onClose}>
          {t('help.close')}
        </button>
      }
    >
      <div className="ow-help-section ow-help-online-box">
        <div className="ow-help-online-head">
          <BookOpen size={15} aria-hidden="true" />
          <h3>{t('help.onlineTitle')}</h3>
        </div>
        <p>{t('help.onlineBody')}</p>
        <div className="ow-help-links">
          <a
            href={REPO_DOCS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ow-btn ow-btn-compact"
          >
            {t('help.linkDocsHome')}
            <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a
            href={PRO_GUIDE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ow-btn ow-btn-compact"
          >
            {t('help.linkProGuide')}
            <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a
            href={GITHUB_WIKI_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ow-btn ow-btn-compact"
          >
            {t('help.linkWiki')}
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="ow-help-section">
        <h3>{t('help.workflowTitle')}</h3>
        <p>{t('help.templatesBody')}</p>
      </div>

      <div className="ow-help-section">
        <h3>{t('help.changesTitle')}</h3>
        <p>{t('help.changesBody')}</p>
      </div>

      <div className="ow-help-section">
        <h3>{t('help.tocTitle')}</h3>
        <p>{t('help.tocBody')}</p>
      </div>

      <div className="ow-help-section">
        <h3>{t('help.headerFooterTitle')}</h3>
        <p>{t('help.headerFooterBody')}</p>
      </div>

      <div className="ow-help-section">
        <h3>{t('help.mergeTitle')}</h3>
        <p>{t('help.mergeBody')}</p>
      </div>

      <div className="ow-help-section">
        <h3>{t('help.mediaStatsTitle')}</h3>
        <p>{t('help.mediaStatsBody')}</p>
      </div>

      <div className="ow-help-section">
        <h3>{t('help.exportTitle')}</h3>
        <p>{t('help.exportBody')}</p>
      </div>

      <div className="ow-help-section">
        <h3>{t('help.shortcutsTitle')}</h3>
        <p>{t('help.shortcutsBody')}</p>
      </div>

      <div className="ow-help-actions">
        {onOpenTemplates && (
          <button
            type="button"
            className="ow-btn ow-btn-primary"
            onClick={() => {
              onClose();
              onOpenTemplates();
            }}
          >
            {t('help.openTemplates')}
          </button>
        )}
        <button type="button" className="ow-btn" onClick={onRestartTour}>
          {t('help.restartTour')}
        </button>
        <button type="button" className="ow-btn" onClick={onOpenShortcuts}>
          {t('help.openShortcuts')}
        </button>
      </div>
    </SuiteModal>
  );
};
