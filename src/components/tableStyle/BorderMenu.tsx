import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import { CellSelection } from '@tiptap/pm/tables';
import { Square } from 'lucide-react';
import {
  CELL_BORDER_STYLES,
  CELL_BORDER_WIDTHS,
  CELL_PADDING_MAX_MM,
  CELL_PADDING_MIN_MM,
  readBorderStyle,
  readBorderWidth,
  readCellColor,
  readCellPaddingMm,
} from '../../core/tableCellStyle';
import { useI18n } from '../../i18n/context';
import type { TranslationKey } from '../../i18n/types';
import { currentCellAttributes, TABLE_SHADING_COLORS, useDismiss, type TableStyleMenuProps } from './shared';

/** The border colour a cell gets when the user chooses a line without a colour. */
const DEFAULT_BORDER_COLOR = '#1f5e4b';

/** The name of every border line in the interface. */
const BORDER_STYLE_LABELS: Record<string, TranslationKey> = {
  none: 'tableBar.borderStyleNone',
  solid: 'tableBar.borderStyleSolid',
  dashed: 'tableBar.borderStyleDashed',
  dotted: 'tableBar.borderStyleDotted',
  double: 'tableBar.borderStyleDouble',
};

/** The name of every border thickness in the interface. */
const BORDER_WIDTH_LABELS: Record<string, TranslationKey> = {
  '1px': 'tableBar.borderWidthThin',
  '2px': 'tableBar.borderWidthMedium',
  '4px': 'tableBar.borderWidthThick',
};

/**
 * The padding the border panel opens with: the one every selected cell
 * carries, null when a cell has none or the selection mixes values.
 */
function selectionPaddingMm(editor: Editor): number | null {
  const selection = editor.state.selection;
  const paddings: Array<number | null> = [];
  if (selection instanceof CellSelection) {
    selection.forEachCell((cell) => paddings.push(readCellPaddingMm(cell.attrs.paddingMm)));
  } else {
    paddings.push(readCellPaddingMm(currentCellAttributes(editor).paddingMm));
  }
  if (paddings.length === 0) return null;
  const first = paddings[0];
  return paddings.every((padding) => padding === first) ? first : null;
}
/**
 * The border of a cell.
 *
 * The panel carries the line, its thickness and its colour; every change
 * reaches the cell at once, the way the typography bar does it.
 */
export const TableBorderMenu: React.FC<TableStyleMenuProps> = ({ editor, disabled }) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState('solid');
  const [width, setWidth] = useState('1px');
  const [color, setColor] = useState(DEFAULT_BORDER_COLOR);
  const [padding, setPadding] = useState('');
  const containerRef = useDismiss(open, () => setOpen(false));

  const attributes = currentCellAttributes(editor);
  const currentColor = readCellColor(attributes.borderColor);

  const openPanel = () => {
    setStyle(readBorderStyle(attributes.borderStyle) ?? 'solid');
    setWidth(readBorderWidth(attributes.borderWidth) ?? '1px');
    setColor(currentColor ?? DEFAULT_BORDER_COLOR);
    const currentPadding = selectionPaddingMm(editor);
    setPadding(currentPadding === null ? '' : String(currentPadding));
    setOpen(true);
  };

  /**
   * Write the padding of the field into the selected cells.
   *
   * The command runs without taking the focus from the field, so a value that
   * is still being typed is not interrupted; an empty or unreadable field
   * takes the padding away.
   */
  const commitPadding = () => {
    const parsed = Number.parseFloat(padding);
    const next = Number.isFinite(parsed)
      ? Math.min(Math.max(parsed, CELL_PADDING_MIN_MM), CELL_PADDING_MAX_MM)
      : null;
    editor.chain().setCellAttribute('paddingMm', next).run();
  };

  const apply = (next: { style: string; width: string; color: string }) => {
    const chain = editor.chain().focus();
    // A command that changes nothing ends the chain, so only the values that
    // really differ are sent to the document.
    if (next.style !== readBorderStyle(attributes.borderStyle)) {
      chain.setCellAttribute('borderStyle', next.style);
    }
    if (next.width !== readBorderWidth(attributes.borderWidth)) {
      chain.setCellAttribute('borderWidth', next.width);
    }
    if (next.color !== currentColor) {
      chain.setCellAttribute('borderColor', next.color);
    }
    chain.run();
  };

  const remove = () => {
    const chain = editor.chain().focus();
    chain.setCellAttribute('borderColor', null);
    chain.setCellAttribute('borderStyle', null);
    chain.setCellAttribute('borderWidth', null);
    chain.run();
    setOpen(false);
  };

  return (
    <div className="ow-table-menu" ref={containerRef}>
      <button
        type="button"
        className={`ow-tool-btn ${currentColor ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPanel())}
        title={t('tableBar.borderTitle')}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Square size={14} />
        <span
          className="ow-table-menu-indicator"
          style={currentColor ? { background: currentColor } : undefined}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="ow-table-menu-panel ow-table-menu-panel-wide" role="group" aria-label={t('tableBar.borderTitle')}>
          <p className="ow-table-menu-caption">{t('tableBar.borderTitle')}</p>

          <div className="ow-table-menu-fields">
            <label className="ow-table-menu-field">
              <span>{t('tableBar.borderStyle')}</span>
              <select
                value={style}
                onChange={(event) => {
                  const next = event.target.value;
                  setStyle(next);
                  apply({ style: next, width, color });
                }}
              >
                {CELL_BORDER_STYLES.map((value) => (
                  <option key={value} value={value}>
                    {t(BORDER_STYLE_LABELS[value] ?? 'tableBar.borderStyleSolid')}
                  </option>
                ))}
              </select>
            </label>

            <label className="ow-table-menu-field">
              <span>{t('tableBar.borderWidth')}</span>
              <select
                value={width}
                onChange={(event) => {
                  const next = event.target.value;
                  setWidth(next);
                  apply({ style, width: next, color });
                }}
              >
                {CELL_BORDER_WIDTHS.map((value) => (
                  <option key={value} value={value}>
                    {t(BORDER_WIDTH_LABELS[value] ?? 'tableBar.borderWidthThin')}
                  </option>
                ))}
              </select>
            </label>

            <label className="ow-table-menu-field">
              <span>{`${t('tableBar.padding')} (mm)`}</span>
              <span className="ow-table-menu-number">
                <input
                  type="number"
                  inputMode="decimal"
                  min={CELL_PADDING_MIN_MM}
                  max={CELL_PADDING_MAX_MM}
                  step={0.5}
                  value={padding}
                  disabled={disabled}
                  onChange={(event) => setPadding(event.target.value)}
                  onBlur={commitPadding}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      // Enter commits the field instead of handing the focus on.
                      event.preventDefault();
                      commitPadding();
                    }
                  }}
                />
                <span aria-hidden="true">mm</span>
              </span>
            </label>
          </div>

          <div className="ow-table-menu-grid ow-table-menu-grid-colors">
            {TABLE_SHADING_COLORS.map((entry) => (
              <button
                key={entry.value}
                type="button"
                className={`ow-table-swatch ${color === entry.value ? 'is-active' : ''}`}
                style={{ background: entry.value }}
                onClick={() => {
                  setColor(entry.value);
                  apply({ style, width, color: entry.value });
                }}
                title={t(entry.labelKey)}
                aria-label={t(entry.labelKey)}
                aria-pressed={color === entry.value}
              />
            ))}
          </div>

          <button type="button" className="ow-btn ow-btn-compact" onClick={remove}>
            {t('tableBar.borderRemove')}
          </button>
        </div>
      )}
    </div>
  );
};
