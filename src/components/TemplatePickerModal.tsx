import React, { useState } from 'react';
import {
  BarChart3,
  BookOpenText,
  FileCode2,
  FileDiff,
  FileSpreadsheet,
  FileText,
  Mail,
  NotebookPen,
  Receipt,
  UserCheck,
} from 'lucide-react';
import {
  DOCUMENT_TEMPLATES,
  type DocumentTemplate,
  type DocumentTemplateId,
} from '../core/templates';
import { useI18n } from '../i18n/context';
import { TEMPLATE_KEYS } from '../i18n/templateKeys';
import { SuiteModal } from './SuiteModal';

interface TemplatePickerModalProps {
  onSelectTemplate: (template: DocumentTemplate) => void;
  onClose: () => void;
}

const TEMPLATE_ICONS: Record<DocumentTemplateId, React.ReactNode> = {
  blank: <FileText size={16} />,
  'business-letter': <Mail size={16} />,
  'invoice-quote': <Receipt size={16} />,
  'review-contract': <FileDiff size={16} />,
  'executive-cv': <UserCheck size={16} />,
  'mail-merge-letter': <FileSpreadsheet size={16} />,
  'handbook-toc': <BookOpenText size={16} />,
  'project-report': <BarChart3 size={16} />,
  'technical-spec': <FileCode2 size={16} />,
  'meeting-minutes': <NotebookPen size={16} />,
};

export const TemplatePickerModal: React.FC<TemplatePickerModalProps> = ({
  onSelectTemplate,
  onClose,
}) => {
  const { t } = useI18n();
  const [selectedId, setSelectedId] = useState<DocumentTemplateId>('business-letter');

  const selectedTemplate =
    DOCUMENT_TEMPLATES.find((tpl) => tpl.id === selectedId) ?? DOCUMENT_TEMPLATES[0];

  const handleConfirm = () => {
    onSelectTemplate(selectedTemplate);
  };

  return (
    <SuiteModal
      title={t('templates.title')}
      titleId="ow-templates-title"
      closeLabel={t('templates.closeLabel')}
      dialogClassName="ow-modal-templates"
      footerClassName="ow-modal-footer-split"
      onClose={onClose}
      footer={
        <>
          <span className="ow-template-hint">{t('templates.hint')}</span>
          <div className="ow-modal-footer-actions">
            <button type="button" className="ow-btn" onClick={onClose}>
              {t('templates.cancel')}
            </button>
            <button
              type="button"
              className="ow-btn ow-btn-primary"
              onClick={handleConfirm}
            >
              {t('templates.use')}
            </button>
          </div>
        </>
      }
    >
      <p className="ow-template-lead">{t('templates.lead')}</p>

      <div className="ow-template-grid" role="listbox" aria-label={t('templates.listAriaLabel')}>
        {DOCUMENT_TEMPLATES.map((tpl) => {
          const isSelected = tpl.id === selectedId;
          const i18n = TEMPLATE_KEYS[tpl.id];
          return (
            <button
              key={tpl.id}
              type="button"
              role="option"
              aria-selected={isSelected}
              className={`ow-template-card ${isSelected ? 'is-selected' : ''}`}
              onClick={() => setSelectedId(tpl.id)}
              onDoubleClick={() => onSelectTemplate(tpl)}
            >
              <div className="ow-template-card-top">
                <span className="ow-template-icon" aria-hidden="true">
                  {TEMPLATE_ICONS[tpl.id]}
                </span>
                <span className="ow-template-category">{t(i18n.category)}</span>
              </div>
              <span className="ow-template-name">{t(i18n.name)}</span>
              <span className="ow-template-desc">{t(i18n.description)}</span>
            </button>
          );
        })}
      </div>
    </SuiteModal>
  );
};
