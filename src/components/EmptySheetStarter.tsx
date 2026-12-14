import React from 'react';
import {
  BookOpenText,
  FileDiff,
  FileSpreadsheet,
  LayoutGrid,
  Mail,
  Receipt,
  X,
} from 'lucide-react';
import {
  getTemplateById,
  type DocumentTemplate,
  type DocumentTemplateId,
} from '../core/templates';
import { useI18n } from '../i18n/context';
import { TEMPLATE_KEYS } from '../i18n/templateKeys';

interface EmptySheetStarterProps {
  onSelectTemplate: (template: DocumentTemplate) => void;
  onOpenGallery: () => void;
  onDismiss: () => void;
}

const FEATURED_IDS: Array<{ id: DocumentTemplateId; icon: React.ReactNode }> = [
  { id: 'business-letter', icon: <Mail size={13} /> },
  { id: 'invoice-quote', icon: <Receipt size={13} /> },
  { id: 'review-contract', icon: <FileDiff size={13} /> },
  { id: 'mail-merge-letter', icon: <FileSpreadsheet size={13} /> },
  { id: 'handbook-toc', icon: <BookOpenText size={13} /> },
];

/**
 * Non-blocking quick-start gallery strip shown above a clean, empty sheet so
 * writers can immediately type on a blank page OR load a Word-ready example in
 * a single click.
 */
export const EmptySheetStarter: React.FC<EmptySheetStarterProps> = ({
  onSelectTemplate,
  onOpenGallery,
  onDismiss,
}) => {
  const { t } = useI18n();

  return (
    <div className="ow-starter-strip" role="region" aria-label={t('starter.ariaLabel')}>
      <span className="ow-starter-label">{t('starter.label')}</span>
      <div className="ow-starter-chips">
        {FEATURED_IDS.map(({ id, icon }) => {
          const tpl = getTemplateById(id);
          if (!tpl) return null;
          return (
            <button
              key={id}
              type="button"
              className="ow-starter-chip"
              onClick={() => onSelectTemplate(tpl)}
              title={t(TEMPLATE_KEYS[id].description)}
            >
              {icon}
              <span>{t(TEMPLATE_KEYS[id].name)}</span>
            </button>
          );
        })}
        <button
          type="button"
          className="ow-starter-chip is-gallery"
          onClick={onOpenGallery}
          title={t('starter.allTitle')}
        >
          <LayoutGrid size={13} />
          <span>{t('starter.allButton')}</span>
        </button>
      </div>
      <button
        type="button"
        className="ow-starter-dismiss"
        onClick={onDismiss}
        title={t('starter.dismissTitle')}
        aria-label={t('starter.dismissTitle')}
      >
        <X size={13} />
      </button>
    </div>
  );
};
