import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react';
import type { PendingCommentDraft } from '../components/CommentsRail';
import type { CommentFilter } from '../types/document';

export type RibbonTabId = 'home' | 'insert' | 'layout' | 'review' | 'view' | 'table';
export type RightRailKind = 'none' | 'comments' | 'changes' | 'stats' | 'references';

/**
 * The state of the workbench: the outline, the find bar, the margin notes /
 * track-changes / statistics right rail, and the zoom.
 */
export function useWorkbenchState() {
  const [activeRibbonTab, setActiveRibbonTab] = useState<RibbonTabId>('home');
  // Phones and short landscape viewports start with a collapsed ribbon so the
  // writing canvas remains visible; tapping any tab expands it on demand.
  const [ribbonCollapsed, setRibbonCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 || window.innerHeight <= 500 : false,
  );
  const [showRuler, setShowRuler] = useState(true);
  const [showOutline, setShowOutline] = useState(true);
  // Below the drawer breakpoint the right rail is an overlay, so it starts
  // closed instead of covering the phone screen.
  const [rightRail, setRightRail] = useState<RightRailKind>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 900 ? 'none' : 'comments',
  );
  const [commentFilter, setCommentFilter] = useState<CommentFilter>('open');
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<PendingCommentDraft | null>(null);
  const [canCommentSelection, setCanCommentSelection] = useState(false);

  const [showFind, setShowFind] = useState(false);
  const [findInitialQuery, setFindInitialQuery] = useState('');
  const [findFocusTick, setFindFocusTick] = useState(0);
  const [findFocusTarget, setFindFocusTarget] = useState<'find' | 'replace'>('find');

  const [activeHeadingIndex, setActiveHeadingIndex] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [fitScale, setFitScale] = useState(1);
  const [starterDismissed, setStarterDismissed] = useState(false);
  const [cleanExport, setCleanExport] = useState(false);
  const [currentPreviewPage, setCurrentPreviewPage] = useState(1);
  const [selectedWords, setSelectedWords] = useState(0);

  const makeRailSetter = useCallback(
    (kind: Exclude<RightRailKind, 'none'>) => (action: SetStateAction<boolean>) => {
      setRightRail((prev) => {
        const current = prev === kind;
        const next = typeof action === 'function' ? action(current) : action;
        return next ? kind : prev === kind ? 'none' : prev;
      });
    },
    [],
  );

  const showComments = rightRail === 'comments';
  const showChangesRail = rightRail === 'changes';
  const showStatsDrawer = rightRail === 'stats';
  const showReferencesRail = rightRail === 'references';
  const setShowComments = useCallback(makeRailSetter('comments'), [makeRailSetter]);
  const setShowChangesRail = useCallback(makeRailSetter('changes'), [makeRailSetter]);
  const setShowStatsDrawer = useCallback(makeRailSetter('stats'), [makeRailSetter]);
  const setShowReferencesRail = useCallback(makeRailSetter('references'), [makeRailSetter]);

  // The right rail becomes an overlay on a narrow screen. A drawer that was
  // open in a wide window closes when the window narrows so it cannot lock
  // over the document.
  const wasNarrowRef = useRef(
    typeof window !== 'undefined' ? window.innerWidth <= 900 : false,
  );
  const wasShortRef = useRef(
    typeof window !== 'undefined' ? window.innerHeight <= 500 : false,
  );
  useEffect(() => {
    const onResize = () => {
      const narrow = window.innerWidth <= 900;
      if (narrow && !wasNarrowRef.current) {
        setRightRail('none');
      }
      wasNarrowRef.current = narrow;

      const shortViewport = window.innerHeight <= 500;
      if (shortViewport && !wasShortRef.current) {
        setRibbonCollapsed(true);
      }
      wasShortRef.current = shortViewport;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return {
    activeRibbonTab,
    setActiveRibbonTab,
    ribbonCollapsed,
    setRibbonCollapsed,
    showRuler,
    setShowRuler,
    showOutline,
    setShowOutline,
    rightRail,
    setRightRail,
    showComments,
    setShowComments,
    showChangesRail,
    setShowChangesRail,
    showStatsDrawer,
    setShowStatsDrawer,
    showReferencesRail,
    setShowReferencesRail,
    commentFilter,
    setCommentFilter,
    activeCommentId,
    setActiveCommentId,
    pendingDraft,
    setPendingDraft,
    canCommentSelection,
    setCanCommentSelection,
    showFind,
    setShowFind,
    findInitialQuery,
    setFindInitialQuery,
    findFocusTick,
    setFindFocusTick,
    findFocusTarget,
    setFindFocusTarget,
    activeHeadingIndex,
    setActiveHeadingIndex,
    zoom,
    setZoom,
    fitScale,
    setFitScale,
    starterDismissed,
    setStarterDismissed,
    cleanExport,
    setCleanExport,
    currentPreviewPage,
    setCurrentPreviewPage,
    selectedWords,
    setSelectedWords,
  };
}

/** The state of the workbench, as the hook hands it over. */
export type WorkbenchState = ReturnType<typeof useWorkbenchState>;
