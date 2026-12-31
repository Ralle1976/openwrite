import { diffToTrackedChanges } from '../core/docCompare';
import type { AppModalsProps } from '../components/AppModals';
import type { AppNoticesProps } from '../components/AppNotices';
import type { StatusBarProps } from '../components/StatusBar';
import type { SuiteCommand } from '../core/commands';
import type { DocumentIO } from './useDocumentIO';
import type { UseDocumentLibrary } from './useDocumentLibrary';
import type { DocumentSession } from './useDocumentSession';
import type { DocumentPresentation } from './useDocumentPresentation';
import type { MailMerge } from './useMailMerge';
import type { ProofingController } from './useProofing';
import type { WorkbenchState } from './useWorkbenchState';

interface ShellViewModelArgs {
  session: DocumentSession;
  workbenchState: WorkbenchState;
  presentation: DocumentPresentation;
  proofing: ProofingController;
  /** The commands of the suite; the shortcut dialog lists them. */
  suiteCommands: SuiteCommand[];
  /** The mail merge session; the source modal works on it. */
  merge: MailMerge;
  /** The local document library; its modal lists and stores the entries. */
  library: UseDocumentLibrary;
  io: DocumentIO;
}

/** The chrome around the workbench: the status bar, the notices and the modal. */
export interface ShellViewModel {
  statusBar: StatusBarProps;
  notices: AppNoticesProps;
  modals: AppModalsProps;
}

/**
 * The view model of the shell around the three columns: the status bar at the
 * bottom, the notices above the workbench and the one modal that may be open.
 */
export function useShellViewModel({
  session,
  workbenchState,
  presentation,
  proofing,
  suiteCommands,
  merge,
  library,
  io,
}: ShellViewModelArgs): ShellViewModel {
  const { dismissImportNotice } = io;

  return {
    statusBar: {
      metrics: presentation.metrics,
      mode: session.mode,
      onModeChange: session.setMode,
      totalPages: presentation.liveTotalPages,
      currentPage: session.mode === 'preview' ? workbenchState.currentPreviewPage : 1,
      selectedWords: workbenchState.selectedWords,
      proofingIssuesCount: proofing.issues.length,
      proofingLanguage: proofing.language,
      proofingIssues: proofing.issues,
      onApplyProofFix: proofing.applyFix,
      onIgnoreProofIssue: proofing.ignore,
      onJumpToProofIssue: (issue) => {
        session.setMode('write');
        session.editor?.chain().focus().setTextSelection({ from: issue.from, to: issue.to }).run();
      },
      onOpenProofing: () => {
        workbenchState.setActiveRibbonTab('review');
        workbenchState.setRibbonCollapsed(false);
        proofing.openPanel();
      },
      statsOpen: workbenchState.showStatsDrawer,
      onToggleStats: () => workbenchState.setShowStatsDrawer((v) => !v),
      zoom: workbenchState.zoom,
      fitScale: session.mode === 'write' ? workbenchState.fitScale : 1,
      onZoomChange: workbenchState.setZoom,
      statusMessage: session.statusMessage,
    },
    notices: {
      unreadable: session.unreadable,
      importNotice: io.importNotice,
      title: session.title,
      comments: session.comments,
      pageSetup: session.pageSetup,
      onDismissUnreadable: () => session.setUnreadable(null),
      onDismissImport: dismissImportNotice,
      onOpenPageSetup: () => {
        dismissImportNotice();
        session.setActiveModal('pageSetup');
      },
    },
    modals: {
      activeModal: session.activeModal,
      editor: session.editor,
      docSnapshot: session.docSnapshot,
      author: session.author,
      pageSetup: session.pageSetup,
      onPageSetupChange: session.setPageSetup,
      commands: suiteCommands,
      merge,
      library,
      onSelectTemplate: io.handleApplyTemplate,
      onInsertCompareTrackedChanges: (diff) => {
        if (!session.editor) return;
        diffToTrackedChanges(diff, session.editor, session.author || 'Reviewer');
      },
      onClose: () => session.setActiveModal(null),
      onRestartTour: session.restartTour,
      onOpenShortcuts: () => session.setActiveModal('shortcuts'),
      onOpenTemplates: session.openTemplates,
      // Clear All reaches what stands beside the session in memory too — the
      // library, the words of the proofing and the records of the mail merge —
      // so nothing of the cleared session can be opened or written back in
      // this tab. The resets are silent: the status keeps what the click says.
      onConfirmClearAll: () => {
        session.clearEverything();
        library.forgetLibrary();
        proofing.resetAll();
        merge.clearSource();
        dismissImportNotice();
      },
    },
  };
}
