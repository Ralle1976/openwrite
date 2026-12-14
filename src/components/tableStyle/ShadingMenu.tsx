import React, { useState } from 'react';
import { PaintBucket, X } from 'lucide-react';
import { readCellColor } from '../../core/tableCellStyle';
import { useI18n } from '../../i18n/context';
import { TABLE_SHADING_COLORS, currentCellAttributes, useDismiss, type TableStyleMenuProps } from './shared';

/**
 * The shading of a cell.
 *
 * The gallery shows the colour the cell carries in use and offers a way back
 * to no colour at all — a raw colour picker cannot show either.
 */
export const TableShadingMenu: React.FC<TableStyleMenuProps> = ({ editor, disabled }) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useDismiss(open, () => setOpen(false));

  const current = readCellColor(currentCellAttributes(editor).background);

  const apply = (color: string | null) => {
    editor.chain().focus().setCellAttribute('background', color).run();
    setOpen(false);
  };

  return (
    <div className="ow-table-menu" ref={containerRef}>
      <button
        type="button"
        className={`ow-tool-btn ${current ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        title={t('tableBar.shadingTitle')}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <PaintBucket size={14} />
        <span
          className="ow-table-menu-indicator"
          style={current ? { background: current } : undefined}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="ow-table-menu-panel" role="group" aria-label={t('tableBar.shadingTitle')}>
          <p className="ow-table-menu-caption">{t('tableBar.shadingTitle')}</p>
          <div className="ow-table-menu-grid">
            <button
              type="button"
              className="ow-table-swatch ow-table-swatch-none"
              onClick={() => apply(null)}
              title={t('tableBar.shadingNone')}
              aria-label={t('tableBar.shadingNone')}
            >
              <X size={12} />
            </button>
            {TABLE_SHADING_COLORS.map((color) => (
              <button
                key={color.value}
                type="button"
                className={`ow-table-swatch ${current === color.value ? 'is-active' : ''}`}
                style={{ background: color.value }}
                onClick={() => apply(color.value)}
                title={t(color.labelKey)}
                aria-label={t(color.labelKey)}
                aria-pressed={current === color.value}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
