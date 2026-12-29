import type { SuiteCommand } from '../core/commands';
import { SidecarDepthError } from '../core/importGuards';
import { isCommandAllowedWithModal } from '../core/modalGuards';
import type { I18nContextValue } from '../i18n/context';
import type { SuiteCommandsContext } from './suiteCommandContext';

/**
 * The commands that work on the file: saving, importing, exporting, printing
 * and the running header and footer.
 */
export function fileCommands(
  ctx: SuiteCommandsContext,
  t: I18nContextValue['t'],
): SuiteCommand[] {
  const {
    editor,
    activeModal,
    docStore,
    isSessionHydrated,
    paletteImportInputRef,
    setActiveModal,
    setStatusMessage,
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
  } = ctx;

  const allowed = (id: string) => () => isCommandAllowedWithModal(id, activeModal);

  return [
    {
      id: 'file.saveSnapshot',
      label: t('cmd.saveSnapshot'),
      group: t('cmd.group.file'),
      shortcut: 'Mod+S',
      keywords: ['save', 'snapshot', 'indexeddb'],
      when: allowed('file.saveSnapshot'),
      run: () => {
        if (!editor) return;
        // Until the stored session is loaded the editor shows a placeholder
        // or a blank page; saving it would replace the stored document.
        if (!isSessionHydrated()) {
          setStatusMessage(t('status.notSavedWhileLoading'));
          return;
        }
        void docStore.save(editor.getJSON()).then((res) => {
          setStatusMessage(
            res.ok
              ? t('status.snapshotSaved')
              : res.error instanceof SidecarDepthError
                ? t('status.importTooDeep')
                : t('status.autosaveUnavailable'),
          );
        });
      },
    },
    {
      id: 'file.newFromTemplate',
      label: t('cmd.newFromTemplate'),
      group: t('cmd.group.file'),
      shortcut: 'Mod+Alt+N',
      keywords: ['new', 'template', 'vorlage'],
      when: allowed('file.newFromTemplate'),
      run: handleNewDocument,
    },
    {
      id: 'file.import',
      label: t('cmd.import'),
      group: t('cmd.group.file'),
      keywords: ['import', 'open', 'docx', 'odt', 'markdown', 'html', 'json', 'importieren'],
      when: allowed('file.import'),
      run: () => paletteImportInputRef.current?.click(),
    },
    {
      id: 'file.mailMerge',
      label: t('cmd.mailMerge'),
      group: t('cmd.group.file'),
      keywords: ['merge', 'mail merge', 'csv', 'json', 'serienbrief', 'datensatz'],
      when: allowed('file.mailMerge'),
      run: () => setActiveModal('merge'),
    },
    {
      id: 'file.exportDocx',
      label: t('cmd.exportDocx'),
      group: t('cmd.group.export'),
      keywords: ['export', 'docx', 'word', 'exportieren'],
      when: allowed('file.exportDocx'),
      run: handleExportDocx,
    },
    {
      id: 'file.exportOdt',
      label: t('cmd.exportOdt'),
      group: t('cmd.group.export'),
      keywords: ['export', 'odt', 'libreoffice', 'exportieren'],
      when: allowed('file.exportOdt'),
      run: handleExportOdt,
    },
    {
      id: 'file.exportMarkdown',
      label: t('cmd.exportMarkdown'),
      group: t('cmd.group.export'),
      keywords: ['export', 'markdown', 'md', 'exportieren'],
      when: allowed('file.exportMarkdown'),
      run: handleExportMarkdown,
    },
    {
      id: 'file.exportHtml',
      label: t('cmd.exportHtml'),
      group: t('cmd.group.export'),
      keywords: ['export', 'html', 'web', 'exportieren'],
      when: allowed('file.exportHtml'),
      run: handleExportHtml,
    },
    {
      id: 'file.exportJson',
      label: t('cmd.exportSidecar'),
      group: t('cmd.group.export'),
      keywords: ['export', 'json', 'sidecar', 'exportieren'],
      when: allowed('file.exportJson'),
      run: handleExportSidecar,
    },
    {
      id: 'file.exportPdf',
      label: t('cmd.exportPdf'),
      group: t('cmd.group.export'),
      keywords: ['export', 'pdf', 'exportieren'],
      when: allowed('file.exportPdf'),
      run: handleExportPdf,
    },
    {
      id: 'file.print',
      label: t('cmd.print'),
      group: t('cmd.group.export'),
      shortcut: 'Mod+P',
      keywords: ['print', 'pdf', 'drucken'],
      when: allowed('file.print'),
      run: handlePrint,
    },
    {
      id: 'file.pageSetup',
      label: t('cmd.pageSetup'),
      group: t('cmd.group.export'),
      keywords: [
        'page',
        'setup',
        'margins',
        'a4',
        'a5',
        'letter',
        'landscape',
        'header',
        'footer',
        'seitenlayout',
      ],
      when: allowed('file.pageSetup'),
      run: () => setActiveModal('pageSetup'),
    },
    {
      id: 'band.editHeader',
      label: t('cmd.editHeader'),
      group: t('cmd.group.editing'),
      keywords: ['header', 'running head', 'kopfzeile'],
      when: () => allowed('band.editHeader')() && pageSetup.header.enabled,
      run: () => openBandAt({ band: 'header', side: 'left' }),
    },
    {
      id: 'band.editFooter',
      label: t('cmd.editFooter'),
      group: t('cmd.group.editing'),
      keywords: ['footer', 'fußzeile', 'fusszeile'],
      when: () => allowed('band.editFooter')() && pageSetup.footer.enabled,
      run: () => openBandAt({ band: 'footer', side: 'left' }),
    },
  ];
}
