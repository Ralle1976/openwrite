import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';
import { useI18n } from '../i18n/context';
import { TEMPLATE_KEYS } from '../i18n/templateKeys';
import type { TranslationKey } from '../i18n/types';
import type { Editor } from '@tiptap/react';
import type { PendingCommentDraft } from '../components/CommentsRail';
import { buildExportFile, type ExportFormat } from '../core/documentExport';
import { readImportedFile } from '../core/documentImport';
import { SIDECAR_DEPTH_ERROR } from '../core/importGuards';
import type { PageSetupLoss } from '../core/importPageSetup';
import { buildExportFilename, buildSidecarDocument } from '../core/exportHelpers';
import { hasWhitespaceOnlyChange } from '../core/htmlText';
import type { ActiveModal } from '../core/modalGuards';
import { DEFAULT_PAGE_SETUP, normalizePageSetup } from '../core/pageSetup';
import { downloadBlob } from '../core/sessionStore';
import { parseHtmlSessionDocument, parseSessionDocument } from '../core/sessionHydration';
import { cloneTemplateContent, type DocumentTemplate } from '../core/templates';
import type { DocumentComment, DocumentSource, PageSetup, TipTapNode } from '../types/document';

interface DocumentIOArgs {
  editor: Editor | null;
  title: string;
  comments: DocumentComment[];
  sources?: DocumentSource[];
  pageSetup: PageSetup;
  /** The author of the change-tracking session, which the `{author}` token of a band shows. */
  author: string;
  tracking: boolean;
  cleanExport: boolean;
  setTitle: Dispatch<SetStateAction<string>>;
  setComments: Dispatch<SetStateAction<DocumentComment[]>>;
  setSources?: Dispatch<SetStateAction<DocumentSource[]>>;
  setPageSetup: Dispatch<SetStateAction<PageSetup>>;
  setTracking: (tracking: boolean) => void;
  setAuthor: (author: string) => void;
  setPendingDraft: Dispatch<SetStateAction<PendingCommentDraft | null>>;
  setActiveCommentId: Dispatch<SetStateAction<string | null>>;
  setDocSnapshot: Dispatch<SetStateAction<TipTapNode>>;
  setActiveModal: Dispatch<SetStateAction<ActiveModal | null>>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
  onOpenChangesRail?: () => void;
  onApplySampleMergeCsv?: (csv: string) => void;
}

/**
 * Everything that crosses the file boundary: templates, import, export and
 * print.
 */
export function useDocumentIO({
  editor,
  title,
  comments,
  sources = [],
  pageSetup,
  author,
  tracking,
  cleanExport,
  setTitle,
  setComments,
  setSources,
  setPageSetup,
  setTracking,
  setAuthor,
  setPendingDraft,
  setActiveCommentId,
  setDocSnapshot,
  setActiveModal,
  setStatusMessage,
  onOpenChangesRail,
  onApplySampleMergeCsv,
}: DocumentIOArgs) {
  const { locale, t, tWith } = useI18n();
  // What an imported file carried that OpenWrite could not take over.
  const [importNotice, setImportNotice] = useState<{
    fileName: string;
    losses: PageSetupLoss[];
  } | null>(null);

  const handleApplyTemplate = useCallback(
    (template: DocumentTemplate) => {
      if (!editor) return;
      const cloned = cloneTemplateContent(template, locale);
      setTitle(template.id === 'blank' ? '' : t(TEMPLATE_KEYS[template.id].defaultTitle));
      editor.commands.setContent(cloned);
      setDocSnapshot(cloned);

      const tplComments =
        locale === 'de' && template.deComments ? template.deComments : template.comments ?? [];
      setComments(tplComments.map((item) => ({ ...item })));

      const tplPageSetup =
        locale === 'de' && template.dePageSetup ? template.dePageSetup : template.pageSetup;
      setPageSetup(
        tplPageSetup ? normalizePageSetup({ ...DEFAULT_PAGE_SETUP, ...tplPageSetup }) : DEFAULT_PAGE_SETUP,
      );

      if (template.enableTracking) {
        setTracking(true);
        onOpenChangesRail?.();
      } else {
        setTracking(false);
      }

      if (template.sampleMergeCsv) {
        onApplySampleMergeCsv?.(template.sampleMergeCsv);
      }

      setPendingDraft(null);
      setActiveCommentId(null);
      setSources?.([]);
      setActiveModal(null);
      setStatusMessage(tWith('status.createdFrom', { name: t(TEMPLATE_KEYS[template.id].name) }));
    },
    [
      editor,
      locale,
      onApplySampleMergeCsv,
      onOpenChangesRail,
      setActiveCommentId,
      setActiveModal,
      setComments,
      setDocSnapshot,
      setPageSetup,
      setPendingDraft,
      setSources,
      setStatusMessage,
      setTitle,
      setTracking,
      t,
      tWith,
    ],
  );

  const handleImportFile = useCallback(
    async (file: File) => {
      if (!editor) return;

      try {
        // The test the next session start makes. `nodeFromJSON` alone lets a
        // paragraph inside a paragraph through, and that document would then be
        // autosaved and reported as unreadable at the next start.
        const outcome = await readImportedFile(
          file,
          (doc) => parseSessionDocument(editor.schema, doc) !== null,
        );

        if (!outcome.ok) {
          const unsupportedExtMatch = /^File type (\.[^ ]+) is not supported$/.exec(outcome.error);
          if (unsupportedExtMatch) {
            setStatusMessage(
              tWith('status.importUnsupportedExtension', { ext: unsupportedExtMatch[1] }),
            );
            return;
          }
          const errorKey =
            outcome.error === 'Invalid OpenWrite JSON'
              ? 'status.importInvalidJson'
              : outcome.error === SIDECAR_DEPTH_ERROR
                ? 'status.importTooDeep'
                : outcome.error === 'File too large'
                  ? 'status.importFileTooLarge'
                  : outcome.error === 'Unsupported file type'
                    ? 'status.importUnsupportedFile'
                    : outcome.error === 'Import failed'
                      ? 'status.importFailed'
                      : null;
          setStatusMessage(errorKey ? t(errorKey) : outcome.error);
          return;
        }

        const imported = outcome.file;
        if (imported.content.kind === 'html') {
          // A tracked change whose text is whitespace only — a deleted space —
          // survives only when the parser keeps the whitespace.
          const parseOptions = hasWhitespaceOnlyChange(imported.content.html)
            ? { preserveWhitespace: 'full' as const }
            : {};
          if (!parseHtmlSessionDocument(editor.schema, imported.content.html, parseOptions)) {
            setStatusMessage(t('status.importTooDeep'));
            return;
          }
          editor.commands.setContent(imported.content.html, false, parseOptions);
        } else {
          editor.commands.setContent(imported.content.doc);
        }
        if (imported.title) setTitle(imported.title);
        setComments(imported.comments);
        setSources?.(imported.sources ?? []);
        if (imported.pageSetup) setPageSetup(imported.pageSetup);
        if (imported.trackChanges) {
          setTracking(imported.trackChanges.tracking);
          setAuthor(imported.trackChanges.author);
        }

        // The import takes over what fits and names the rest, so a page that
        // looks different from the original is a known difference.
        const losses = imported.losses;
        setImportNotice(losses.length > 0 ? { fileName: file.name, losses } : null);

        if (imported.pageSetup && losses.length > 0) {
          setStatusMessage(tWith('status.importedPageSetupPartial', { name: file.name }));
        } else if (imported.pageSetup) {
          setStatusMessage(tWith('status.importedWithPageSetup', { name: file.name }));
        } else {
          setStatusMessage(tWith('status.imported', { name: file.name }));
        }

        setPendingDraft(null);
        setActiveCommentId(null);
        setDocSnapshot(editor.getJSON() as TipTapNode);
      } catch {
        setStatusMessage(t('status.importFailed'));
      }
    },
    [
      editor,
      setActiveCommentId,
      setAuthor,
      setComments,
      setDocSnapshot,
      setPageSetup,
      setPendingDraft,
      setSources,
      setStatusMessage,
      setTitle,
      setTracking,
      t,
      tWith,
    ],
  );

  const exportAs = useCallback(
    async (format: ExportFormat, statusKey: TranslationKey) => {
      if (!editor) return;
      try {
        const { blob, fileName } = await buildExportFile({
          format,
          title,
          doc: editor.getJSON() as TipTapNode,
          comments,
          pageSetup,
          author,
          sources,
          cleanExport,
        });
        downloadBlob(blob, fileName);
        setStatusMessage(t(statusKey));
      } catch {
        // A codec chunk or the write failed — the document itself is fine.
        setStatusMessage(t('status.exportFailed'));
      }
    },
    [editor, title, comments, pageSetup, author, sources, cleanExport, setStatusMessage, t],
  );

  const handleExportDocx = useCallback(() => exportAs('docx', 'status.exportedDocx'), [exportAs]);
  const handleExportOdt = useCallback(() => exportAs('odt', 'status.exportedOdt'), [exportAs]);
  const handleExportHtml = useCallback(() => exportAs('html', 'status.exportedHtml'), [exportAs]);
  const handleExportMarkdown = useCallback(
    () => exportAs('markdown', 'status.exportedMarkdown'),
    [exportAs],
  );

  const handleExportSidecar = useCallback(() => {
    if (!editor) return;
    const payload = buildSidecarDocument(
      title,
      editor.getJSON() as TipTapNode,
      comments,
      pageSetup,
      { tracking, author },
      sources,
    );
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    downloadBlob(blob, buildExportFilename(title, 'openwrite.json'));
    setStatusMessage(t('status.exportedSidecar'));
  }, [editor, title, comments, pageSetup, tracking, author, sources, setStatusMessage, t]);

  const handleExportPdf = useCallback(() => exportAs('pdf', 'status.exportedPdf'), [exportAs]);

  const handlePrint = useCallback(async () => {
    if (!editor) return;
    try {
      const { blob, fileName } = await buildExportFile({
        format: 'pdf',
        title,
        doc: editor.getJSON() as TipTapNode,
        comments,
        pageSetup,
        author,
        sources,
        cleanExport,
      });
      // The PDF is opened in a new tab so the browser can print it with its
      // own print dialog. A blocked pop-up falls back to the download.
      const url = URL.createObjectURL(blob);
      const opened = window.open(url, '_blank');
      if (!opened) {
        downloadBlob(blob, fileName);
      } else {
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      setStatusMessage(t('status.printedPdf'));
    } catch {
      // Without a PDF the browser still prints the sheet itself.
      window.print();
    }
  }, [editor, title, comments, pageSetup, author, sources, cleanExport, setStatusMessage, t]);

  return {
    handleApplyTemplate,
    handleImportFile,
    importNotice,
    dismissImportNotice: useCallback(() => setImportNotice(null), []),
    handleExportDocx,
    handleExportOdt,
    handleExportHtml,
    handleExportMarkdown,
    handleExportSidecar,
    handleExportPdf,
    handlePrint,
  };
}

/** Everything that crosses the file boundary, as the hook hands it over. */
export type DocumentIO = ReturnType<typeof useDocumentIO>;
