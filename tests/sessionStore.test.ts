import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createLocalSessionStore,
  type AsyncKeyValueBackend,
  type StorageLike,
} from '../src/core/sessionStore';
import { KEEP_SETTING_KEY } from '../src/core/keepSetting';

function createMemoryStorage(initial: Record<string, string> = {}, maxBytes?: number): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      if (maxBytes !== undefined && value.length > maxBytes) {
        throw new Error('QuotaExceededError');
      }
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

function createMemoryIdbBackend(): AsyncKeyValueBackend & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    name: 'indexeddb',
    data,
    async get<T>(key: string) {
      return data.get(key) as T | undefined;
    },
    async set<T>(key: string, value: T) {
      data.set(key, value);
    },
  };
}

// The session stores are gated by the opt-in switch of the keeping: the
// tests stub the window with a memory storage that carries the entry 'on',
// so the stores touch their backends the way a browser with the keeping on
// does.
let keepStorage: StorageLike;
beforeEach(() => {
  keepStorage = createMemoryStorage({ [KEEP_SETTING_KEY]: 'on' });
  vi.stubGlobal('window', { localStorage: keepStorage });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createLocalSessionStore (IndexedDB + localStorage migration)', () => {
  it('migrates legacy localStorage data into IndexedDB and removes the legacy key', async () => {
    const legacyDoc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Migrated' }] }] };
    const localStorage = createMemoryStorage({
      'openwrite.document.v1': JSON.stringify(legacyDoc),
    });
    const backend = createMemoryIdbBackend();

    const store = createLocalSessionStore({
      key: 'openwrite.document.v1',
      fallback: { type: 'doc', content: [] },
      backend,
      localStorage,
    });

    const loaded = await store.load();
    expect(loaded).toEqual({
      value: legacyDoc,
      migrated: true,
      backend: 'indexeddb',
    });
    expect(backend.data.get('openwrite.document.v1')).toEqual(legacyDoc);
    expect(localStorage.getItem('openwrite.document.v1')).toBeNull();
  });

  it('persists large (>6MB) payloads in IndexedDB without hitting localStorage 5MB quota', async () => {
    const largeImageData = 'x'.repeat(6 * 1024 * 1024);
    const largeDoc = { type: 'doc', image: largeImageData };
    const localStorage = createMemoryStorage({}, 5 * 1024 * 1024);
    const backend = createMemoryIdbBackend();
    const onQuotaError = vi.fn();

    const store = createLocalSessionStore({
      key: 'openwrite.document.v1',
      fallback: { type: 'doc', image: '' },
      backend,
      localStorage,
      onQuotaError,
    });

    const saveResult = await store.save(largeDoc);
    expect(saveResult.ok).toBe(true);
    expect(saveResult.backend).toBe('indexeddb');
    expect(onQuotaError).not.toHaveBeenCalled();

    const loaded = await store.load();
    expect(loaded.value).toEqual(largeDoc);
    expect(loaded.migrated).toBe(false);
  });

  it('falls back to localStorage when IndexedDB is unavailable and reports quota errors', async () => {
    const localStorage = createMemoryStorage({}, 100);
    const onQuotaError = vi.fn();

    const store = createLocalSessionStore({
      key: 'openwrite.title.v1',
      fallback: 'Untitled',
      normalize: (raw) => (typeof raw === 'string' && raw.trim() ? raw : 'Untitled'),
      serialize: (v) => v,
      deserialize: (raw) => raw,
      backend: null,
      idbFactory: null,
      localStorage,
      onQuotaError,
    });

    expect(await store.save('Valid Title')).toEqual({
      ok: true,
      backend: 'localStorage',
    });
    expect((await store.load()).value).toBe('Valid Title');

    const oversized = 'A'.repeat(250);
    const failResult = await store.save(oversized);
    expect(failResult.ok).toBe(false);
    expect(failResult.backend).toBe('localStorage');
    expect(onQuotaError).toHaveBeenCalledTimes(1);
  });
});
