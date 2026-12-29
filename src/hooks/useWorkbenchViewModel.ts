import { useMemo } from 'react';
import type { WorkbenchProps } from '../components/Workbench';
import { collectBandChanges, resolveAllBandChanges, resolveBandChange } from '../core/bandChangeReview';
import type { DocumentTemplate } from '../core/templates';
import { useI18n } from '../i18n/context';
import type { BandEditing } from './useBandEditing';
import type { DocumentSession } from './useDocumentSession';
import type { DocumentPresentation } from './useDocumentPresentation';
import type { MailMerge } from './useMailMerge';
import type { WorkbenchState } from './useWorkbenchState';
import type { WorkbenchView } from './useWorkbenchView';

interface WorkbenchViewModelArgs {
  session: DocumentSession;
  workbenchState: WorkbenchState;
  /** What the columns do — the navigation, the find bar and the margin notes. */
  view: WorkbenchView;
  bandEditing: BandEditing;
  /** What the layout derives from the document. */
  presentation: DocumentPresentation;
  /** The mail merge session; the bar shows while its navigator stands. */
  merge: MailMerge;
  /** Opens a file in the document. */
  importFile: (file: File) => void;
  onSelectTemplate: (template: DocumentTemplate) => void;
}

/**
 * The view model of the three columns: the outline rail, the canvas and the
 * margin notes / track-changes / statistics right rail.
 */
export function useWorkbenchViewModel({
  session,
  workbenchState,
  view,
  bandEditing,
  presentation,
  merge,
  importFile,
  onSelectTemplate,
}: WorkbenchViewModelArgs): WorkbenchProps {
  const { t } = useI18n();
  const bandChanges = useMemo(() => collectBandChanges(session.pageSetup), [session.pageSetup]);

  const docNodes = session.docSnapshot.content ?? [];
  const firstNodeEmpty =
    docNodes.length === 0 ||
    (docNodes.length === 1 &&
      docNodes[0].type === 'paragraph' &&
      (!docNodes[0].content || docNodes[0].content.length === 0));
  const showStarterStrip =
    !workbenchState.starterDismissed &&
    presentation.metrics.words === 0 &&
    firstNodeEmpty &&
    !merge.navigatorOpen;

  return {
    mode: session.mode,
    editor: session.editor,
    title: session.title,
    author: session.author,
    zoom: workbenchState.zoom,
    onFitScaleChange: workbenchState.setFitScale,
    pageSetup: session.pageSetup,
    pageDimensions: presentation.pageDimensions,
    sheetPaddingStyle: presentation.sheetPaddingStyle,
    liveHeader: presentation.liveHeader,
    liveFooter: presentation.liveFooter,
    liveBands: presentation.liveBands,
    canvasRef: view.canvasRef,
    totalPages: presentation.liveTotalPages,
    bandEditing,
    merge,
    previewHtml: presentation.previewHtml,
    previewDoc: presentation.previewedDoc,
    previewPageSetup: presentation.previewPageSetup,
    onCurrentPageChange: workbenchState.setCurrentPreviewPage,
    showStarterStrip,
    onSelectTemplate,
    onOpenTemplates: session.openTemplates,
    onDismissStarter: () => workbenchState.setStarterDismissed(true),
    showOutline: workbenchState.showOutline,
    outline: presentation.outline,
    activeHeadingIndex: workbenchState.activeHeadingIndex,
    onSelectHeading: view.handleSelectHeading,
    showRuler: workbenchState.showRuler,
    onOpenPageSetup: () => session.setActiveModal('pageSetup'),
    onMarginsChange: (left, right) =>
      session.setPageSetup((prev) => ({
        ...prev,
        marginsMm: { ...prev.marginsMm, left, right },
      })),
    showFind: workbenchState.showFind,
    onCloseFind: view.closeFindBar,
    findInitialQuery: workbenchState.findInitialQuery,
    findFocusTick: workbenchState.findFocusTick,
    findFocusTarget: workbenchState.findFocusTarget,
    comments: session.comments,
    commentFilter: workbenchState.commentFilter,
    onCommentFilterChange: workbenchState.setCommentFilter,
    activeCommentId: workbenchState.activeCommentId,
    onSelectComment: view.handleSelectComment,
    onToggleResolveComment: view.handleToggleResolveComment,
    onDeleteComment: view.handleDeleteComment,
    pendingDraft: workbenchState.pendingDraft,
    onStartDraftFromSelection: view.startDraftFromSelection,
    onCancelDraft: () => workbenchState.setPendingDraft(null),
    onSubmitDraft: view.handleSubmitDraft,
    onSubmitReply: view.handleSubmitReply,
    canCommentSelection: workbenchState.canCommentSelection,
    showComments: workbenchState.showComments,
    onCloseComments: () => workbenchState.setShowComments(false),
    showChangesRail: workbenchState.showChangesRail,
    onCloseChangesRail: () => workbenchState.setShowChangesRail(false),
    trackingChanges: session.tracking,
    onTrackingChangesChange: session.setTracking,
    onAuthorChange: session.setAuthor,
    docSnapshot: session.docSnapshot,
    bandChanges,
    onResolveBandChange: (changeId, decision) =>
      session.setPageSetup((prev) => resolveBandChange(prev, changeId, decision)),
    onResolveAllBandChanges: (decision) =>
      session.setPageSetup((prev) => resolveAllBandChanges(prev, decision)),
    showStatsDrawer: workbenchState.showStatsDrawer,
    onCloseStatsDrawer: () => workbenchState.setShowStatsDrawer(false),
    showReferencesRail: workbenchState.showReferencesRail,
    onCloseReferencesRail: () => workbenchState.setShowReferencesRail(false),
    sources: session.sources,
    onSourcesChange: session.setSources,
    onStatusMessage: session.setStatusMessage,
    metrics: presentation.metrics,
    currentPage: session.mode === 'preview' ? workbenchState.currentPreviewPage : 1,
    selectedWords: workbenchState.selectedWords,
    openChangeCount: presentation.openChangeCount,
    openCommentCount: presentation.openCommentCount,
    onImportFile: importFile,
    onImageRejected: () => session.setStatusMessage(t('status.unsupportedImage')),
  };
}
