import { useMemo } from 'react';
import type { RibbonProps } from '../components/Ribbon';
import type { TableContextBarProps } from '../components/TableContextBar';
import {
  collectBandChanges,
  resolveAllBandChanges,
  resolveBandChange,
} from '../core/bandChangeReview';
import { BASE_PAGE_DIMENSIONS, normalizePageSetup } from '../core/pageSetup';
import type { BandEditing } from './useBandEditing';
import { useI18n } from '../i18n/context';
import type { DocumentPresentation } from './useDocumentPresentation';
import type { DocumentSession } from './useDocumentSession';
import type { ProofingController } from './useProofing';
import type { WorkbenchState } from './useWorkbenchState';
import type { WorkbenchView } from './useWorkbenchView';

interface EditorBarsViewModelArgs {
  session: DocumentSession;
  workbenchState: WorkbenchState;
  view: WorkbenchView;
  proofing: ProofingController;
  presentation: DocumentPresentation;
  bandEditing: BandEditing;
  openFindBar: (target: 'find' | 'replace') => void;
}

/** The desktop ribbon and the floating table context bar. */
export interface EditorBarsViewModel {
  ribbon: RibbonProps;
  tableContextBar: TableContextBarProps;
}

/**
 * The view model of the tabbed ribbon and the floating table bar.
 */
export function useEditorBarsViewModel({
  session,
  workbenchState,
  view,
  proofing,
  presentation,
  bandEditing,
  openFindBar,
}: EditorBarsViewModelArgs): EditorBarsViewModel {
  const { t } = useI18n();
  const disabled = !session.editingReleased;

  const setup = normalizePageSetup(session.pageSetup);
  const paper = BASE_PAGE_DIMENSIONS[setup.pageSize];
  const pageWidthMm = setup.orientation === 'landscape' ? paper.heightMm : paper.widthMm;
  const textWidthMm = Math.round((pageWidthMm - setup.marginsMm.left - setup.marginsMm.right) * 10) / 10;

  const bandChanges = useMemo(() => collectBandChanges(session.pageSetup), [session.pageSetup]);

  return {
    ribbon: {
      editor: session.editor,
      disabled,
      mode: session.mode,
      onModeChange: session.setMode,
      activeTab: workbenchState.activeRibbonTab,
      onTabChange: workbenchState.setActiveRibbonTab,
      collapsed: workbenchState.ribbonCollapsed,
      onToggleCollapse: () => workbenchState.setRibbonCollapsed((prev) => !prev),
      onToggleFind: () =>
        workbenchState.showFind ? workbenchState.setShowFind(false) : openFindBar('find'),
      onInvalidLink: () => session.setStatusMessage(t('status.unsafeLink')),
      onNewDocument: session.openTemplates,
      onOpenMerge: () => session.setActiveModal('merge'),
      onOpenLibrary: () => session.setActiveModal('library'),
      onOpenPageSetup: () => session.setActiveModal('pageSetup'),
      onOpenCompare: () => session.setActiveModal('compare'),
      onOpenEquation: () => session.setActiveModal('equation'),
      onOpenGoTo: () => session.setActiveModal('goto'),
      onOpenSymbols: () => session.setActiveModal('symbols'),
      onOpenSignature: () => {
        const sbStorage = (session.editor?.storage as { signatureBlock?: { editingTarget?: unknown } } | undefined)
          ?.signatureBlock;
        if (sbStorage) sbStorage.editingTarget = null;
        session.setActiveModal('signature');
      },
      onEditHeader: () =>
        bandEditing.openBandAt({
          band: 'header',
          side: 'left',
          page: session.mode === 'preview' ? 1 : undefined,
        }),
      onEditFooter: () =>
        bandEditing.openBandAt({
          band: 'footer',
          side: 'left',
          page: session.mode === 'preview' ? 1 : undefined,
        }),
      pageSetup: session.pageSetup,
      onPageSetupChange: session.setPageSetup,
      proofing,
      canAddComment: workbenchState.canCommentSelection,
      onAddComment: view.startDraftFromSelection,
      showComments: workbenchState.showComments,
      openCommentCount: presentation.openCommentCount,
      onToggleComments: () => workbenchState.setShowComments((v) => !v),
      showChangesRail: workbenchState.showChangesRail,
      openChangeCount: presentation.openChangeCount,
      onToggleChangesRail: () => workbenchState.setShowChangesRail((v) => !v),
      showStatsDrawer: workbenchState.showStatsDrawer,
      onToggleStatsDrawer: () => workbenchState.setShowStatsDrawer((v) => !v),
      showReferencesRail: workbenchState.showReferencesRail,
      onToggleReferencesRail: () => workbenchState.setShowReferencesRail((v) => !v),
      showOutline: workbenchState.showOutline,
      onToggleOutline: () => workbenchState.setShowOutline((v) => !v),
      showRuler: workbenchState.showRuler,
      onToggleRuler: () => workbenchState.setShowRuler((v) => !v),
      zoom: workbenchState.zoom,
      onZoomChange: workbenchState.setZoom,
      trackingChanges: session.tracking,
      onTrackingChangesChange: session.setTracking,
      author: session.author,
      onAuthorChange: session.setAuthor,
      docSnapshot: session.docSnapshot,
      bandChanges,
      onResolveBandChange: (changeId, decision) =>
        session.setPageSetup((prev) => resolveBandChange(prev, changeId, decision)),
      onResolveAllBandChanges: (decision) =>
        session.setPageSetup((prev) => resolveAllBandChanges(prev, decision)),
      onStatusMessage: session.setStatusMessage,
      textWidthMm,
    },
    tableContextBar: {
      editor: session.editor,
      disabled,
      textWidthMm,
    },
  };
}
