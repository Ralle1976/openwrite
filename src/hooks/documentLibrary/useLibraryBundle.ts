/**
 * The backup bundle of the local document library.
 *
 * Downloads every entry as one JSON bundle and refills the library from a
 * backup file without overwriting what already stands.
 */
import { useCallback, type Dispatch, type SetStateAction } from 'react';
import { normalizeLibraryEntries, type LibraryEntry } from '../../core/documentLibrary';
import { exportLibraryBundle, importLibraryBundle, libraryBundleFileName } from '../../core/libraryBundle';
import { downloadBlob } from '../../core/sessionStore';
import { useI18n } from '../../i18n/context';

interface UseLibraryBundleArgs {
  entries: LibraryEntry[];
  setNextEntries: (next: LibraryEntry[]) => void;
  setStatusMessage: Dispatch<SetStateAction<string>>;
}

/** The bundle export and import of the library, as useDocumentLibrary consumes them. */
export function useLibraryBundle({ entries, setNextEntries, setStatusMessage }: UseLibraryBundleArgs) {
  const { t, tWith } = useI18n();

  /** Download every entry as the one backup bundle. */
  const exportBundle = useCallback(() => {
    const text = exportLibraryBundle(entries);
    downloadBlob(new Blob([text], { type: 'application/json' }), libraryBundleFileName());
    setStatusMessage(tWith('library.exported', { count: entries.length }));
  }, [entries, setStatusMessage, tWith]);

  /**
   * Refill the library from a backup file: entries already standing stay,
   * the backup adds what the library does not know yet — nothing that
   * stands is overwritten.
   */
  const importBundle = useCallback(
    async (file: File) => {
      const text = await file.text();
      const result = importLibraryBundle(text);
      if (!result.ok) {
        setStatusMessage(t(result.error));
        return;
      }
      const known = new Set(entries.map((entry) => entry.id));
      const fresh = result.entries.filter((entry) => !known.has(entry.id));
      if (fresh.length === 0) {
        setStatusMessage(t('library.importNone'));
        return;
      }
      setNextEntries(normalizeLibraryEntries([...fresh, ...entries]));
      setStatusMessage(tWith('library.imported', { count: fresh.length }));
    },
    [entries, setNextEntries, setStatusMessage, t, tWith],
  );

  return { exportBundle, importBundle };
}
