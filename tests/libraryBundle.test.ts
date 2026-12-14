import { describe, expect, it } from 'vitest';
import {
  LIBRARY_BUNDLE_KIND,
  LIBRARY_BUNDLE_VERSION,
  MAX_BUNDLE_TEXT_CHARS,
  exportLibraryBundle,
  importLibraryBundle,
  libraryBundleFileName,
} from '../src/core/libraryBundle';
import type { LibraryEntry } from '../src/core/documentLibrary';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';

const entry = (over: Partial<LibraryEntry> = {}): LibraryEntry => ({
  id: 'lib-1',
  title: 'Quarterly',
  doc: { type: 'doc', content: [{ type: 'paragraph' }] },
  comments: [],
  pageSetup: DEFAULT_PAGE_SETUP,
  sources: [],
  wordCount: 12,
  createdAt: '2026-01-01T09:00:00.000Z',
  updatedAt: '2026-01-02T09:00:00.000Z',
  ...over,
});

describe('exportLibraryBundle', () => {
  it('names the bundle as an OpenWrite library backup of this schema', () => {
    const text = exportLibraryBundle([entry()]);
    const parsed = JSON.parse(text);
    expect(parsed.kind).toBe(LIBRARY_BUNDLE_KIND);
    expect(parsed.version).toBe(LIBRARY_BUNDLE_VERSION);
    expect(parsed.entries).toHaveLength(1);
  });

});
describe('importLibraryBundle', () => {
  it('reads a bundle it wrote itself', () => {
    const text = exportLibraryBundle([entry(), entry({ id: 'lib-2' })]);
    const result = importLibraryBundle(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entries).toHaveLength(2);
    expect(result.entries[0]?.title).toBe('Quarterly');
  });

  it('refuses a foreign payload by its kind', () => {
    const other = JSON.stringify({ kind: 'other.kind', version: 1, entries: [] });
    expect(importLibraryBundle(other)).toEqual({ ok: false, error: 'library.bundleWrongKind' });
  });

  it('refuses a version another build wrote', () => {
    const future = JSON.stringify({
      kind: LIBRARY_BUNDLE_KIND,
      version: LIBRARY_BUNDLE_VERSION + 1,
      entries: [],
    });
    expect(importLibraryBundle(future)).toEqual({ ok: false, error: 'library.bundleWrongVersion' });
  });

  it('refuses hostile text before it parses', () => {
    const giant = 'x'.repeat(MAX_BUNDLE_TEXT_CHARS + 1);
    expect(importLibraryBundle(giant)).toEqual({ ok: false, error: 'library.bundleTooLarge' });
    expect(importLibraryBundle('{not json')).toEqual({ ok: false, error: 'library.bundleNotJson' });
  });

  it('refuses a backup carrying more documents than the cap holds', () => {
    const entries = Array.from({ length: 51 }, (_, i) =>
      entry({ id: `lib-${i + 1}` }),
    );
    const packed = JSON.stringify({
      kind: LIBRARY_BUNDLE_KIND,
      version: LIBRARY_BUNDLE_VERSION,
      exportedAt: '2026-01-03T08:00:00.000Z',
      entries,
    });
    expect(importLibraryBundle(packed)).toEqual({
      ok: false,
      error: 'library.bundleTooManyEntries',
    });
  });

  it('drops unusable entries and keeps the rest', () => {
    const text = exportLibraryBundle([entry({ id: 'not safe!' }), entry({ id: 'lib-9' })]);
    const result = importLibraryBundle(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entries.map((e) => e.id)).toEqual(['lib-9']);
  });

  it('stamps the suggested file name with the day', () => {
    expect(libraryBundleFileName(new Date('2026-01-03T08:00:00Z'))).toBe(
      'openwrite-library-2026-01-03.json',
    );
  });
});
