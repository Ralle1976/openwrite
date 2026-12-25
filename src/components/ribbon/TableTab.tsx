import React from 'react';
import type { Editor } from '@tiptap/react';
import { ArrowDownAZ, ArrowUpAZ, Combine, Columns3, Rows3, Sigma, Split, TableProperties, Trash2 } from 'lucide-react';
import { anchorCellColumn, applyFormula, canApplyFormula, sortTable } from '../../core/tableCalc';
import { useI18n } from '../../i18n/context';
import {
  TableAutoFormatMenu,
  TableBorderMenu,
  TableShadingMenu,
} from '../TableCellStyleMenu';
import { caretTableHasHeaderRow, hasCellSelection } from '../TableContextBar';
import { TableWidthMenu } from '../TableWidthMenu';

export interface RibbonTableTabProps {
  editor: Editor;
  disabled?: boolean;
  textWidthMm?: number;
}

export const RibbonTableTab: React.FC<RibbonTableTabProps> = ({ editor, disabled, textWidthMm }) => {
  const { t, locale } = useI18n();
  const canMerge = hasCellSelection(editor);
  const canFormula = canApplyFormula(editor);
  const canSplit = editor.can().splitCell();
  const headerActive = caretTableHasHeaderRow(editor);

  return (
    <>
      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body ow-ribbon-stack">
          <div className="ow-ribbon-row">
            <button
              type="button"
              className="ow-tool-btn"
              disabled={disabled}
              onClick={() => editor.chain().focus().addRowBefore().run()}
              title={t('tableBar.insertRowBefore')}
            >
              <Rows3 size={14} />
            </button>
            <button
              type="button"
              className="ow-tool-btn"
              disabled={disabled}
              onClick={() => editor.chain().focus().addRowAfter().run()}
              title={t('tableBar.insertRowAfter')}
            >
              <Rows3 size={14} className="ow-flip-y" />
            </button>
            <button
              type="button"
              className="ow-tool-btn"
              disabled={disabled}
              onClick={() => editor.chain().focus().addColumnBefore().run()}
              title={t('tableBar.insertColumnBefore')}
            >
              <Columns3 size={14} />
            </button>
            <button
              type="button"
              className="ow-tool-btn"
              disabled={disabled}
              onClick={() => editor.chain().focus().addColumnAfter().run()}
              title={t('tableBar.insertColumnAfter')}
            >
              <Columns3 size={14} className="ow-flip-x" />
            </button>
          </div>
          <div className="ow-ribbon-row">
            <button
              type="button"
              className="ow-tool-btn ow-btn-danger-subtle ow-ribbon-text-btn"
              disabled={disabled}
              onClick={() => editor.chain().focus().deleteRow().run()}
              title={t('toolbar.deleteRowTitle')}
            >
              <Rows3 size={13} />
              <span>{t('toolbar.deleteRow')}</span>
            </button>
            <button
              type="button"
              className="ow-tool-btn ow-btn-danger-subtle ow-ribbon-text-btn"
              disabled={disabled}
              onClick={() => editor.chain().focus().deleteColumn().run()}
              title={t('toolbar.deleteColumnTitle')}
            >
              <Columns3 size={13} />
              <span>{t('toolbar.deleteColumn')}</span>
            </button>
            <button
              type="button"
              className="ow-tool-btn ow-btn-danger-subtle"
              disabled={disabled}
              onClick={() => editor.chain().focus().deleteTable().run()}
              title={t('tableBar.deleteTable')}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.tableRowsCols')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled || !canMerge}
            onClick={() => editor.chain().focus().mergeCells().run()}
            title={t('tableBar.mergeCells')}
          >
            <Combine size={14} />
          </button>
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-text-btn"
            disabled={disabled || !canSplit}
            onClick={() => editor.chain().focus().splitCell().run()}
            title={t('tableBar.splitCell')}
          >
            <Split size={14} />
          </button>
          <button
            type="button"
            className={`ow-tool-btn ow-ribbon-text-btn ${headerActive ? 'is-active' : ''}`}
            aria-pressed={headerActive}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleHeaderRow().run()}
            title={t('tableBar.toggleHeaderRow')}
          >
            <TableProperties size={14} />
            <span>{t('toolbar.toggleHeaderRow')}</span>
          </button>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.tableCells')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <TableAutoFormatMenu editor={editor} disabled={disabled} />
          <TableShadingMenu editor={editor} disabled={disabled} />
          <TableBorderMenu editor={editor} disabled={disabled} />
          <TableWidthMenu editor={editor} disabled={disabled} textWidthMm={textWidthMm} />
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.tableStyle')}</span>
      </div>

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          <button
            type="button"
            className="ow-tool-btn"
            disabled={disabled}
            onClick={() => sortTable(editor, anchorCellColumn(editor), 'asc', locale)}
            title={t('tableBar.sortAsc')}
            aria-label={t('tableBar.sortAsc')}
          >
            <ArrowUpAZ size={14} />
          </button>
          <button
            type="button"
            className="ow-tool-btn"
            disabled={disabled}
            onClick={() => sortTable(editor, anchorCellColumn(editor), 'desc', locale)}
            title={t('tableBar.sortDesc')}
            aria-label={t('tableBar.sortDesc')}
          >
            <ArrowDownAZ size={14} />
          </button>
          <div className="ow-tool-dropdown">
            <button
              type="button"
              className="ow-tool-btn"
              disabled={disabled}
              title={t('tableBar.formulaAria')}
              aria-label={t('tableBar.formulaAria')}
              aria-haspopup="true"
            >
              <Sigma size={14} />
            </button>
            <div className="ow-tool-dropdown-menu" role="menu">
              {(
                [
                  ['SUM', 'tableBar.formulaSum'],
                  ['AVERAGE', 'tableBar.formulaAvg'],
                  ['COUNT', 'tableBar.formulaCount'],
                  ['MIN', 'tableBar.formulaMin'],
                  ['MAX', 'tableBar.formulaMax'],
                ] as const
              ).map(([fn, key]) => (
                <button
                  key={fn}
                  type="button"
                  role="menuitem"
                  className="ow-tool-dropdown-item"
                  disabled={!canFormula}
                  onClick={() => applyFormula(editor, fn, locale)}
                >
                  {t(key)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <span className="ow-ribbon-group-label">{t('tableBar.formulaAria')}</span>
      </div>
    </>
  );
};
