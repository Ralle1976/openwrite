import type { HeaderFooterToken } from '../core/headerFooterTemplate';
import type { TranslationKey } from './types';

/** The dictionary key each placeholder of a band is named with. */
export const BAND_PLACEHOLDER_LABEL_KEYS: Record<HeaderFooterToken, TranslationKey> = {
  title: 'pageSetup.tokenTitle',
  page: 'pageSetup.tokenPage',
  total: 'pageSetup.tokenTotal',
  size: 'pageSetup.tokenSize',
  date: 'pageSetup.tokenDate',
  author: 'pageSetup.tokenAuthor',
};
