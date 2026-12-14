/**
 * The source side of the mail merge session.
 *
 * Owns the parsed source, its failure, the record navigator state and the
 * loaders that fill them; the document side stays in useMailMerge.
 */
import { useCallback, useMemo, useState } from 'react';
import { SAMPLE_MERGE_CSV } from '../../core/templates';
import {
  MergeSourceError,
  detectMergeSourceType,
  parseMergeSource,
  readMergeSourceFile,
  type MergeSource,
  type MergeSourceErrorCode,
  type MergeSourceFile,
  type MergeSourceType,
} from '../../core/mailMergeSource';
import { useI18n } from '../../i18n/context';
import type { TranslationKey } from '../../i18n/types';

/** Why a source ended the import, worded for the alert of the source modal. */
const MERGE_ERROR_KEYS: Record<MergeSourceErrorCode, TranslationKey> = {
  tooLarge: 'merge.error.tooLarge',
  empty: 'merge.error.empty',
  noRecords: 'merge.error.noRecords',
  unreadable: 'merge.error.unreadable',
  semicolonHeader: 'merge.error.semicolonHeader',
  semicolonRow: 'merge.error.semicolonRow',
  duplicateField: 'merge.error.duplicateField',
  emptyField: 'merge.error.emptyField',
  invalidField: 'merge.error.invalidField',
  rowLength: 'merge.error.rowLength',
  invalidJson: 'merge.error.invalidJson',
  jsonNotArray: 'merge.error.jsonNotArray',
  jsonRecord: 'merge.error.jsonRecord',
  jsonValue: 'merge.error.jsonValue',
  tooManyRecords: 'merge.error.tooManyRecords',
};

interface UseMergeSourceArgs {
  setStatusMessage: (message: string) => void;
  /** Runs when the record navigator opens: its place above the sheet is taken. */
  onNavigatorOpen?: () => void;
}

/** The source state of the mail merge session, as useMailMerge consumes it. */
export function useMergeSource({ setStatusMessage, onNavigatorOpen }: UseMergeSourceArgs) {
  const { tWith } = useI18n();
  const [source, setSource] = useState<MergeSource | null>(null);
  const [failure, setFailure] = useState<MergeSourceError | null>(null);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [previewActive, setPreviewActive] = useState(true);
  const [recordIndex, setRecordIndex] = useState(0);

  const sourceError = useMemo(
    () => (failure ? tWith(MERGE_ERROR_KEYS[failure.code], failure.vars) : null),
    [failure, tWith],
  );

  const applyLoadedSource = useCallback(
    (parsed: MergeSource) => {
      setSource(parsed);
      setFailure(null);
      setRecordIndex(0);
      setPreviewActive(true);
      setStatusMessage(
        tWith('merge.loaded', { records: parsed.records.length, fields: parsed.fieldNames.length }),
      );
    },
    [setStatusMessage, tWith],
  );

  const loadSource = useCallback(
    async (file: MergeSourceFile, type: MergeSourceType) => {
      try {
        const parsed = await readMergeSourceFile(file, type);
        applyLoadedSource(parsed);
      } catch (error) {
        // The modal shows the reason in its alert; the template and a source loaded before stay.
        setFailure(error instanceof MergeSourceError ? error : new MergeSourceError('unreadable'));
      }
    },
    [applyLoadedSource],
  );

  const loadSourceText = useCallback(
    (text: string, preferredType?: MergeSourceType, openBar = false): boolean => {
      try {
        const sourceType = preferredType ?? detectMergeSourceType(text);
        const parsed = parseMergeSource(text, sourceType);
        applyLoadedSource(parsed);
        if (openBar) {
          onNavigatorOpen?.();
          setNavigatorOpen(true);
        }
        return true;
      } catch (error) {
        setFailure(error instanceof MergeSourceError ? error : new MergeSourceError('unreadable'));
        return false;
      }
    },
    [applyLoadedSource, onNavigatorOpen],
  );

  const loadSampleSource = useCallback(
    (openBar = true): boolean => loadSourceText(SAMPLE_MERGE_CSV, 'csv', openBar),
    [loadSourceText],
  );

  const clearSource = useCallback(() => {
    setSource(null);
    setFailure(null);
    setNavigatorOpen(false);
    setPreviewActive(true);
    setRecordIndex(0);
  }, []);

  const closeNavigator = useCallback(() => setNavigatorOpen(false), []);

  const openNavigator = useCallback(() => {
    if (!source) return;
    onNavigatorOpen?.();
    setNavigatorOpen(true);
  }, [source, onNavigatorOpen]);

  const togglePreview = useCallback(() => {
    setPreviewActive((prev) => !prev);
  }, []);

  return {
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
  };
}
