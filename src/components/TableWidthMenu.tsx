import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import { Ruler } from 'lucide-react';
import {
  caretColumnWidth,
  clearColumnWidthsMm,
  setColumnWidthMm,
} from '../extensions/tableColumnWidthCommands';
import { useDismiss } from './TableCellStyleMenu';
import { useI18n } from '../i18n/context';

interface TableWidthMenuProps {
  editor: Editor;
  disabled?: boolean;
  /** The width of the text of the page in millimetres, when it is known. */
  textWidthMm?: number;
}

/**
 * The width of a column, in millimetres.
 *
 * A width set here converts the table to the absolute millimetre model; a
 * width the writer changes by hand (a drag of a resize handle) converts it
 * back, and the button offers the same way back on purpose.
 */
export const TableWidthMenu: React.FC<TableWidthMenuProps> = ({ editor, disabled, textWidthMm }) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const containerRef = useDismiss(open, () => setOpen(false));

  // Read while the bar is inside a table, so the trigger shows the model the
  // table carries even with the panel closed. With the text width of the page
  // known, this reads no DOM at all.
  const column = caretColumnWidth(editor, textWidthMm);

  const openPanel = () => {
    setValue(column?.widthMm != null ? String(Math.round(column.widthMm * 10) / 10) : '');
    setOpen(true);
  };

  /**
   * Commit the field on Enter and on blur, never on a keystroke: a half-typed
   * "4" of "40" must not resize the column. The command keeps the focus in
   * the field, so the writer can go on typing.
   */
  const commit = () => {
    const mm = Number.parseFloat(value);
    if (!Number.isFinite(mm)) return;
    if (setColumnWidthMm(editor, mm, textWidthMm)) {
      const current = caretColumnWidth(editor, textWidthMm);
      if (current?.widthMm != null) {
        setValue(String(Math.round(current.widthMm * 10) / 10));
      }
    }
  };

  const backToProportional = () => {
    clearColumnWidthsMm(editor);
    setOpen(false);
  };

  return (
    <div className="ow-table-menu" ref={containerRef}>
      <button
        type="button"
        className={`ow-tool-btn ${column?.absolute ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPanel())}
        title={t('tableBar.widthTitle')}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Ruler size={14} />
      </button>

      {open && (
        <div className="ow-table-menu-panel" role="group" aria-label={t('tableBar.widthTitle')}>
          <p className="ow-table-menu-caption">{t('tableBar.widthTitle')}</p>

          <label className="ow-table-menu-field">
            <span>{`${t('tableBar.columnWidth')} (mm)`}</span>
            <span className="ow-table-menu-number">
              <input
                type="number"
                inputMode="decimal"
                min={1}
                max={textWidthMm}
                step={1}
                value={value}
                disabled={disabled}
                onChange={(event) => setValue(event.target.value)}
                onBlur={commit}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    // Enter commits the field instead of handing the focus on.
                    event.preventDefault();
                    commit();
                  }
                }}
              />
              <span aria-hidden="true">mm</span>
            </span>
          </label>

          {column?.absolute && (
            <button type="button" className="ow-btn ow-btn-compact" onClick={backToProportional}>
              {t('tableBar.widthProportional')}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
