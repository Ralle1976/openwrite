import { describe, expect, it, vi } from 'vitest';
import {
  MAX_ENTRY_DOC_CHARS,
  MAX_LIBRARY_ENTRIES,
  createLibraryEntry,
  createLibraryStore,
  normalizeLibraryEntries,
} from '../src/core/documentLibrary';
import { SidecarDepthError } from '../src/core/importGuards';
import type { LibraryEntry } from '../src/core/documentLibrary';
import type { AsyncKeyValueBackend } from '../src/core/sessionStore';
import { KEEP_SETTING_KEY } from '../src/core/keepSetting';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { TipTapNode } from '../src/types/document';

/** A backend that never touches a browser: a map behind get and set. */
const memoryBackend = (): AsyncKeyValueBackend => {
  const map = new Map<string, unknown>();
  return {
    name: 'memory',
    async get(key) {
      return map.get(key) as never;
    },
    async set(key, value) {
      map.set(key, value);
    },
  };
};

/** The switch of the keeping, stood for one test through a window stub. */
const keepOn = () => {
  const storage = {
    getItem: (key: string) => (key === KEEP_SETTING_KEY ? 'on' : null),
    setItem: () => {},
    removeItem: () => {},
  };
  vi.stubGlobal('window', { localStorage: storage });
};

const entry = (over: Partial<LibraryEntry> = {}): LibraryEntry => ({
  id: 'lib-1',
  title: 'Notes',
  doc: { type: 'doc', content: [{ type: 'paragraph' }] },
  comments: [],
  pageSetup: DEFAULT_PAGE_SETUP,
  sources: [],
  wordCount: 3,
  createdAt: '2026-01-01T09:00:00.000Z',
  updatedAt: '2026-01-02T09:00:00.000Z',
  ...over,
});

describe('normalizeLibraryEntries', () => {
  it('keeps usable entries and drops the rest', () => {
    const kept = normalizeLibraryEntries([
      entry(),
      null,
      entry({ id: 'spaced id' }),
      { id: 'lib-2' },
      42,
    ]);
    expect(kept.map((e) => e.id)).toEqual(['lib-1']);
  });

  it('sorts newest first and caps the list', () => {
    const raw = Array.from({ length: MAX_LIBRARY_ENTRIES + 5 }, (_, i) =>
      entry({ id: `lib-${i + 1}`, updatedAt: `2026-01-${String((i % 28) + 1).padStart(2, '0')}T09:00:00.000Z` }),
    );
    const kept = normalizeLibraryEntries(raw);
    expect(kept.length).toBeLessThanOrEqual(MAX_LIBRARY_ENTRIES);
    for (let i = 1; i < kept.length; i += 1) {
      expect(kept[i - 1]!.updatedAt >= kept[i]!.updatedAt).toBe(true);
    }
  });

  it('clamps the title and the word count of an entry', () => {
    const kept = normalizeLibraryEntries([
      entry({ title: 'x'.repeat(500), wordCount: -4 }),
    ]);
    expect(kept[0]?.title).toHaveLength(200);
    expect(kept[0]?.wordCount).toBe(0);
  });

  it('caps the stored document size of an entry', () => {
    const big = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'y'.repeat(MAX_ENTRY_DOC_CHARS) }] }] };
    const kept = normalizeLibraryEntries([entry({ doc: big })]);
    expect(kept).toHaveLength(0);
  });
});

describe('createLibraryStore', () => {
  it('answers with the fallback while the keeping stands off', () => {
    const store = createLibraryStore(memoryBackend());
    return store.load().then((result) => {
      expect(result.value).toEqual([]);
    });
  });

  it('roundtrips entries through the memory backend', async () => {
    keepOn();
    const backend = memoryBackend();
    const store = createLibraryStore(backend);
    await store.save([entry({ id: 'lib-5' })]);
    const after = await store.load();
    expect(after.value.map((e) => e.id)).toEqual(['lib-5']);
  });

  it('rejects documents nested deeper than 64 levels (33+ list levels) on save instead of silently dropping on load (#69 R3)', async () => {
    keepOn();
    let list: TipTapNode = {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Deep list item' }],
    };
    for (let i = 0; i < 33; i += 1) {
      list = { type: 'bulletList', content: [{ type: 'listItem', content: [list] }] };
    }
    const deepDoc: TipTapNode = { type: 'doc', content: [list] };

    expect(() =>
      createLibraryEntry({
        title: 'Nested Lists',
        doc: deepDoc,
        comments: [],
        pageSetup: DEFAULT_PAGE_SETUP,
        sources: [],
        wordCount: 3,
      }),
    ).toThrow(SidecarDepthError);

    const backend = memoryBackend();
    const store = createLibraryStore(backend);
    const saved = await store.save([entry({ id: 'lib-deep', doc: deepDoc })]);
    expect(saved.ok).toBe(false);
    expect(saved.error).toBeInstanceOf(SidecarDepthError);
    const loaded = await store.load();
    expect(loaded.value).toEqual([]);
  });
});
