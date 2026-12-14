import React from 'react';
import { useI18n } from '../i18n/context';
import { normalizePageColumns } from '../core/pageLayout';
import type { PageSetup } from '../types/document';

interface PageSetupColumnsProps {
  pageSetup: PageSetup;
  onChange: (next: PageSetup) => void;
}

export const PageSetupColumns: React.FC<PageSetupColumnsProps> = ({
  pageSetup,
  onChange,
}) => {
  const { t } = useI18n();

  return (
    <div className="ow-setup-group">
      <div className="ow-setup-label-row">
        <span className="ow-setup-label">{t('pageSetup.columns')}</span>
      </div>
      <div className="ow-columns-grid">
        <label className="ow-columns-field">
          <span>{t('pageSetup.columnsCount')}</span>
          <select
            value={pageSetup.columns?.count ?? 1}
            onChange={(e) =>
              onChange({
                ...pageSetup,
                columns: normalizePageColumns({
                  ...pageSetup.columns,
                  count: Number(e.target.value) as 1 | 2 | 3,
                })!,
              })
            }
            aria-label={t('pageSetup.columnsCountAria')}
          >
            <option value={1}>{t('pageSetup.columns1')}</option>
            <option value={2}>{t('pageSetup.columns2')}</option>
            <option value={3}>{t('pageSetup.columns3')}</option>
          </select>
        </label>
        <label className="ow-columns-field">
          <span>{t('pageSetup.columnsGap')}</span>
          <input
            type="number"
            min={0}
            max={20}
            value={pageSetup.columns?.gapMm ?? 6}
            onChange={(e) =>
              onChange({
                ...pageSetup,
                columns: normalizePageColumns({
                  ...pageSetup.columns,
                  gapMm: Number(e.target.value),
                })!,
              })
            }
            aria-label={t('pageSetup.columnsGapAria')}
          />
          <span className="ow-unit">mm</span>
        </label>
        <label className="ow-checkbox-row">
          <input
            type="checkbox"
            checked={pageSetup.columns?.divider ?? false}
            onChange={(e) =>
              onChange({
                ...pageSetup,
                columns: normalizePageColumns({
                  ...pageSetup.columns,
                  divider: e.target.checked,
                })!,
              })
            }
          />
          <span>{t('pageSetup.columnsDivider')}</span>
        </label>
      </div>
    </div>
  );
};