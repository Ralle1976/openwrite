import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileSpreadsheet, FileUp, Library } from 'lucide-react';
import { useI18n } from '../i18n/context';

export interface ImportMenuProps {
  /** Clicks the hidden file field of the top bar. */
  onImportFile: () => void;
  /** Opens the source modal of the mail merge. */
  onOpenMerge: () => void;
  /** Opens the local document library. */
  onOpenLibrary: () => void;
}

/**
 * One import button with the import surfaces behind it: the document file
 * dialog and the source modal of the mail merge — the one new entry of the
 * W2 merge slot, no new top-level bar. `Escape` closes the menu and hands
 * the focus back to the trigger.
 */
export const ImportMenu: React.FC<ImportMenuProps> = ({
  onImportFile,
  onOpenMerge,
  onOpenLibrary,
}) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        containerRef.current?.querySelector<HTMLButtonElement>('.ow-import-trigger')?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const choose = (action: () => void) => {
    setOpen(false);
    // The chosen item unmounts with the menu; the trigger takes the focus
    // first, so a modal that opens from here returns to it on close.
    containerRef.current?.querySelector<HTMLButtonElement>('.ow-import-trigger')?.focus();
    action();
  };

  const items = [
    {
      key: 'file',
      icon: <FileUp size={14} />,
      label: t('topbar.importFile'),
      title: t('topbar.importFileTitle'),
      run: onImportFile,
    },
    {
      key: 'merge',
      icon: <FileSpreadsheet size={14} />,
      label: t('topbar.importMerge'),
      title: t('topbar.importMergeTitle'),
      run: onOpenMerge,
    },
    {
      key: 'library',
      icon: <Library size={14} />,
      label: t('library.open'),
      title: t('library.openTitle'),
      run: onOpenLibrary,
    },
  ];

  return (
    <div className="ow-import" ref={containerRef}>
      <button
        type="button"
        className="ow-btn ow-import-trigger"
        onClick={() => setOpen((value) => !value)}
        title={t('topbar.importMenuTitle')}
        aria-label={t('topbar.importMenuTitle')}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <FileUp size={14} />
        <span>{t('topbar.importMenu')}</span>
        <ChevronDown size={13} />
      </button>

      <div className="ow-export-menu ow-import-menu" role="menu" hidden={!open}>
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            role="menuitem"
            className="ow-export-item"
            title={item.title}
            onClick={() => choose(item.run)}
          >
            {open && item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
