import { useCallback, useMemo, useState } from 'react';
import { resolveCleanDoc, resolveCleanPageSetup } from '../core/cleanExport';
import { buildExportFile, type ExportFormat } from '../core/documentExport';
import { sanitizeFilename } from '../core/exportHelpers';
import {
  applyMergeToComments,
  applyMergeToDoc,
  applyMergeToPageSetup,
  unknownMergeFields,
} from '../core/mailMerge';
import { mergeFileTitle, mergeRecordName } from '../core/mergeFileName';
import { downloadBlob } from '../core/sessionStore';
import { useI18n } from '../i18n/context';
import type { DocumentComment, DocumentSource, PageSetup, TipTapNode } from '../types/document';
import { useMergeSource } from './mailMerge/useMergeSource';

/** The export formats the merge offers — every one the pipeline of the export menu. */
export type MergeFormat = ExportFormat;

export const MERGE_FORMATS: MergeFormat[] = ['docx', 'odt', 'pdf', 'html', 'markdown'];

interface MailMergeArgs {
  title: string;
  comments: DocumentComment[];
  sources?: DocumentSource[];
  pageSetup: PageSetup;
  author: string;
  docSnapshot: TipTapNode;
  cleanExport?: boolean;
  /** Inserts at the caret of the surface that owns it (body or open band). */
  insertAtCaret: (text: string) => void;
  setStatusMessage: (message: string) => void;
  /** Runs when the record navigator opens: its place above the sheet is taken. */
  onNavigatorOpen?: () => void;
}

/**
 * The mail merge session (`AT-F34`, `AT-U28`): a parsed source, a record the
 * navigator walks, and the projected document the preview and the metrics
 * describe. The template document is never mutated — the projection is a
 * copy — and every export goes through the one export pipeline, one full
 * render at a time, with no network call.
 */
export function useMailMerge({
  title,
  comments,
  sources = [],
  pageSetup,
  author,
  docSnapshot,
  cleanExport = false,
  insertAtCaret,
  setStatusMessage,
  onNavigatorOpen,
}: MailMergeArgs) {
  const { t, tWith } = useI18n();

  const {
    source,
    sourceError,
    navigatorOpen,
    previewActive,
    recordIndex,
    setRecordIndex,
    setPreviewActive,
    loadSource,
    loadSourceText,
    loadSampleSource,
    clearSource,
    openNavigator,
    closeNavigator,
    togglePreview,
  } = useMergeSource({ setStatusMessage, onNavigatorOpen });
  const [format, setFormat] = useState<MergeFormat>('docx');
  const [exporting, setExporting] = useState(false);

  /** The fields of the template no record fills: they render empty and are named. */
  const unknownFields = useMemo(
    () => (source ? unknownMergeFields(docSnapshot, pageSetup, source.fieldNames, comments) : []),
    [source, docSnapshot, pageSetup, comments],
  );

  const record = navigatorOpen && previewActive ? (source?.records[recordIndex] ?? null) : null;

  const projectedDoc = useMemo(
    () => (record ? applyMergeToDoc(docSnapshot, record).doc : null),
    [record, docSnapshot],
  );

  /** The page setup of the projection: the bands with the values of the record. */
  const projectedPageSetup = useMemo(
    () => (record ? applyMergeToPageSetup(pageSetup, record).pageSetup : null),
    [record, pageSetup],
  );

  const insertField = useCallback(
    (field: string) => {
      insertAtCaret(`{{${field}}}`);
    },
    [insertAtCaret],
  );

  const buildRecordExportPayload = useCallback(
    (target: Record<string, string>) => {
      const mergedDoc = applyMergeToDoc(docSnapshot, target).doc;
      const mergedComments = applyMergeToComments(comments, target).comments;
      const mergedSetup = applyMergeToPageSetup(pageSetup, target).pageSetup;
      return {
        doc: cleanExport ? resolveCleanDoc(mergedDoc) : mergedDoc,
        comments: cleanExport ? [] : mergedComments,
        pageSetup: cleanExport ? resolveCleanPageSetup(mergedSetup) : mergedSetup,
      };
    },
    [cleanExport, comments, docSnapshot, pageSetup],
  );

  /** One record through the export pipeline, its file named after the document and the record. */
  const exportRecordAt = useCallback(
    async (index: number) => {
      if (!source) return;
      const payload = buildRecordExportPayload(source.records[index]);
      const { blob, fileName } = await buildExportFile({
        format,
        title: mergeFileTitle(title, source, index),
        doc: payload.doc,
        comments: payload.comments,
        pageSetup: payload.pageSetup,
        author,
        sources,
        cleanExport,
      });
      downloadBlob(blob, fileName);
    },
    [author, buildRecordExportPayload, cleanExport, format, source, sources, title],
  );

  const exportRecord = useCallback(async () => {
    if (!source || exporting) return;
    if (unknownFields.length > 0) {
      setStatusMessage(tWith('merge.unknownFields', { fields: unknownFields.join(', ') }));
    }
    setExporting(true);
    try {
      await exportRecordAt(recordIndex);
      setStatusMessage(tWith('merge.exportedRecord', { name: mergeRecordName(source, recordIndex) }));
    } catch {
      setStatusMessage(t('status.exportFailed'));
    } finally {
      setExporting(false);
    }
  }, [exportRecordAt, exporting, recordIndex, source, setStatusMessage, t, tWith, unknownFields]);

  /** Every record in sequence — one full render at a time, nothing held behind. */
  const exportAllRecords = useCallback(async () => {
    if (!source || exporting) return;
    // Unknown fields are named once before the batch; every record renders them empty.
    if (unknownFields.length > 0) {
      setStatusMessage(tWith('merge.unknownFields', { fields: unknownFields.join(', ') }));
    }
    setExporting(true);
    try {
      for (let index = 0; index < source.records.length; index += 1) {
        await exportRecordAt(index);
      }
      setStatusMessage(tWith('merge.exportedAll', { count: source.records.length }));
    } catch {
      setStatusMessage(t('status.exportFailed'));
    } finally {
      setExporting(false);
    }
  }, [exportRecordAt, exporting, setStatusMessage, source, t, tWith, unknownFields]);

  /** Export all records concatenated into one multi-page PDF bundle. */
  const exportCombinedPdf = useCallback(async () => {
    if (!source || exporting) return;
    setExporting(true);
    try {
      const { exportMergedCombinedPdfBytes } = await import('../core/pdf/exportPdf');
      const records = source.records.map((target, index) => {
        const payload = buildRecordExportPayload(target);
        return {
          title: mergeFileTitle(title, source, index),
          doc: payload.doc,
          comments: payload.comments,
          pageSetup: payload.pageSetup,
          sources,
        };
      });
      const bytes = await exportMergedCombinedPdfBytes(
        records,
        title.trim() || 'Mail Merge Bundle',
        { author, sources },
      );
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const fileName = `${sanitizeFilename(title)}-seriendruck.pdf`;
      downloadBlob(new Blob([copy.buffer], { type: 'application/pdf' }), fileName);
      setStatusMessage(tWith('merge.exportedBundlePdf', { count: source.records.length }));
    } catch {
      setStatusMessage(t('status.exportFailed'));
    } finally {
      setExporting(false);
    }
  }, [author, buildRecordExportPayload, exporting, setStatusMessage, source, sources, t, tWith, title]);

  /** Export each record as an individual DOCX packaged in a single client-side ZIP. */
  const exportDocxZip = useCallback(async () => {
    if (!source || exporting) return;
    setExporting(true);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const usedNames = new Set<string>();
      for (let index = 0; index < source.records.length; index += 1) {
        const payload = buildRecordExportPayload(source.records[index]);
        const { blob, fileName } = await buildExportFile({
          format: 'docx',
          title: mergeFileTitle(title, source, index),
          doc: payload.doc,
          comments: payload.comments,
          pageSetup: payload.pageSetup,
          author,
          sources,
          cleanExport,
        });
        let entryName = fileName;
        let suffix = 2;
        while (usedNames.has(entryName)) {
          entryName = fileName.replace(/\.docx$/i, `-${suffix}.docx`);
          suffix += 1;
        }
        usedNames.add(entryName);
        zip.file(entryName, await blob.arrayBuffer());
      }
      const archive = await zip.generateAsync({ type: 'blob' });
      const zipName = `${sanitizeFilename(title)}-serienbriefe-docx.zip`;
      downloadBlob(archive, zipName);
      setStatusMessage(tWith('merge.exportedBundleZip', { count: source.records.length }));
    } catch {
      setStatusMessage(t('status.exportFailed'));
    } finally {
      setExporting(false);
    }
  }, [author, buildRecordExportPayload, cleanExport, exporting, setStatusMessage, source, t, tWith, title]);

  const navigate = useCallback(
    (delta: number) => {
      if (!source) return;
      const total = source.records.length;
      setRecordIndex((current) => (current + delta + total) % total);
    },
    [source],
  );

  return {
    source,
    sourceError,
    unknownFields,
    navigatorOpen,
    previewActive,
    recordIndex,
    format,
    exporting,
    projectedDoc,
    projectedPageSetup,
    setFormat,
    setPreviewActive,
    togglePreview,
    setRecordIndex,
    loadSource,
    loadSourceText,
    loadSampleSource,
    clearSource,
    openNavigator,
    closeNavigator,
    insertField,
    exportRecord,
    exportAllRecords,
    exportCombinedPdf,
    exportDocxZip,
    navigate,
  };
}

/** The mail merge session, as the hook hands it over. */
export type MailMerge = ReturnType<typeof useMailMerge>;
