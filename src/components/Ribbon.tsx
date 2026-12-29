import React, { useEffect, useReducer } from 'react';
import type { Editor } from '@tiptap/react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { BandChange } from '../core/bandChangeReview';
import type { ProofingController } from '../hooks/useProofing';
import type { RibbonTabId } from '../hooks/useWorkbenchState';
import { useI18n } from '../i18n/context';
import type { TranslationKey } from '../i18n/types';
import type { EditorMode, PageSetup, TipTapNode } from '../types/document';
import { RibbonHomeTab } from './RibbonHomeTab';
import {
  RibbonInsertTab,
  RibbonLayoutTab,
  RibbonReviewTab,
  RibbonTableTab,
  RibbonViewTab,
} from './RibbonSecondaryTabs';
import { copySelection, cutSelection, pasteFromClipboard } from './ribbon/clipboard';

export interface RibbonProps {
  editor: Editor | null;
  disabled?: boolean;
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  activeTab: RibbonTabId;
  onTabChange: (tab: RibbonTabId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onToggleFind: () => void;
  onInvalidLink: () => void;
  onNewDocument: () => void;
  onOpenMerge: () => void;
  onOpenLibrary: () => void;
  onOpenPageSetup: () => void;
  onOpenCompare?: () => void;
  onOpenEquation?: () => void;
  onOpenGoTo?: () => void;
  onOpenSymbols?: () => void;
  onOpenSignature?: () => void;
  onEditHeader: () => void;
  onEditFooter: () => void;
  pageSetup: PageSetup;
  onPageSetupChange: React.Dispatch<React.SetStateAction<PageSetup>>;
  proofing: ProofingController;
  canAddComment: boolean;
  onAddComment: () => void;
  showComments: boolean;
  openCommentCount: number;
  onToggleComments: () => void;
  showChangesRail?: boolean;
  openChangeCount?: number;
  onToggleChangesRail?: () => void;
  showStatsDrawer?: boolean;
  onToggleStatsDrawer?: () => void;
  showReferencesRail?: boolean;
  onToggleReferencesRail?: () => void;
  showOutline: boolean;
  onToggleOutline: () => void;
  showRuler: boolean;
  onToggleRuler: () => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  trackingChanges: boolean;
  onTrackingChangesChange: (tracking: boolean) => void;
  author: string;
  onAuthorChange: (author: string) => void;
  docSnapshot: TipTapNode;
  bandChanges: BandChange[];
  onResolveBandChange: (changeId: string, decision: 'accept' | 'reject') => void;
  onResolveAllBandChanges: (decision: 'accept' | 'reject') => void;
  onStatusMessage: (message: string) => void;
  /** Writable text column width in millimetres, used by contextual table width controls. */
  textWidthMm?: number;
}

interface RibbonTabEntry {
  id: RibbonTabId;
  labelKey: TranslationKey;
  contextual?: boolean;
}

const RIBBON_TABS: ReadonlyArray<RibbonTabEntry> = [
  { id: 'home', labelKey: 'ribbon.tabHome' },
  { id: 'insert', labelKey: 'ribbon.tabInsert' },
  { id: 'layout', labelKey: 'ribbon.tabLayout' },
  { id: 'review', labelKey: 'ribbon.tabReview' },
  { id: 'view', labelKey: 'ribbon.tabView' },
];

/**
 * Word-style Tabbed Ribbon (`Home` | `Insert` | `Layout` | `Review` | `View`).
 *
 * The active strip carries `.ow-toolbar` so session lock gates and print
 * stylesheets govern every action uniformly.
 */
export const Ribbon: React.FC<RibbonProps> = ({
  editor,
  disabled,
  mode,
  onModeChange,
  activeTab,
  onTabChange,
  collapsed,
  onToggleCollapse,
  onToggleFind,
  onInvalidLink,
  onNewDocument,
  onOpenMerge,
  onOpenLibrary,
  onOpenPageSetup,
  onOpenCompare,
  onOpenEquation,
  onOpenGoTo,
  onOpenSymbols,
  onOpenSignature,
  onEditHeader,
  onEditFooter,
  pageSetup,
  onPageSetupChange,
  proofing,
  canAddComment,
  onAddComment,
  showComments,
  openCommentCount,
  onToggleComments,
  showChangesRail = false,
  openChangeCount = 0,
  onToggleChangesRail,
  showStatsDrawer = false,
  onToggleStatsDrawer,
  showReferencesRail = false,
  onToggleReferencesRail,
  showOutline,
  onToggleOutline,
  showRuler,
  onToggleRuler,
  zoom,
  onZoomChange,
  trackingChanges,
  onTrackingChangesChange,
  author,
  onAuthorChange,
  docSnapshot,
  bandChanges,
  onResolveBandChange,
  onResolveAllBandChanges,
  onStatusMessage,
  textWidthMm,
}) => {
  const { t, tWith } = useI18n();
  const [, refreshSelection] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    if (!editor) return;
    const onUpdate = () => refreshSelection();
    editor.on('selectionUpdate', onUpdate);
    editor.on('transaction', onUpdate);
    return () => {
      editor.off('selectionUpdate', onUpdate);
      editor.off('transaction', onUpdate);
    };
  }, [editor]);

  const inTable = Boolean(editor && mode === 'write' && editor.isActive('table'));

  useEffect(() => {
    if (activeTab === 'table' && !inTable) {
      onTabChange('home');
    }
  }, [activeTab, inTable, onTabChange]);

  if (!editor) return null;

  const tabs: ReadonlyArray<RibbonTabEntry> = inTable
    ? [...RIBBON_TABS, { id: 'table', labelKey: 'ribbon.tabTable', contextual: true }]
    : RIBBON_TABS;
  const effectiveTab: RibbonTabId = activeTab === 'table' && !inTable ? 'home' : activeTab;

  const writeDisabled = Boolean(disabled) || mode !== 'write';

  const handleCut = () => cutSelection(editor, writeDisabled);
  const handleCopy = () => copySelection(editor, writeDisabled);
  const handlePaste = () => pasteFromClipboard(editor, writeDisabled, t, onStatusMessage);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const next = tabs[(index + delta + tabs.length) % tabs.length];
    onTabChange(next.id);
    if (collapsed) onToggleCollapse();
  };

  return (
    <section className="ow-ribbon" aria-label={t('toolbar.ariaLabel')}>
      <div className="ow-ribbon-tabs" role="tablist" aria-label={t('ribbon.tabsAriaLabel')}>
        <div className="ow-ribbon-tab-list">
          {tabs.map((tab, index) => {
            const isActive = effectiveTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`ow-ribbon-tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls="ow-ribbon-panel"
                className={`ow-ribbon-tab${tab.contextual ? ' is-contextual' : ''} ${isActive ? 'is-active' : ''}`}
                onClick={() => {
                  onTabChange(tab.id);
                  if (collapsed) onToggleCollapse();
                }}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
              >
                {t(tab.labelKey)}
              </button>
            );
          })}
        </div>

        <div className="ow-ribbon-meta">
          {trackingChanges && (
            <button
              type="button"
              className="ow-ribbon-status-pill is-accent"
              onClick={() => {
                onTabChange('review');
                if (collapsed) onToggleCollapse();
              }}
              title={t('toolbar.stopTracking')}
            >
              {t('ribbon.trackingBadge')}
            </button>
          )}
          {proofing.issues.length > 0 && (
            <button
              type="button"
              className="ow-ribbon-status-pill is-warning"
              onClick={() => {
                onTabChange('review');
                if (collapsed) onToggleCollapse();
              }}
              title={t('toolbar.proofing')}
            >
              {tWith('ribbon.issuesBadge', { count: proofing.issues.length })}
            </button>
          )}
          <button
            type="button"
            className="ow-ribbon-collapse-btn"
            onClick={onToggleCollapse}
            title={collapsed ? t('ribbon.expandTitle') : t('ribbon.collapseTitle')}
            aria-label={collapsed ? t('ribbon.expandTitle') : t('ribbon.collapseTitle')}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div
          id="ow-ribbon-panel"
          className="ow-toolbar ow-ribbon-body"
          role="toolbar"
          aria-label={t('toolbar.ariaLabel')}
        >
          {effectiveTab === 'home' && (
            <RibbonHomeTab
              editor={editor} disabled={writeDisabled} onNewDocument={onNewDocument}
              onToggleFind={onToggleFind} onClipboardCut={handleCut} onClipboardCopy={handleCopy}
              onClipboardPaste={handlePaste} onOpenSymbols={onOpenSymbols}
            />
          )}

          {effectiveTab === 'insert' && (
            <RibbonInsertTab
              editor={editor} disabled={writeDisabled} onNewDocument={onNewDocument}
              onInvalidLink={onInvalidLink} onStatusMessage={onStatusMessage}
              onOpenPageSetup={onOpenPageSetup} onEditHeader={onEditHeader}
              onEditFooter={onEditFooter} onOpenMerge={onOpenMerge} onOpenLibrary={onOpenLibrary}
              onOpenEquation={onOpenEquation} onOpenSymbols={onOpenSymbols}
              onOpenSignature={onOpenSignature}
              showReferencesRail={showReferencesRail} onToggleReferencesRail={onToggleReferencesRail}
            />
          )}

          {effectiveTab === 'layout' && (
            <RibbonLayoutTab
              disabled={disabled} pageSetup={pageSetup}
              onPageSetupChange={onPageSetupChange} onOpenPageSetup={onOpenPageSetup}
            />
          )}

          {effectiveTab === 'review' && (
            <RibbonReviewTab
              editor={editor} disabled={disabled} proofing={proofing}
              canAddComment={canAddComment} onAddComment={onAddComment}
              showComments={showComments} openCommentCount={openCommentCount} onToggleComments={onToggleComments}
              showChangesRail={showChangesRail} openChangeCount={openChangeCount} onToggleChangesRail={onToggleChangesRail}
              onOpenCompare={onOpenCompare} onOpenGoTo={onOpenGoTo}
              trackingChanges={trackingChanges} onTrackingChangesChange={onTrackingChangesChange}
              author={author} onAuthorChange={onAuthorChange} docSnapshot={docSnapshot}
              bandChanges={bandChanges} onResolveBandChange={onResolveBandChange} onResolveAllBandChanges={onResolveAllBandChanges}
            />
          )}

          {effectiveTab === 'view' && (
            <RibbonViewTab
              disabled={disabled} mode={mode} onModeChange={onModeChange}
              showOutline={showOutline} onToggleOutline={onToggleOutline}
              showComments={showComments} onToggleComments={onToggleComments}
              showReferencesRail={showReferencesRail} onToggleReferencesRail={onToggleReferencesRail}
              showStatsDrawer={showStatsDrawer} onToggleStatsDrawer={onToggleStatsDrawer}
              showRuler={showRuler} onToggleRuler={onToggleRuler}
              zoom={zoom} onZoomChange={onZoomChange}
            />
          )}

          {effectiveTab === 'table' && inTable && (
            <RibbonTableTab editor={editor} disabled={writeDisabled} textWidthMm={textWidthMm} />
          )}
        </div>
      )}
    </section>
  );
};
