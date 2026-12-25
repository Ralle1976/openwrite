import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileCode2, FileDown, FileText, FileType2, Printer, Sheet } from 'lucide-react';
import { useI18n } from '../i18n/context';

interface ExportMenuProps {
  onExportDocx: () => void;
  onExportOdt: () => void;
  onExportHtml: () => void;
  onExportMarkdown: () => void;
  onExportPdf: () => void;
  onExportSidecar: () => void;
  /** Hands the document to the printer — the paper output of the suite. */
  onPrint: () => void;
  /** When true, exported DOCX/ODT/HTML strip change-tracking markup. */
  cleanExport?: boolean;
  onToggleCleanExport?: (clean: boolean) => void;
}

/**
 * One export button with the formats and the print behind it.
 *
 * The five separate export buttons filled the whole action row of the top bar
 * and pushed the document title into a row of its own. The formats now live in
 * a menu that is opened with the button and closed with `Escape`, a click
 * outside or the choice of a format. The print hands the document over the same
 * way and stands at the end of the list: with a button of its own in the top
 * bar the row no longer fitted next to the title.
 */
export const ExportMenu: React.FC<ExportMenuProps> = ({
  onExportDocx,
  onExportOdt,
  onExportHtml,
  onExportMarkdown,
  onExportPdf,
  onExportSidecar,
  onPrint,
  cleanExport = false,
  onToggleCleanExport,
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
        containerRef.current?.querySelector<HTMLButtonElement>('.ow-export-trigger')?.focus();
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
    // The chosen item goes into the closed menu: the button takes the focus
    // first, so the keyboard does not land on the body of the page.
    containerRef.current?.querySelector<HTMLButtonElement>('.ow-export-trigger')?.focus();
    action();
  };

  const items = [
    {
      key: 'docx',
      icon: <FileType2 size={14} />,
      label: t('topbar.exportDocx'),
      title: t('topbar.exportDocxTitle'),
      run: onExportDocx,
    },
    {
      key: 'pdf',
      icon: <FileText size={14} />,
      label: t('topbar.exportPdf'),
      title: t('topbar.exportPdfTitle'),
      run: onExportPdf,
    },
    {
      key: 'odt',
      icon: <Sheet size={14} />,
      label: t('topbar.exportOdt'),
      title: t('topbar.exportOdtTitle'),
      run: onExportOdt,
    },
    {
      key: 'html',
      icon: <FileCode2 size={14} />,
      label: t('topbar.exportHtml'),
      title: t('topbar.exportHtmlTitle'),
      run: onExportHtml,
    },
    {
      key: 'markdown',
      icon: <FileDown size={14} />,
      label: t('topbar.exportMarkdown'),
      title: t('topbar.exportMarkdownTitle'),
      run: onExportMarkdown,
    },
    {
      key: 'json',
      icon: <FileCode2 size={14} />,
      label: t('topbar.exportSidecar'),
      title: t('topbar.exportSidecarTitle'),
      run: onExportSidecar,
    },
    {
      key: 'print',
      icon: <Printer size={14} />,
      label: t('topbar.print'),
      title: t('topbar.printTitle'),
      run: onPrint,
    },
  ];

  return (
    <div className="ow-export" ref={containerRef}>
      <button
        type="button"
        className="ow-btn ow-btn-primary ow-export-trigger"
        onClick={() => setOpen((value) => !value)}
        title={t('topbar.exportMenuTitle')}
        aria-label={t('topbar.exportMenuTitle')}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <FileDown size={14} />
        <span>{t('topbar.exportMenu')}</span>
        <ChevronDown size={13} />
      </button>

      {/* The formats stay in the document even while the menu is closed, so the
          button that writes the file can be found and checked at any time. */}
      <div className="ow-export-menu" role="menu" hidden={!open}>
        {onToggleCleanExport && (
          <label className="ow-export-clean-toggle" title={t('export.cleanExportTitle')}>
            <input
              type="checkbox"
              checked={cleanExport}
              onChange={(e) => onToggleCleanExport(e.target.checked)}
            />
            <span>{t('export.cleanExportLabel')}</span>
          </label>
        )}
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
