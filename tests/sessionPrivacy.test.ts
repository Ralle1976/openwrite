import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEEP_SETTING_KEY, isKeepingOn, setKeepingOn } from '../src/core/keepSetting';
import {
  createLocalSessionStore,
  type AsyncKeyValueBackend,
  type StorageLike,
} from '../src/core/sessionStore';
import { DOCUMENT_KEY, TITLE_KEY } from '../src/core/sessionKeys';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function createMemoryIdbBackend(): AsyncKeyValueBackend & {
  data: Map<string, unknown>;
  calls: number;
} {
  const data = new Map<string, unknown>();
  let calls = 0;
  return {
    name: 'indexeddb',
    get data() {
      return data;
    },
    get calls() {
      return calls;
    },
    async get<T>(key: string) {
      calls += 1;
      return data.get(key) as T | undefined;
    },
    async set<T>(key: string, value: T) {
      calls += 1;
      data.set(key, value);
    },
  };
}

/** Stub the window with the given storage so keepSetting reads it. */
function stubWindow(storage: StorageLike | null): void {
  vi.stubGlobal('window', storage === null ? {} : { localStorage: storage });
}

beforeEach(() => {
  vi.unstubAllGlobals();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('keepSetting (strict opt-in)', () => {
  it('is off when no entry exists — the default of a browser that was never asked', () => {
    stubWindow(createMemoryStorage());
    expect(isKeepingOn()).toBe(false);
  });

  it('is off for any value that is not exactly "on"', () => {
    for (const value of ['off', 'true', '1', '', ' on']) {
      stubWindow(createMemoryStorage({ [KEEP_SETTING_KEY]: value }));
      expect(isKeepingOn()).toBe(false);
    }
  });

  it('is on only for the entry "on"', () => {
    stubWindow(createMemoryStorage({ [KEEP_SETTING_KEY]: 'on' }));
    expect(isKeepingOn()).toBe(true);
  });

  it('is off where storage cannot be read', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('restricted');
        },
        setItem: () => undefined,
        removeItem: () => undefined,
      },
    });
    expect(isKeepingOn()).toBe(false);
  });

  it('is off where there is no window', () => {
    expect(isKeepingOn()).toBe(false);
  });

  it('turning on writes the entry "on", turning off takes the entry away', () => {
    const storage = createMemoryStorage();
    stubWindow(storage);
    setKeepingOn(true);
    expect(storage.getItem(KEEP_SETTING_KEY)).toBe('on');
    setKeepingOn(false);
    expect(storage.getItem(KEEP_SETTING_KEY)).toBeNull();
  });

  it('turning the switch never throws where storage is restricted', () => {
    stubWindow(null);
    expect(() => setKeepingOn(true)).not.toThrow();
    expect(() => setKeepingOn(false)).not.toThrow();
  });
});

describe('createLocalSessionStore with the keeping off', () => {
  it('a save writes nothing and reports a skipped write', async () => {
    stubWindow(createMemoryStorage());
    const backend = createMemoryIdbBackend();
    const storage = createMemoryStorage();

    const store = createLocalSessionStore<unknown>({
      key: DOCUMENT_KEY,
      fallback: { type: 'doc', content: [] },
      backend,
      localStorage: storage,
    });

    const result = await store.save({ type: 'doc', content: [{ type: 'text' }] });
    expect(result).toEqual({ ok: true, kept: false, backend: 'memory' });
    expect(backend.data.size).toBe(0);
    expect(backend.calls).toBe(0);
  });

  it('a load answers with the fallback and never touches the backend', async () => {
    stubWindow(createMemoryStorage());
    const backend = createMemoryIdbBackend();
    backend.data.set(DOCUMENT_KEY, { type: 'doc', content: [{ type: 'text', text: 'Left over' }] });

    const store = createLocalSessionStore<unknown>({
      key: DOCUMENT_KEY,
      fallback: 'FALLBACK',
      backend,
      localStorage: createMemoryStorage(),
    });

    const result = await store.load();
    expect(result.value).toBe('FALLBACK');
    expect(result.migrated).toBe(false);
    expect(result.backend).toBe('memory');
    expect(backend.calls).toBe(0);
  });

  it('readSync answers with the fallback even where a legacy entry stands', () => {
    stubWindow(createMemoryStorage());
    const storage = createMemoryStorage({
      [TITLE_KEY]: JSON.stringify('Confidential title'),
    });

    const store = createLocalSessionStore<string>({
      key: TITLE_KEY,
      fallback: 'Untitled',
      serialize: (v) => v,
      deserialize: (raw) => raw,
      backend: null,
      idbFactory: null,
      localStorage: storage,
    });

    expect(store.readSync()).toBe('Untitled');
    // The legacy entry stays until the discard sweeps it: nothing was read.
    expect(storage.getItem(TITLE_KEY)).toBe(JSON.stringify('Confidential title'));
  });

  it('a legacy entry is not migrated into IndexedDB while the keeping stands off', async () => {
    stubWindow(createMemoryStorage());
    const backend = createMemoryIdbBackend();
    const storage = createMemoryStorage({ [TITLE_KEY]: JSON.stringify('Legacy') });

    const store = createLocalSessionStore<string>({
      key: TITLE_KEY,
      fallback: 'Untitled',
      serialize: (v) => v,
      deserialize: (raw) => raw,
      backend,
      localStorage: storage,
    });

    const result = await store.load();
    expect(result.migrated).toBe(false);
    expect(backend.data.size).toBe(0);
    // The legacy entry itself stays standing until the discard sweeps it.
    expect(storage.getItem(TITLE_KEY)).not.toBeNull();
  });

  it('with the keeping on, the store writes and reads as before', async () => {
    stubWindow(createMemoryStorage({ [KEEP_SETTING_KEY]: 'on' }));
    const backend = createMemoryIdbBackend();
    const store = createLocalSessionStore<string>({
      key: TITLE_KEY,
      fallback: 'Untitled',
      serialize: (v) => v,
      deserialize: (raw) => raw,
      backend,
      localStorage: createMemoryStorage(),
    });

    const saveResult = await store.save('Kept title');
    expect(saveResult.ok).toBe(true);
    expect(saveResult.kept).not.toBe(false);
    expect(backend.data.get(TITLE_KEY)).toBe('Kept title');

    const loaded = await store.load();
    expect(loaded.value).toBe('Kept title');
  });
});
