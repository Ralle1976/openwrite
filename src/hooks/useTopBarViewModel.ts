import type { TopBarProps } from '../components/TopBar';
import type { DocumentIO } from './useDocumentIO';
import type { DocumentPresentation } from './useDocumentPresentation';
import type { DocumentSession } from './useDocumentSession';
import type { WorkbenchState } from './useWorkbenchState';

interface TopBarViewModelArgs {
  session: DocumentSession;
  workbenchState: WorkbenchState;
  presentation: DocumentPresentation;
  /** The commands that cross the file boundary. */
  io: DocumentIO;
}

/**
 * The view model of the quick-access title bar: title, mode, quick undo/redo,
 * track-changes toggle, document creation, import/export, print, help, and
 * privacy controls.
 */
export function useTopBarViewModel({
  session,
  workbenchState,
  presentation,
  io,
}: TopBarViewModelArgs): TopBarProps {
  const { showOutline, setShowOutline } = workbenchState;
  const editingEnabled = session.editingReleased && session.mode === 'write';
  const canUndo = Boolean(editingEnabled && session.editor?.can().undo());
  const canRedo = Boolean(editingEnabled && session.editor?.can().redo());

  return {
    title: session.title,
    onTitleChange: session.setTitle,
    mode: session.mode,
    onModeChange: session.setMode,
    showOutline,
    onToggleOutline: () => setShowOutline((v) => !v),
    canUndo,
    canRedo,
    onUndo: () => session.editor?.chain().focus().undo().run(),
    onRedo: () => session.editor?.chain().focus().redo().run(),
    onNewDocument: session.openTemplates,
    onImportFile: io.handleImportFile,
    onOpenMerge: () => session.setActiveModal('merge'),
    onOpenLibrary: () => session.setActiveModal('library'),
    onExportDocx: io.handleExportDocx,
    onExportOdt: io.handleExportOdt,
    onExportHtml: io.handleExportHtml,
    onExportMarkdown: io.handleExportMarkdown,
    onExportPdf: io.handleExportPdf,
    onExportSidecar: io.handleExportSidecar,
    onOpenHelp: () => session.setActiveModal('help'),
    onPrint: io.handlePrint,
    keeping: session.keeping,
    onToggleKeeping: session.toggleKeeping,
    onOpenClearAll: session.openClearAll,
    trackingChanges: session.tracking,
    onToggleTrackingChanges: session.toggleTrackingChanges,
    pendingChangeCount: presentation.openChangeCount,
    cleanExport: workbenchState.cleanExport,
    onToggleCleanExport: workbenchState.setCleanExport,
  };
}
