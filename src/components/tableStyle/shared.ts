import { useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/react';
import type { TranslationKey } from '../../i18n/types';

/** The colours of the shading gallery, with the name they carry in the interface. */
export const TABLE_SHADING_COLORS: Array<{ value: string; labelKey: TranslationKey }> = [
  { value: '#ffffff', labelKey: 'tableBar.colourWhite' },
  { value: '#f3f1ec', labelKey: 'tableBar.colourSand' },
  { value: '#e7e6e6', labelKey: 'tableBar.colourLightGrey' },
  { value: '#c9c5be', labelKey: 'tableBar.colourGrey' },
  { value: '#8a857d', labelKey: 'tableBar.colourMediumGrey' },
  { value: '#57534e', labelKey: 'tableBar.colourDarkGrey' },
  { value: '#1c1917', labelKey: 'tableBar.colourBlack' },
  { value: '#1f5e4b', labelKey: 'tableBar.colourGreen' },
  { value: '#f4b183', labelKey: 'tableBar.colourOrange' },
  { value: '#ffd966', labelKey: 'tableBar.colourYellow' },
  { value: '#9dc3e6', labelKey: 'tableBar.colourBlue' },
  { value: '#b4a7d6', labelKey: 'tableBar.colourViolet' },
  { value: '#f4cccc', labelKey: 'tableBar.colourRed' },
];

/** The attributes of the cell the caret is in, empty outside a table. */
export function currentCellAttributes(editor: Editor): Record<string, unknown> {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === 'tableCell' || node.type.name === 'tableHeader') return node.attrs;
  }
  return {};
}

/** Close the menu when the pointer goes somewhere else or the user presses Escape. */
export function useDismiss(open: boolean, close: () => void) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    // Escape and the click outside hand the focus back to the trigger of the
    // menu; a choice inside closes without taking the focus from the editor.
    const dismiss = () => {
      close();
      containerRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) dismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, close]);

  return containerRef;
}

export interface TableStyleMenuProps {
  editor: Editor;
  disabled?: boolean;
}
