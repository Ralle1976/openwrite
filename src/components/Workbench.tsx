import React, { type RefObject } from 'react';
import type { Editor } from '@tiptap/react';
import { BandContextRow } from './BandContextRow';
import { acceptFileDrag, dropFile } from './canvasDrop';
import { bandVariantOf } from '../core/headerFooterEditing';
import type { BandChange } from '../core/bandChangeReview';
import type { DocumentTemplate } from '../core/templates';
import { ChangesRail } from './ChangesRail';
import { CommentsRail, type PendingCommentDraft } from './CommentsRail';
import { EmptySheetStarter } from './EmptySheetStarter';
import { FindReplaceBar } from './FindReplaceBar';
import { MergeBar } from './MergeBar';
import { OutlineRail } from './OutlineRail';
import { PagedPreview } from './PagedPreview';
import { ReferencesRail } from './ReferencesRail';
import { StatsDrawer } from './StatsDrawer';
import { WriteSheet } from './WriteSheet';
import type { EffectivePageDimensions } from '../core/pageSetup';
import type { BandEditing } from '../hooks/useBandEditing';
import type { MailMerge } from '../hooks/useMailMerge';
import type {
  CommentFilter,
  DocumentComment,
  DocumentMetrics,
  DocumentSource,
  EditorMode,
  HeaderFooterConfig,
  OutlineItem,
  PageSetup,
  TipTapNode,
} from '../types/document';

export interface WorkbenchProps {
  mode: EditorMode;
  editor: Editor | null;
  title: string;
  /** The author of the change-tracking session, which the `{author}` token of a band shows. */
  author: string;
  zoom: number;
  onFitScaleChange?: (fitScale: number) => void;
  pageSetup: PageSetup;
  pageDimensions: EffectivePageDimensions;
  sheetPaddingStyle: string;
  liveHeader: { left: string; right: string } | null;
  liveFooter: { left: string; right: string } | null;
  /** The bands the sheet shows: the bands of the first page. */
  liveBands: { header: HeaderFooterConfig; footer: HeaderFooterConfig };
  canvasRef: RefObject<HTMLDivElement | null>;
  /** How many pages the paged preview derives from the document. */
  totalPages: number;
  /** The one band slot of the app; the bands are edited on the page. */
  bandEditing: BandEditing;
  /** The mail merge session; the bar shows while its navigator stands. */
  merge: MailMerge;
  /** The html the paged preview draws: the projected record when one stands. */
  previewHtml: string;
  /** The projected AST of the document (for TOC page resolution in preview). */
  previewDoc?: TipTapNode;
  /** The bands of that projection; without one the template's bands show. */
  previewPageSetup: PageSetup;
  onCurrentPageChange?: (pageNumber: number) => void;

  /** Empty-sheet quick-start strip props. */
  showStarterStrip?: boolean;
  onSelectTemplate?: (template: DocumentTemplate) => void;
  onOpenTemplates?: () => void;
  onDismissStarter?: () => void;

  showOutline: boolean;
  outline: OutlineItem[];
  activeHeadingIndex: number;
  onSelectHeading: (index: number) => void;
  showRuler?: boolean;
  onOpenPageSetup?: () => void;
  onMarginsChange?: (leftMm: number, rightMm: number) => void;

  showFind: boolean;
  onCloseFind: () => void;
  findInitialQuery: string;
  findFocusTick: number;
  findFocusTarget: 'find' | 'replace';

  comments: DocumentComment[];
  commentFilter: CommentFilter;
  onCommentFilterChange: (filter: CommentFilter) => void;
  activeCommentId: string | null;
  onSelectComment: (commentId: string) => void;
  onToggleResolveComment: (commentId: string) => void;
  onDeleteComment: (commentId: string) => void;
  pendingDraft: PendingCommentDraft | null;
  onStartDraftFromSelection: () => void;
  onCancelDraft: () => void;
  onSubmitDraft: (author: string, text: string) => void;
  /** The answer of a thread: hands parent id, author and text of the reply. */
  onSubmitReply: (parentId: string, author: string, text: string) => void;
  canCommentSelection: boolean;
  showComments: boolean;
  onCloseComments: () => void;

  showChangesRail?: boolean;
  onCloseChangesRail?: () => void;
  trackingChanges?: boolean;
  onTrackingChangesChange?: (tracking: boolean) => void;
  onAuthorChange?: (author: string) => void;
  docSnapshot?: TipTapNode;
  bandChanges?: BandChange[];
  onResolveBandChange?: (changeId: string, decision: 'accept' | 'reject') => void;
  onResolveAllBandChanges?: (decision: 'accept' | 'reject') => void;

  showStatsDrawer?: boolean;
  onCloseStatsDrawer?: () => void;
  showReferencesRail?: boolean;
  onCloseReferencesRail?: () => void;
  sources?: DocumentSource[];
  onSourcesChange?: React.Dispatch<React.SetStateAction<DocumentSource[]>>;
  onStatusMessage?: (message: string) => void;
  metrics?: DocumentMetrics;
  currentPage?: number;
  selectedWords?: number;
  openChangeCount?: number;
  openCommentCount?: number;

  onImportFile: (file: File) => void;
  onImageRejected?: () => void;
}

/**
 * The three columns of the workbench: the outline rail, the canvas and the
 * margin notes rail.
 */
export const Workbench: React.FC<WorkbenchProps> = ({
  mode,
  editor,
  title,
  author,
  zoom,
  onFitScaleChange,
  pageSetup,
  pageDimensions,
  sheetPaddingStyle,
  liveHeader,
  liveFooter,
  liveBands,
  canvasRef,
  totalPages,
  bandEditing,
  merge,
  previewHtml,
  previewDoc,
  previewPageSetup,
  onCurrentPageChange,
  showStarterStrip = false,
  onSelectTemplate,
  onOpenTemplates,
  onDismissStarter,
  showOutline,
  outline,
  activeHeadingIndex,
  onSelectHeading,
  showRuler = true,
  onOpenPageSetup,
  onMarginsChange,
  showFind,
  onCloseFind,
  findInitialQuery,
  findFocusTick,
  findFocusTarget,
  comments,
  commentFilter,
  onCommentFilterChange,
  activeCommentId,
  onSelectComment,
  onToggleResolveComment,
  onDeleteComment,
  pendingDraft,
  onStartDraftFromSelection,
  onCancelDraft,
  onSubmitDraft,
  onSubmitReply,
  canCommentSelection,
  showComments,
  onCloseComments,
  showChangesRail = false,
  onCloseChangesRail,
  trackingChanges = false,
  onTrackingChangesChange,
  onAuthorChange,
  docSnapshot,
  bandChanges = [],
  onResolveBandChange,
  onResolveAllBandChanges,
  showStatsDrawer = false,
  onCloseStatsDrawer,
  showReferencesRail = false,
  onCloseReferencesRail,
  sources = [],
  onSourcesChange,
  onStatusMessage,
  metrics,
  currentPage = 1,
  selectedWords = 0,
  openChangeCount = 0,
  openCommentCount = 0,
  onImportFile,
  onImageRejected,
}) => (
    <div className="ow-workbench">
      {showOutline && (
        <OutlineRail
          items={outline}
          activeHeadingIndex={activeHeadingIndex}
          onSelectHeading={onSelectHeading}
        />
      )}

      <main
        className={`ow-canvas-scroll${bandEditing.openBand ? ' has-open-band' : ''}`}
        ref={canvasRef}
        onDragOver={acceptFileDrag}
        onDrop={(e) => dropFile(e, editor, onImportFile, onImageRejected)}
      >
        {bandEditing.openBand && (
          <BandContextRow
            band={bandEditing.openBand.band}
            variant={bandVariantOf(bandEditing.openBand)}
            page={bandEditing.openBand.page ?? 1}
            totalPages={totalPages}
            title={title}
            author={author}
            pageSetup={pageSetup}
            onInsertToken={bandEditing.insertTokenAtCaret}
            onDone={bandEditing.closeBand}
          />
        )}

        {showFind && mode === 'write' && (
          <FindReplaceBar
            editor={editor}
            onClose={onCloseFind}
            initialQuery={findInitialQuery}
            focusTick={findFocusTick}
            focusTarget={findFocusTarget}
          />
        )}

        {merge.navigatorOpen && <MergeBar merge={merge} />}

        {mode === 'write' && showStarterStrip && onSelectTemplate && onOpenTemplates && onDismissStarter && (
          <EmptySheetStarter
            onSelectTemplate={onSelectTemplate}
            onOpenGallery={onOpenTemplates}
            onDismiss={onDismissStarter}
          />
        )}

        {mode === 'write' ? (
          <WriteSheet
            pageSetup={pageSetup}
            pageDimensions={pageDimensions}
            sheetPaddingStyle={sheetPaddingStyle}
            liveHeader={liveHeader}
            liveFooter={liveFooter}
            liveBands={liveBands}
            editor={editor}
            title={title}
            author={author}
            zoom={zoom}
            totalPages={totalPages}
            bandSlot={bandEditing}
            showRuler={showRuler}
            onOpenPageSetup={onOpenPageSetup}
            onMarginsChange={onMarginsChange}
            onFitScaleChange={onFitScaleChange}
          />
        ) : (
          <PagedPreview
            title={title}
            author={author}
            html={previewHtml}
            doc={previewDoc}
            sources={sources}
            pageSetup={previewPageSetup}
            templatePageSetup={pageSetup}
            zoom={zoom}
            bandSlot={bandEditing}
            onCurrentPageChange={onCurrentPageChange}
          />
        )}
      </main>

      {showComments && (
        <CommentsRail
          comments={comments}
          filter={commentFilter}
          onFilterChange={onCommentFilterChange}
          activeCommentId={activeCommentId}
          onSelectComment={onSelectComment}
          onToggleResolve={onToggleResolveComment}
          onDeleteComment={onDeleteComment}
          pendingDraft={pendingDraft}
          onStartDraftFromSelection={onStartDraftFromSelection}
          onCancelDraft={onCancelDraft}
          onSubmitDraft={onSubmitDraft}
          onSubmitReply={onSubmitReply}
          canCommentSelection={canCommentSelection}
          onCloseMobile={onCloseComments}
        />
      )}

      {showChangesRail && onTrackingChangesChange && onAuthorChange && docSnapshot && onResolveBandChange && onResolveAllBandChanges && (
        <ChangesRail
          editor={editor}
          tracking={trackingChanges}
          onTrackingChange={onTrackingChangesChange}
          author={author}
          onAuthorChange={onAuthorChange}
          docSnapshot={docSnapshot}
          bandChanges={bandChanges}
          onResolveBandChange={onResolveBandChange}
          onResolveAllBandChanges={onResolveAllBandChanges}
          onCloseMobile={onCloseChangesRail}
        />
      )}

      {showStatsDrawer && metrics && onCloseStatsDrawer && (
        <StatsDrawer
          metrics={metrics}
          totalPages={totalPages}
          currentPage={currentPage}
          selectedWords={selectedWords}
          openChangesCount={openChangeCount}
          openCommentsCount={openCommentCount}
          onClose={onCloseStatsDrawer}
        />
      )}

      {showReferencesRail && docSnapshot && onSourcesChange && onStatusMessage && (
        <ReferencesRail
          editor={editor}
          docSnapshot={docSnapshot}
          sources={sources}
          onSourcesChange={onSourcesChange}
          onStatusMessage={onStatusMessage}
          onCloseMobile={onCloseReferencesRail}
        />
      )}
    </div>
);
