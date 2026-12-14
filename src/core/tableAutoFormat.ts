import type { Editor } from '@tiptap/react';
import type { TranslationKey } from '../i18n/types';

export type TableAutoFormatId =
  | 'classic-grid'
  | 'forest-accent'
  | 'zebra-slate'
  | 'minimalist';

export interface TableAutoFormatPreset {
  id: TableAutoFormatId;
  labelKey: TranslationKey;
  headerBg: string | null;
  evenRowBg: string | null;
  oddRowBg: string | null;
  borderColor: string | null;
  borderStyle: string | null;
  borderWidth: string | null;
  paddingMm: number;
  swatchHeader: string;
  swatchRow: string;
  swatchBorder: string;
}

/**
 * Curated high-contrast table presets using OpenWrite's existing cell style
 * attributes so every preset round-trips cleanly through HTML, DOCX, ODT, and PDF.
 */
export const TABLE_AUTOFORMAT_PRESETS: ReadonlyArray<TableAutoFormatPreset> = [
  {
    id: 'classic-grid',
    labelKey: 'tableBar.presetClassicGrid',
    headerBg: '#f3f1ec',
    evenRowBg: '#ffffff',
    oddRowBg: '#ffffff',
    borderColor: '#1c1917',
    borderStyle: 'solid',
    borderWidth: '1px',
    paddingMm: 1.5,
    swatchHeader: '#f3f1ec',
    swatchRow: '#ffffff',
    swatchBorder: '#1c1917',
  },
  {
    id: 'forest-accent',
    labelKey: 'tableBar.presetForestAccent',
    headerBg: '#d8ebe4',
    evenRowBg: '#ffffff',
    oddRowBg: '#f3f1ec',
    borderColor: '#1f5e4b',
    borderStyle: 'solid',
    borderWidth: '1px',
    paddingMm: 1.5,
    swatchHeader: '#1f5e4b',
    swatchRow: '#f3f1ec',
    swatchBorder: '#1f5e4b',
  },
  {
    id: 'zebra-slate',
    labelKey: 'tableBar.presetZebraSlate',
    headerBg: '#e7e6e6',
    evenRowBg: '#ffffff',
    oddRowBg: '#f3f1ec',
    borderColor: '#c9c5be',
    borderStyle: 'solid',
    borderWidth: '1px',
    paddingMm: 1.5,
    swatchHeader: '#e7e6e6',
    swatchRow: '#f3f1ec',
    swatchBorder: '#8a857d',
  },
  {
    id: 'minimalist',
    labelKey: 'tableBar.presetMinimalist',
    headerBg: '#f3f1ec',
    evenRowBg: null,
    oddRowBg: null,
    borderColor: null,
    borderStyle: 'none',
    borderWidth: null,
    paddingMm: 2,
    swatchHeader: '#f3f1ec',
    swatchRow: '#ffffff',
    swatchBorder: '#e7e6e6',
  },
];

/**
 * Apply a Table AutoFormat preset to every cell of the table enclosing the caret
 * in a single ProseMirror transaction (one undo step), preserving column widths.
 */
export function applyTableAutoFormat(editor: Editor, presetId: TableAutoFormatId): boolean {
  const preset = TABLE_AUTOFORMAT_PRESETS.find((p) => p.id === presetId);
  if (!preset) return false;

  const { state, view } = editor;
  const { $from } = state.selection;
  let tablePos = -1;
  let tableNode = null as typeof $from.doc | null;

  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const candidate = $from.node(depth);
    if (candidate.type.name === 'table') {
      tablePos = $from.before(depth);
      tableNode = candidate;
      break;
    }
  }
  if (!tableNode || tablePos < 0) return false;

  const tr = state.tr;
  let rowIndex = 0;
  let bodyIndex = 0;
  let rowOffset = tablePos + 1;

  tableNode.forEach((row) => {
    const isHeaderRow =
      rowIndex === 0 &&
      row.childCount > 0 &&
      Array.from({ length: row.childCount }, (_, idx) => row.child(idx).type.name).every(
        (name) => name === 'tableHeader',
      );

    let cellOffset = rowOffset + 1;
    row.forEach((cell) => {
      if (cell.type.name === 'tableCell' || cell.type.name === 'tableHeader') {
        const bg =
          isHeaderRow || cell.type.name === 'tableHeader'
            ? preset.headerBg
            : bodyIndex % 2 === 0
              ? preset.evenRowBg
              : preset.oddRowBg;
        tr.setNodeMarkup(cellOffset, undefined, {
          ...cell.attrs,
          background: bg,
          borderColor: preset.borderColor,
          borderStyle: preset.borderStyle,
          borderWidth: preset.borderWidth,
          paddingMm: preset.paddingMm,
        });
      }
      cellOffset += cell.nodeSize;
    });

    if (!isHeaderRow) bodyIndex += 1;
    rowIndex += 1;
    rowOffset += row.nodeSize;
  });

  if (!tr.docChanged) return true;
  view.dispatch(tr);
  return true;
}
