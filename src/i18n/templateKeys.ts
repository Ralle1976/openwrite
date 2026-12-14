import type { DocumentTemplateId } from '../core/templates';
import type { TranslationKey } from './types';

export interface TemplateMetaKeys {
  name: TranslationKey;
  category: TranslationKey;
  description: TranslationKey;
  defaultTitle: TranslationKey;
}

/**
 * Dictionary keys per document template.
 */
export const TEMPLATE_KEYS: Record<DocumentTemplateId, TemplateMetaKeys> = {
  blank: {
    name: 'templates.blank.name',
    category: 'templates.blank.category',
    description: 'templates.blank.description',
    defaultTitle: 'templates.blank.defaultTitle',
  },
  'business-letter': {
    name: 'templates.businessLetter.name',
    category: 'templates.businessLetter.category',
    description: 'templates.businessLetter.description',
    defaultTitle: 'templates.businessLetter.defaultTitle',
  },
  'invoice-quote': {
    name: 'templates.invoiceQuote.name',
    category: 'templates.invoiceQuote.category',
    description: 'templates.invoiceQuote.description',
    defaultTitle: 'templates.invoiceQuote.defaultTitle',
  },
  'review-contract': {
    name: 'templates.reviewContract.name',
    category: 'templates.reviewContract.category',
    description: 'templates.reviewContract.description',
    defaultTitle: 'templates.reviewContract.defaultTitle',
  },
  'executive-cv': {
    name: 'templates.executiveCv.name',
    category: 'templates.executiveCv.category',
    description: 'templates.executiveCv.description',
    defaultTitle: 'templates.executiveCv.defaultTitle',
  },
  'mail-merge-letter': {
    name: 'templates.mailMergeLetter.name',
    category: 'templates.mailMergeLetter.category',
    description: 'templates.mailMergeLetter.description',
    defaultTitle: 'templates.mailMergeLetter.defaultTitle',
  },
  'handbook-toc': {
    name: 'templates.handbookToc.name',
    category: 'templates.handbookToc.category',
    description: 'templates.handbookToc.description',
    defaultTitle: 'templates.handbookToc.defaultTitle',
  },
  'project-report': {
    name: 'templates.projectReport.name',
    category: 'templates.projectReport.category',
    description: 'templates.projectReport.description',
    defaultTitle: 'templates.projectReport.defaultTitle',
  },
  'technical-spec': {
    name: 'templates.technicalSpec.name',
    category: 'templates.technicalSpec.category',
    description: 'templates.technicalSpec.description',
    defaultTitle: 'templates.technicalSpec.defaultTitle',
  },
  'meeting-minutes': {
    name: 'templates.meetingMinutes.name',
    category: 'templates.meetingMinutes.category',
    description: 'templates.meetingMinutes.description',
    defaultTitle: 'templates.meetingMinutes.defaultTitle',
  },
};
