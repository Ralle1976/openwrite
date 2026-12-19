import { useMemo } from 'react';
import type { SuiteCommand } from '../core/commands';
import { isCommandAllowedWithModal, toggleActiveModal, type ActiveModal } from '../core/modalGuards';
import { useI18n } from '../i18n/context';
import type { SuiteCommandsContext } from './suiteCommandContext';
import { fileCommands } from './useSuiteFileCommands';
import { formatCommands } from './useSuiteFormatCommands';

export type { SuiteCommandsContext };

/**
 * Build the SuiteCommand registry.
 *
 * Every command that can open UI or trigger a global action is guarded by
 * `isCommandAllowedWithModal`, so a mounted SuiteModal keeps focus and no second
 * modal (or focus-stealing find bar) can be opened behind it.
 *
 * The registry is split into three groups — navigation, file and editing —
 * which live in their own modules.
 */
export function useSuiteCommands(ctx: SuiteCommandsContext): SuiteCommand[] {
  const {
    editor,
    activeModal,
    showFind,
    docStore,
    isSessionHydrated,
    paletteImportInputRef,
    setActiveModal,
    setMode,
    setShowOutline,
    setShowComments,
    setShowChangesRail,
    setShowReferencesRail,
    setShowStatsDrawer,
    setShowFind,
    setStatusMessage,
    toggleTrackingChanges,
    openFindBar,
    mergeNavigatorOpen,
    closeMergeNavigator,
    startDraftFromSelection,
    handleNewDocument,
    handleExportDocx,
    handleExportOdt,
    handleExportMarkdown,
    handleExportHtml,
    handleExportSidecar,
    handleExportPdf,
    handlePrint,
    pageSetup,
    openBandAt,
    openProofing,
    openLibrary,
  } = ctx;

  const { t } = useI18n();

  return useMemo<SuiteCommand[]>(() => {
    const allowed = (id: string) => () => isCommandAllowedWithModal(id, activeModal);
    const toggleModal = (target: ActiveModal) => () =>
      setActiveModal((current) => toggleActiveModal(current, target));

    const navigation: SuiteCommand[] = [
      {
        id: 'palette.toggle',
        label: t('cmd.paletteToggle'),
        group: t('cmd.group.navigation'),
        shortcut: 'Mod+K',
        keywords: ['command', 'palette', 'menu', 'actions'],
        when: () => activeModal === null || activeModal === 'palette',
        showInPalette: false,
        run: toggleModal('palette'),
      },
      {
        id: 'find.open',
        label: t('cmd.findOpen'),
        group: t('cmd.group.navigation'),
        shortcut: 'Mod+F',
        keywords: ['search', 'find', 'suchen'],
        when: allowed('find.open'),
        run: () => openFindBar('find'),
      },
      {
        id: 'find.replace',
        label: t('cmd.findReplace'),
        group: t('cmd.group.navigation'),
        shortcut: 'Mod+H',
        keywords: ['search', 'replace', 'suchen'],
        when: allowed('find.replace'),
        run: () => openFindBar('replace'),
      },
      {
        id: 'view.togglePreview',
        label: t('cmd.togglePreview'),
        group: t('cmd.group.navigation'),
        shortcut: 'Mod+Shift+P',
        keywords: ['preview', 'pages', 'write', 'mode', 'vorschau'],
        when: allowed('view.togglePreview'),
        run: () => setMode((m) => (m === 'write' ? 'preview' : 'write')),
      },
      {
        id: 'nav.toggleOutline',
        label: t('cmd.toggleOutline'),
        group: t('cmd.group.navigation'),
        shortcut: 'Mod+Alt+O',
        keywords: ['outline', 'headings', 'sidebar', 'gliederung'],
        when: allowed('nav.toggleOutline'),
        run: () => setShowOutline((v) => !v),
      },
      {
        id: 'nav.toggleComments',
        label: t('cmd.toggleComments'),
        group: t('cmd.group.navigation'),
        shortcut: 'Mod+Alt+C',
        keywords: ['comments', 'notes', 'margin', 'notizen'],
        when: allowed('nav.toggleComments'),
        run: () => setShowComments((v) => !v),
      },
      {
        id: 'nav.toggleChangesRail',
        label: t('cmd.toggleChangesRail'),
        group: t('cmd.group.navigation'),
        keywords: ['changes', 'review', 'sidebar', 'aenderungen', 'änderungen'],
        when: allowed('nav.toggleChangesRail'),
        run: () => setShowChangesRail?.((v) => !v),
      },
      {
        id: 'nav.toggleReferencesRail',
        label: t('cmd.toggleReferencesRail'),
        group: t('cmd.group.navigation'),
        keywords: ['references', 'sources', 'citations', 'bibliography', 'footnotes', 'quellen', 'zitate', 'literaturverzeichnis', 'fussnoten'],
        when: allowed('nav.toggleReferencesRail'),
        run: () => setShowReferencesRail?.((v) => !v),
      },
      {
        id: 'nav.toggleStats',
        label: t('cmd.toggleStats'),
        group: t('cmd.group.navigation'),
        keywords: ['stats', 'statistics', 'words', 'statistik', 'lesezeit'],
        when: allowed('nav.toggleStats'),
        run: () => setShowStatsDrawer?.((v) => !v),
      },
      {
        id: 'comments.addFromSelection',
        label: t('cmd.addFromSelection'),
        group: t('cmd.group.navigation'),
        shortcut: 'Mod+Alt+M',
        keywords: ['comment', 'note', 'margin', 'marginnote'],
        when: allowed('comments.addFromSelection'),
        run: startDraftFromSelection,
      },
      {
        id: 'track.toggle',
        label: t('cmd.trackChangesToggle'),
        group: t('cmd.group.navigation'),
        shortcut: 'Mod+Shift+E',
        keywords: ['track', 'changes', 'revision', 'aenderungen', 'änderungen'],
        when: allowed('track.toggle'),
        run: () => toggleTrackingChanges(),
      },
      {
        id: 'track.acceptAll',
        label: t('cmd.trackChangesAcceptAll'),
        group: t('cmd.group.navigation'),
        keywords: ['track', 'changes', 'accept', 'aenderungen', 'änderungen'],
        when: allowed('track.acceptAll'),
        run: () => {
          editor?.commands.acceptAllChanges();
        },
      },
      {
        id: 'track.rejectAll',
        label: t('cmd.trackChangesRejectAll'),
        group: t('cmd.group.navigation'),
        keywords: ['track', 'changes', 'reject', 'aenderungen', 'änderungen'],
        when: allowed('track.rejectAll'),
        run: () => {
          editor?.commands.rejectAllChanges();
        },
      },
      {
        id: 'proofing.open',
        label: t('cmd.proofingOpen'),
        group: t('cmd.group.navigation'),
        shortcut: 'F7',
        keywords: ['proofing', 'spell', 'spelling', 'rechtschreibung', 'schreibpruefung', 'prüfung'],
        when: allowed('proofing.open'),
        // The panel hangs under the formatting toolbar, which only shows in
        // Write mode.
        run: () => {
          setMode('write');
          openProofing();
        },
      },
      {
        id: 'library.open',
        label: t('library.open'),
        group: t('cmd.group.navigation'),
        keywords: ['library', 'documents', 'backup', 'bibliothek', 'dokumente', 'backup'],
        when: allowed('library.open'),
        run: () => openLibrary(),
      },
      {
        id: 'nav.goTo',
        label: t('cmd.goTo'),
        group: t('cmd.group.navigation'),
        shortcut: 'Mod+G',
        keywords: ['go to', 'page', 'heading', 'jump', 'gehe zu', 'seite', 'ueberschrift', 'überschrift'],
        when: () => activeModal === null || activeModal === 'goto',
        run: toggleModal('goto'),
      },
      {
        id: 'review.compareDocs',
        label: t('cmd.compareDocs'),
        group: t('cmd.group.navigation'),
        keywords: ['compare', 'diff', 'track', 'vergleichen', 'unterschiede'],
        when: () => activeModal === null || activeModal === 'compare',
        run: toggleModal('compare'),
      },
      {
        id: 'insert.equation',
        label: t('cmd.insertEquation'),
        group: t('cmd.group.editing'),
        keywords: ['equation', 'math', 'latex', 'formula', 'formel', 'mathe'],
        when: () => activeModal === null || activeModal === 'equation',
        run: toggleModal('equation'),
      },
      {
        id: 'insert.symbol',
        label: t('cmd.insertSymbol'),
        group: t('cmd.group.editing'),
        keywords: ['symbol', 'character', 'unicode', 'sonderzeichen'],
        when: () => activeModal === null || activeModal === 'symbols',
        run: toggleModal('symbols'),
      },
      {
        id: 'insert.signature',
        label: t('signature.commandInsert'),
        group: t('cmd.group.editing'),
        keywords: ['signature', 'sign', 'approval', 'unterschrift', 'signatur', 'freigabe'],
        when: () => activeModal === null || activeModal === 'signature',
        run: () => {
          const sbStorage = (editor?.storage as { signatureBlock?: { editingTarget?: unknown } } | undefined)
            ?.signatureBlock;
          if (sbStorage) sbStorage.editingTarget = null;
          setActiveModal((current) => toggleActiveModal(current, 'signature'));
        },
      },
      {
        id: 'help.shortcuts',
        label: t('cmd.toggleShortcuts'),
        group: t('cmd.group.navigation'),
        shortcut: 'Mod+/',
        shortcutAliases: ['F1'],
        keywords: ['shortcuts', 'help', 'keys', 'tastenkürzel'],
        when: () => activeModal === null || activeModal === 'shortcuts',
        run: toggleModal('shortcuts'),
      },
      {
        id: 'find.close',
        label: t('cmd.closeDialog'),
        group: t('cmd.group.navigation'),
        shortcut: 'Escape',
        when: () => showFind && activeModal === null,
        showInPalette: false,
        run: () => setShowFind(false),
      },
      {
        // The find bar and the record navigator never stand at once, so one
        // `Escape` has one bar to close.
        id: 'merge.close',
        label: t('cmd.closeDialog'),
        group: t('cmd.group.navigation'),
        shortcut: 'Escape',
        when: () => mergeNavigatorOpen && activeModal === null,
        showInPalette: false,
        run: closeMergeNavigator,
      },
    ];

    return [...navigation, ...fileCommands(ctx, t), ...formatCommands(ctx, t)];
  }, [
    t,
    editor,
    ctx.mode,
    activeModal,
    showFind,
    docStore,
    isSessionHydrated,
    paletteImportInputRef,
    setActiveModal,
    setMode,
    setShowOutline,
    setShowComments,
    setShowChangesRail,
    setShowReferencesRail,
    setShowStatsDrawer,
    setShowFind,
    setStatusMessage,
    toggleTrackingChanges,
    openFindBar,
    mergeNavigatorOpen,
    closeMergeNavigator,
    startDraftFromSelection,
    handleNewDocument,
    handleExportDocx,
    handleExportOdt,
    handleExportMarkdown,
    handleExportHtml,
    handleExportSidecar,
    handleExportPdf,
    handlePrint,
    pageSetup,
    openBandAt,
    openProofing,
    openLibrary,
  ]);
}
