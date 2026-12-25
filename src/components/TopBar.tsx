import React, { useRef } from 'react';
import {
  BookOpen,
  CircleHelp,
  Database,
  FileDiff,
  FilePlus2,
  PenLine,
  Printer,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useI18n } from '../i18n/context';
import type { EditorMode, PageSize } from '../types/document';
import { ExportMenu } from './ExportMenu';
import { ImportMenu } from './ImportMenu';
import { SuiteTopBar } from './SuiteTopBar';

export interface TopBarProps {
  title: string;
  onTitleChange: (title: string) => void;
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  pageSize?: PageSize;
  onPageSizeChange?: (size: PageSize) => void;
  showOutline: boolean;
  onToggleOutline: () => void;
  showComments?: boolean;
  openCommentCount?: number;
  onToggleComments?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onNewDocument: () => void;
  onImportFile: (file: File) => void;
  /** Opens the source modal of the mail merge. */
  onOpenMerge: () => void;
  /** Opens the local document library. */
  onOpenLibrary: () => void;
  onExportDocx: () => void;
  onExportOdt: () => void;
  onExportHtml: () => void;
  onExportMarkdown: () => void;
  onExportPdf: () => void;
  onExportSidecar: () => void;
  onToggleFind?: () => void;
  onOpenPageSetup?: () => void;
  /** Opens the workflow tips; the dialog leads on to the keyboard shortcuts. */
  onOpenHelp: () => void;
  /** Hands the document to the printer from the quick-access bar and export menu. */
  onPrint: () => void;
  /** Whether the session is kept in this browser (opt-in). */
  keeping: boolean;
  /** Throws the switch of the keeping. */
  onToggleKeeping: (on: boolean) => void;
  /** Opens the question that clears everything the browser holds. */
  onOpenClearAll: () => void;
  /** Track Changes toggle state and quick access in TopBar. */
  trackingChanges?: boolean;
  onToggleTrackingChanges?: () => void;
  pendingChangeCount?: number;
  /** Clean Export flag (strips change-tracking markup on export). */
  cleanExport?: boolean;
  onToggleCleanExport?: (clean: boolean) => void;
}

/**
 * Word-style Quick-Access Title Bar:
 * - Left: Outline pane toggle, brand mark, editable document title
 * - Center/Primary: Mode switcher (Write / Paged Preview) & DE|EN language switcher
 * - Right (<= 9 buttons): Quick Undo/Redo, New, Import, Export, Quick Print, Help, Keep, Clear
 */
export const TopBar: React.FC<TopBarProps> = ({
  title,
  onTitleChange,
  mode,
  onModeChange,
  showOutline,
  onToggleOutline,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onNewDocument,
  onImportFile,
  onOpenMerge,
  onOpenLibrary,
  onExportDocx,
  onExportOdt,
  onExportHtml,
  onExportMarkdown,
  onExportPdf,
  onExportSidecar,
  onOpenHelp,
  onPrint,
  keeping,
  onToggleKeeping,
  onOpenClearAll,
  trackingChanges = false,
  onToggleTrackingChanges,
  pendingChangeCount = 0,
  cleanExport = false,
  onToggleCleanExport,
}) => {
  const { locale, setLocale, t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportFile(file);
      e.target.value = '';
    }
  };

  const localeSwitcher = (
    <div className="ow-locale-switch" role="group" aria-label={t('topbar.localeAriaLabel')}>
      <button
        type="button"
        className={`ow-locale-btn ${locale === 'de' ? 'is-active' : ''}`}
        aria-pressed={locale === 'de'}
        onClick={() => setLocale('de')}
        title="Deutsch"
      >
        {t('topbar.localeDe')}
      </button>
      <button
        type="button"
        className={`ow-locale-btn ${locale === 'en' ? 'is-active' : ''}`}
        aria-pressed={locale === 'en'}
        onClick={() => setLocale('en')}
        title="English"
      >
        {t('topbar.localeEn')}
      </button>
    </div>
  );

  // Nine buttons are the budget of this row: it stays one row at 1280 px
  // (`scripts/egm-rescue-proof.mjs`). Document formatting, layout, review and
  // view controls live in the tabbed ribbon directly below.
  const trailingActions = (
    <>
      <button
        type="button"
        className="ow-btn"
        onClick={onPrint}
        title={t('topbar.quickPrintTitle')}
        aria-label={t('topbar.quickPrintTitle')}
      >
        <Printer size={14} />
      </button>

      <button
        type="button"
        className="ow-btn"
        onClick={onOpenHelp}
        title={t('topbar.helpTitle')}
        aria-label={t('topbar.helpAriaLabel')}
      >
        <CircleHelp size={14} />
      </button>

      <span className="ow-topbar-separator" aria-hidden="true" />

      <button
        type="button"
        className={`ow-btn ow-btn-keep${keeping ? ' is-active' : ''}`}
        onClick={() => onToggleKeeping(!keeping)}
        title={keeping ? t('topbar.keepOnTitle') : t('topbar.keepOffTitle')}
        aria-pressed={keeping}
        aria-label={keeping ? t('topbar.keepOnTitle') : t('topbar.keepOffTitle')}
      >
        <Database size={14} />
        <span>{keeping ? t('topbar.keepOnLabel') : t('topbar.keepOffLabel')}</span>
      </button>

      <button
        type="button"
        className="ow-btn ow-btn-danger-subtle ow-clear-all"
        onClick={onOpenClearAll}
        title={t('topbar.clearAllTitle')}
        aria-label={t('topbar.clearAllTitle')}
      >
        <Trash2 size={14} />
        <span>{t('topbar.clearAll')}</span>
      </button>
    </>
  );

  const primaryAccessory = onToggleTrackingChanges ? (
    <button
      type="button"
      className={`ow-segmented-btn ow-topbar-track-btn${trackingChanges ? ' is-active' : ''}`}
      aria-pressed={trackingChanges}
      onClick={onToggleTrackingChanges}
      title={trackingChanges ? t('toolbar.stopTracking') : t('toolbar.trackChanges')}
      aria-label={trackingChanges ? t('toolbar.stopTracking') : t('toolbar.trackChanges')}
    >
      <FileDiff size={13} />
      <span className="ow-topbar-track-label">{t('topbar.trackLabel')}</span>
      {pendingChangeCount > 0 && (
        <span className="ow-topbar-track-count">{pendingChangeCount}</span>
      )}
    </button>
  ) : undefined;

  return (
    <SuiteTopBar<EditorMode>
      brandMark="W"
      brandName="OpenWrite"
      title={title}
      onTitleChange={onTitleChange}
      titlePlaceholder={t('topbar.titlePlaceholder')}
      titleAriaLabel={t('topbar.titleAriaLabel')}
      showSidebar={showOutline}
      onToggleSidebar={onToggleOutline}
      sidebarToggleTitle={t('topbar.toggleOutline')}
      modes={[
        { id: 'write', label: t('topbar.modeWrite'), icon: <PenLine size={13} /> },
        { id: 'preview', label: t('topbar.modePreview'), icon: <BookOpen size={13} /> },
      ]}
      activeMode={mode}
      onModeChange={onModeChange}
      modeGroupAriaLabel={t('topbar.modeGroupAriaLabel')}
      primaryAccessory={primaryAccessory}
      trailingActions={trailingActions}
      localeSwitcher={localeSwitcher}
    >
      <button
        type="button"
        className="ow-btn"
        disabled={!onUndo || !canUndo}
        onClick={onUndo}
        title={t('toolbar.undo')}
        aria-label={t('toolbar.undo')}
      >
        <Undo2 size={14} />
      </button>

      <button
        type="button"
        className="ow-btn"
        disabled={!onRedo || !canRedo}
        onClick={onRedo}
        title={t('toolbar.redo')}
        aria-label={t('toolbar.redo')}
      >
        <Redo2 size={14} />
      </button>

      <span className="ow-topbar-separator" aria-hidden="true" />

      <button
        type="button"
        className="ow-btn"
        onClick={onNewDocument}
        title={t('topbar.newTitle')}
        aria-label={t('topbar.newTitle')}
      >
        <FilePlus2 size={14} />
        <span>{t('topbar.new')}</span>
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept=".docx,.odt,.md,.markdown,.txt,.html,.htm,.json,.owrite"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
      <ImportMenu
        onImportFile={() => fileInputRef.current?.click()}
        onOpenMerge={onOpenMerge}
        onOpenLibrary={onOpenLibrary}
      />

      <ExportMenu
        onExportDocx={onExportDocx}
        onExportOdt={onExportOdt}
        onExportHtml={onExportHtml}
        onExportMarkdown={onExportMarkdown}
        onExportPdf={onExportPdf}
        onExportSidecar={onExportSidecar}
        onPrint={onPrint}
        cleanExport={cleanExport}
        onToggleCleanExport={onToggleCleanExport}
      />
    </SuiteTopBar>
  );
};
