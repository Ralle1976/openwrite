import { useCallback } from 'react';
import { useI18n } from '../i18n/context';
import type { HeaderFooterBand } from '../core/headerFooterEditing';
import type { BandVariant } from '../types/document';

/**
 * Name a band the way a screen reader and the context row say which pages it
 * belongs to: a plain "header", the "header of the first page" or the "header
 * of the even pages".
 */
export function useBandName(): (band: HeaderFooterBand, variant: BandVariant) => string {
  const { tWith } = useI18n();

  return useCallback(
    (band: HeaderFooterBand, variant: BandVariant) => {
      const name = tWith(`band.${band}` as const, {});
      if (variant === 'first') return tWith('band.firstPage', { band: name });
      if (variant === 'even') return tWith('band.evenPage', { band: name });
      return name;
    },
    [tWith],
  );
}
