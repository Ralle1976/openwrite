import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  applyTableAutoFormat,
  TABLE_AUTOFORMAT_PRESETS,
  type TableAutoFormatId,
} from '../../core/tableAutoFormat';
import { useI18n } from '../../i18n/context';
import { useDismiss, type TableStyleMenuProps } from './shared';

/**
 * One-click Table AutoFormat preset gallery (Classic Grid, Forest Accent, Zebra Slate, Minimalist).
 */
export const TableAutoFormatMenu: React.FC<TableStyleMenuProps> = ({ editor, disabled }) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useDismiss(open, () => setOpen(false));

  const applyPreset = (id: TableAutoFormatId) => {
    applyTableAutoFormat(editor, id);
    editor.commands.focus();
    setOpen(false);
  };

  return (
    <div className="ow-table-menu" ref={containerRef}>
      <button
        type="button"
        className="ow-tool-btn ow-ribbon-text-btn"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        title={t('tableBar.autoFormatTitle')}
        aria-label={t('tableBar.autoFormatTitle')}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Sparkles size={14} />
        <span className="ow-table-autoformat-label">{t('tableBar.autoFormatTitle')}</span>
      </button>

      {open && (
        <div
          className="ow-table-menu-panel ow-table-autoformat-panel"
          role="group"
          aria-label={t('tableBar.autoFormatApply')}
        >
          <p className="ow-table-menu-caption">{t('tableBar.autoFormatApply')}</p>
          <div className="ow-table-autoformat-list">
            {TABLE_AUTOFORMAT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="ow-table-autoformat-item"
                onClick={() => applyPreset(preset.id)}
              >
                <span className="ow-table-autoformat-preview" aria-hidden="true">
                  <span
                    className="ow-table-autoformat-head"
                    style={{
                      background: preset.swatchHeader,
                      borderColor: preset.swatchBorder,
                    }}
                  />
                  <span
                    className="ow-table-autoformat-row"
                    style={{
                      background: preset.swatchRow,
                      borderColor: preset.swatchBorder,
                    }}
                  />
                </span>
                <span className="ow-table-autoformat-name">{t(preset.labelKey)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
