/**
 * The backup bundle of the document library.
 *
 * One JSON file carries every entry of the library: exported it travels to
 * another browser, imported it refills the library — validated by the same
 * normalizer the store reads through, so nothing enters that the library
 * could not read back. Foreign payloads and hostile sizes fail with an
 * error key the interface translates.
 */
import {
  MAX_LIBRARY_ENTRIES,
  normalizeLibraryEntries,
  type LibraryEntry,
} from './documentLibrary';

/** The kind the bundle names itself as, so a foreign file is refused early. */
export const LIBRARY_BUNDLE_KIND = 'openwrite.library.bundle';

/** The version of the bundle schema this build writes and reads. */
export const LIBRARY_BUNDLE_VERSION = 1;

/** The text of a bundle is capped before parsing, so a giant file dies cheap. */
export const MAX_BUNDLE_TEXT_CHARS = 25_165_824; // 24 MiB

/** Why an import was refused — an error key the interface translates. */
export type LibraryBundleImportError =
  | 'library.bundleTooLarge'
  | 'library.bundleNotJson'
  | 'library.bundleWrongKind'
  | 'library.bundleWrongVersion'
  | 'library.bundleTooManyEntries';

/** The bundle as it stands in the file: kind, version and the entries. */
export interface LibraryBundle {
  kind: typeof LIBRARY_BUNDLE_KIND;
  version: number;
  exportedAt: string;
  entries: LibraryEntry[];
}

/** The result of an import: the entries, or the key of the refusal. */
export type LibraryBundleImportResult =
  | { ok: true; entries: LibraryEntry[] }
  | { ok: false; error: LibraryBundleImportError };

/** The JSON text of the bundle a download carries. */
export function exportLibraryBundle(entries: readonly LibraryEntry[]): string {
  const bundle: LibraryBundle = {
    kind: LIBRARY_BUNDLE_KIND,
    version: LIBRARY_BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    entries: entries.map((entry) => ({ ...entry })),
  };
  return JSON.stringify(bundle, null, 2);
}

/** A suggested file name for the bundle, stamped with the day. */
export function libraryBundleFileName(now = new Date()): string {
  const stamp = now.toISOString().slice(0, 10);
  return `openwrite-library-${stamp}.json`;
}

/**
 * Read a bundle: the caps are checked before the parse, the kind and the
 * version before the entries, and the entries pass through the normalizer
 * the store itself uses — hostile shapes and foreign payloads never reach
 * the library.
 */
export function importLibraryBundle(text: string): LibraryBundleImportResult {
  if (text.length > MAX_BUNDLE_TEXT_CHARS) return { ok: false, error: 'library.bundleTooLarge' };

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'library.bundleNotJson' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'library.bundleWrongKind' };
  }
  const bundle = parsed as Partial<LibraryBundle>;
  if (bundle.kind !== LIBRARY_BUNDLE_KIND) return { ok: false, error: 'library.bundleWrongKind' };
  if (bundle.version !== LIBRARY_BUNDLE_VERSION) {
    return { ok: false, error: 'library.bundleWrongVersion' };
  }

  // More entries than the cap holds means the file was written by a foreign
  // hand: refuse it instead of silently dropping documents.
  if (Array.isArray(bundle.entries) && bundle.entries.length > MAX_LIBRARY_ENTRIES) {
    return { ok: false, error: 'library.bundleTooManyEntries' };
  }
  return { ok: true, entries: normalizeLibraryEntries(bundle.entries) };
}
