import React, { useCallback, useEffect } from 'react';

import { AppModals } from './components/AppModals';
import { AppNotices } from './components/AppNotices';
import { Ribbon } from './components/Ribbon';
import { StatusBar } from './components/StatusBar';
import { TableContextBar } from './components/TableContextBar';
import { TopBar } from './components/TopBar';
import { Workbench } from './components/Workbench';
import { dispatchSuiteCommand } from './core/commands';
import { IMPORT_ACCEPT } from './core/documentImport';
import { useBandEditing } from './hooks/useBandEditing';
import { useDocumentIO } from './hooks/useDocumentIO';
import { useDocumentLibrary } from './hooks/useDocumentLibrary';
import { useDocumentPresentation } from './hooks/useDocumentPresentation';
import { useDocumentSession } from './hooks/useDocumentSession';
import { useEditorBarsViewModel } from './hooks/useEditorBarsViewModel';
import { useMailMerge } from './hooks/useMailMerge';
import { useProofing } from './hooks/useProofing';
import { useShellViewModel } from './hooks/useShellViewModel';
import { useSuiteCommands } from './hooks/useSuiteCommands';
import { useTopBarViewModel } from './hooks/useTopBarViewModel';
import { useWorkbenchState } from './hooks/useWorkbenchState';
import { useWorkbenchView } from './hooks/useWorkbenchView';
import { useWorkbenchViewModel } from './hooks/useWorkbenchViewModel';

/**
 * The composition root of OpenWrite.
 *
 * It owns no state of its own: the session of the document, the three columns
 * of the workbench and the chrome around them are assembled by their hooks,
 * and this file only wires them together.
 */
export const App: React.FC = () => {
  const workbenchState = useWorkbenchState();
  const session = useDocumentSession(workbenchState);

  // The proofing marks the document and keeps the language of the check. It
  // comes after the session, because the session rebuilds the state of the
  // editor and the plugin has to be told about the ignored words again.
  const proofing = useProofing({
    editor: session.editor,
    docSnapshot: session.docSnapshot,
    sessionReady: session.editingReleased,
    keeping: session.keeping,
    setStatusMessage: session.setStatusMessage,
  });

  const view = useWorkbenchView({
    editor: session.editor,
    mode: session.mode,
    docSnapshot: session.docSnapshot,
    comments: session.comments,
    setComments: session.setComments,
    setStatusMessage: session.setStatusMessage,
    setMode: session.setMode,
    state: workbenchState,
  });

  // The running header and the running footer are edited on the page itself;
  // one slot owns the open band for the whole app.
  const bandEditing = useBandEditing({
    editor: session.editor,
    editingReleased: session.editingReleased,
    mode: session.mode,
    pageSetup: session.pageSetup,
    setPageSetup: session.setPageSetup,
    tracking: session.tracking,
    author: session.author,
  });

  // The mail merge session rides the navigator: while it stands, the preview
  // and the metrics describe the projected record and the template stays.
  const merge = useMailMerge({
    title: session.title,
    comments: session.comments,
    sources: session.sources,
    pageSetup: session.pageSetup,
    author: session.author,
    docSnapshot: session.docSnapshot,
    cleanExport: workbenchState.cleanExport,
    insertAtCaret: (text: string) => {
      if (bandEditing.openBand) {
        bandEditing.insertTextAtCaret(text);
      } else {
        session.editor?.chain().focus().insertContent({ type: 'text', text }).run();
      }
    },
    setStatusMessage: session.setStatusMessage,
    // The record navigator and the find bar share the place above the sheet.
    onNavigatorOpen: view.closeFindBar,
  });

  // The bar that opens closes the other: the two never stand at once.
  const openFindBar = useCallback(
    (target: 'find' | 'replace' = 'find') => {
      merge.closeNavigator();
      view.openFindBar(target);
    },
    [merge.closeNavigator, view.openFindBar],
  );

  const previewRecord = merge.navigatorOpen && merge.previewActive ? merge.projectedDoc : null;
  const previewRecordBands =
    merge.navigatorOpen && merge.previewActive ? merge.projectedPageSetup : null;

  const presentation = useDocumentPresentation({
    docSnapshot: session.docSnapshot,
    editor: session.editor,
    title: session.title,
    pageSetup: session.pageSetup,
    comments: session.comments,
    author: session.author,
    previewDoc: previewRecord,
    previewPageSetup: previewRecordBands,
  });

  const io = useDocumentIO({
    editor: session.editor,
    title: session.title,
    comments: session.comments,
    sources: session.sources,
    pageSetup: session.pageSetup,
    author: session.author,
    tracking: session.tracking,
    cleanExport: workbenchState.cleanExport,
    setTitle: session.setTitle,
    setComments: session.setComments,
    setSources: session.setSources,
    setPageSetup: session.setPageSetup,
    setTracking: session.setTracking,
    setAuthor: session.setAuthor,
    setPendingDraft: workbenchState.setPendingDraft,
    setActiveCommentId: workbenchState.setActiveCommentId,
    setDocSnapshot: session.setDocSnapshot,
    setActiveModal: session.setActiveModal,
    setStatusMessage: session.setStatusMessage,
    onOpenChangesRail: () => {
      if (typeof window === 'undefined' || window.innerWidth > 900) {
        workbenchState.setShowChangesRail(true);
      }
    },
    onApplySampleMergeCsv: (csv) => {
      merge.loadSourceText(csv, 'csv', true);
    },
  });

  // The library stands beside the session: it reads the open document to
  // store it and fills the editor when an entry opens. It mounts after the
  // io hook, because a bundle import answers through the same status line.
  const library = useDocumentLibrary({
    editor: session.editor,
    docSnapshot: session.docSnapshot,
    title: session.title,
    comments: session.comments,
    sources: session.sources,
    pageSetup: session.pageSetup,
    wordCount: presentation.metrics.words,
    keeping: session.keeping,
    setTitle: session.setTitle,
    setComments: session.setComments,
    setSources: session.setSources,
    setPageSetup: session.setPageSetup,
    setDocSnapshot: session.setDocSnapshot,
    setPendingDraft: workbenchState.setPendingDraft,
    setActiveCommentId: workbenchState.setActiveCommentId,
    setActiveModal: session.setActiveModal,
    setStatusMessage: session.setStatusMessage,
  });

  const suiteCommands = useSuiteCommands({
    editor: session.editor,
    mode: session.mode,
    activeModal: session.activeModal,
    showFind: workbenchState.showFind,
    docStore: session.docStore,
    isSessionHydrated: session.isSessionHydrated,
    paletteImportInputRef: session.paletteImportInputRef,
    setActiveModal: session.setActiveModal,
    setMode: session.setMode,
    setShowOutline: workbenchState.setShowOutline,
    setShowComments: workbenchState.setShowComments,
    setShowChangesRail: workbenchState.setShowChangesRail,
    setShowReferencesRail: workbenchState.setShowReferencesRail,
    setShowStatsDrawer: workbenchState.setShowStatsDrawer,
    setShowFind: workbenchState.setShowFind,
    setStatusMessage: session.setStatusMessage,
    toggleTrackingChanges: session.toggleTrackingChanges,
    openFindBar,
    mergeNavigatorOpen: merge.navigatorOpen,
    closeMergeNavigator: merge.closeNavigator,
    startDraftFromSelection: view.startDraftFromSelection,
    openLibrary: library.openLibrary,
    handleNewDocument: session.openTemplates,
    handleExportDocx: io.handleExportDocx,
    handleExportOdt: io.handleExportOdt,
    handleExportMarkdown: io.handleExportMarkdown,
    handleExportHtml: io.handleExportHtml,
    handleExportSidecar: io.handleExportSidecar,
    handleExportPdf: io.handleExportPdf,
    handlePrint: io.handlePrint,
    pageSetup: session.pageSetup,
    openBandAt: bandEditing.openBandAt,
    openProofing: () => {
      workbenchState.setActiveRibbonTab('review');
      workbenchState.setRibbonCollapsed(false);
      proofing.openPanel();
    },
  });

  // The shortcut of the suite belongs to the app, not to a single command.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      dispatchSuiteCommand(e, suiteCommands);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [suiteCommands]);

  const workbench = useWorkbenchViewModel({
    session,
    workbenchState,
    view,
    bandEditing,
    presentation,
    merge,
    importFile: io.handleImportFile,
    onSelectTemplate: io.handleApplyTemplate,
  });
  const topBar = useTopBarViewModel({ session, workbenchState, presentation, io });
  const bars = useEditorBarsViewModel({
    session,
    workbenchState,
    view,
    proofing,
    presentation,
    bandEditing,
    openFindBar,
  });
  const shell = useShellViewModel({
    session,
    workbenchState,
    presentation,
    proofing,
    suiteCommands,
    merge,
    library,
    io,
  });

  return (
    <div className={`ow-shell${bandEditing.openBand ? ' ow-band-editing' : ''}`}>
      <input
        ref={session.paletteImportInputRef}
        type="file"
        accept={IMPORT_ACCEPT}
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            void io.handleImportFile(file);
            e.target.value = '';
          }
        }}
      />

      <TopBar {...topBar} />

      <Ribbon {...bars.ribbon} />

      <TableContextBar {...bars.tableContextBar} />

      <AppNotices {...shell.notices} />

      <Workbench {...workbench} />

      <StatusBar {...shell.statusBar} />

      <AppModals {...shell.modals} />
    </div>
  );
};
