/**
 * Entry mutations of the local document library.
 *
 * Renames, duplicates and deletes entries of the list; the active entry
 * renames the open document with it.
 */
import { useCallback, type Dispatch, type SetStateAction } from 'react';
import { createLibraryEntry, type LibraryEntry } from '../../core/documentLibrary';
import { useI18n } from '../../i18n/context';

interface UseLibraryEntriesArgs {
  entries: LibraryEntry[];
  activeEntryId: string | null;
  setNextEntries: (next: LibraryEntry[]) => void;
  setActiveEntryId: Dispatch<SetStateAction<string | null>>;
  setTitle: Dispatch<SetStateAction<string>>;
}

/** The entry mutations of the library, as useDocumentLibrary consumes them. */
export function useLibraryEntries({
  entries,
  activeEntryId,
  setNextEntries,
  setActiveEntryId,
  setTitle,
}: UseLibraryEntriesArgs) {
  const { t, tWith } = useI18n();

  /** Rename an entry; the active one renames the open document with it. */
  const renameEntry = useCallback(
    (id: string, nextTitle: string) => {
      const clean = nextTitle.trim().slice(0, 200);
      const now = new Date().toISOString();
      setNextEntries(
        entries.map((entry) =>
          entry.id === id ? { ...entry, title: clean, updatedAt: now } : entry,
        ),
      );
      if (activeEntryId === id) setTitle(clean);
    },
    [activeEntryId, entries, setNextEntries, setTitle],
  );

  /** A duplicate is a fresh entry with the same document and a new name. */
  const duplicateEntry = useCallback(
    (id: string) => {
      const source = entries.find((entry) => entry.id === id);
      if (!source) return;
      const copy = createLibraryEntry({
        title: tWith('library.duplicateSuffix', { name: source.title || t('library.untitled') }),
        doc: source.doc,
        comments: source.comments.map((c) => ({ ...c })),
        pageSetup: source.pageSetup,
        sources: source.sources.map((s) => ({ ...s })),
        wordCount: source.wordCount,
      });
      setNextEntries([copy, ...entries]);
    },
    [entries, setNextEntries, t, tWith],
  );

  /** Deleting an entry takes it out of the list and out of the browser. */
  const deleteEntry = useCallback(
    (id: string) => {
      setNextEntries(entries.filter((entry) => entry.id !== id));
      setActiveEntryId((prev) => (prev === id ? null : prev));
    },
    [entries, setNextEntries],
  );

  return { renameEntry, duplicateEntry, deleteEntry };
}
