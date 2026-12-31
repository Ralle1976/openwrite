import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIBRARY_STORE_KEY } from '../src/core/documentLibrary';
import { KEEP_SETTING_KEY } from '../src/core/keepSetting';
import {
  SESSION_CONTENT_KEYS,
  discardStoredSession,
} from '../src/core/sessionDiscard';
import {
  COMMENTS_KEY,
  DOCUMENT_KEY,
  DOCUMENT_RECOVERY_KEY,
  PAGE_SETUP_KEY,
  PROOFING_KEY,
  TITLE_KEY,
  TRACK_CHANGES_KEY,
} from '../src/core/sessionKeys';
import { createIndexedDbBackend, type StorageLike } from '../src/core/sessionStore';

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

describe('discardStoredSession', () => {
  it('removes every content key from the storage and leaves preferences', async () => {
    const storage = createMemoryStorage({
      [DOCUMENT_KEY]: '{"type":"doc"}',
      [TITLE_KEY]: '"Title"',
      [COMMENTS_KEY]: '[]',
      [PAGE_SETUP_KEY]: '{}',
      [PROOFING_KEY]: '{}',
      [TRACK_CHANGES_KEY]: '{}',
      [DOCUMENT_RECOVERY_KEY]: '{"type":"doc"}',
      'openwrite:locale': 'de',
      'openwrite:tourSeen': '1',
      [KEEP_SETTING_KEY]: 'on',
    });
    stubWindow(storage);

    await discardStoredSession();

    for (const key of SESSION_CONTENT_KEYS) {
      expect(storage.getItem(key)).toBeNull();
    }
    // Preferences and the switch itself survive the plain discard.
    expect(storage.getItem('openwrite:locale')).toBe('de');
    expect(storage.getItem('openwrite:tourSeen')).toBe('1');
    expect(storage.getItem(KEEP_SETTING_KEY)).toBe('on');
  });

  it('with clearsKeepSwitch the entry of the switch goes too', async () => {
    const storage = createMemoryStorage({
      [DOCUMENT_KEY]: '{"type":"doc"}',
      [KEEP_SETTING_KEY]: 'on',
    });
    stubWindow(storage);

    await discardStoredSession(true);

    expect(storage.getItem(DOCUMENT_KEY)).toBeNull();
    expect(storage.getItem(KEEP_SETTING_KEY)).toBeNull();
  });

  it('takes the local storage copy of the library too — where IndexedDB fails, the entries live there', async () => {
    const storage = createMemoryStorage({
      [LIBRARY_STORE_KEY]: '[{"id":"entry-1","title":"Kept letter"}]',
      'openwrite:locale': 'en',
    });
    stubWindow(storage);

    await discardStoredSession(true);

    expect(SESSION_CONTENT_KEYS).toContain(LIBRARY_STORE_KEY);
    expect(storage.getItem(LIBRARY_STORE_KEY)).toBeNull();
    expect(storage.getItem('openwrite:locale')).toBe('en');
  });

  it('resolves where there is no storage and no IndexedDB at all', async () => {
    stubWindow(null);
    await expect(discardStoredSession()).resolves.toBeUndefined();
  });

  it('leaves a browser without the database without creating one', async () => {
    const databases = vi.fn().mockResolvedValue([]);
    const open = vi.fn();
    vi.stubGlobal('indexedDB', { databases, open });
    stubWindow(createMemoryStorage());

    await discardStoredSession();

    // A sweep of a browser that never held a session creates nothing.
    expect(open).not.toHaveBeenCalled();
  });

  it('empties a database that stands and takes it away', async () => {
    const cleared: string[] = [];
    const deleted: string[] = [];
    const db = {
      objectStoreNames: { contains: () => true },
      close: vi.fn(),
      transaction: () => ({
        objectStore: () => ({
          clear: () => {
            cleared.push('kv');
            queueMicrotask(() => clearRequest.onsuccess?.());
          },
        }),
      }),
    };
    const clearRequest: { onsuccess?: () => void; onerror?: () => void } = {};
    const openRequest: { onsuccess?: () => void; onerror?: () => void; onupgradeneeded?: () => void; result: unknown } = {
      result: db,
    };
    vi.stubGlobal('indexedDB', {
      databases: vi.fn().mockResolvedValue([{ name: 'openwrite.session.v1', version: 1 }]),
      open: () => {
        queueMicrotask(() => openRequest.onsuccess?.());
        return openRequest;
      },
      deleteDatabase: (name: string) => {
        deleted.push(name);
        return {};
      },
    });
    stubWindow(createMemoryStorage());

    await discardStoredSession();

    expect(cleared).toEqual(['kv']);
    expect(deleted).toEqual(['openwrite.session.v1']);
  });

  it('sweeps the library database beside the session database', async () => {
    const cleared: string[] = [];
    const deleted: string[] = [];
    const makeOpenRequest = (name: string) => {
      const clearRequest: { onsuccess?: () => void } = {};
      const db = {
        objectStoreNames: { contains: () => true },
        close: vi.fn(),
        transaction: () => ({
          objectStore: () => ({
            clear: () => {
              cleared.push(name);
              queueMicrotask(() => clearRequest.onsuccess?.());
            },
          }),
        }),
      };
      const request: { onsuccess?: () => void; result: unknown } = { result: db };
      queueMicrotask(() => request.onsuccess?.());
      return request;
    };
    vi.stubGlobal('indexedDB', {
      databases: vi.fn().mockResolvedValue([
        { name: 'openwrite.session.v1', version: 1 },
        { name: 'openwrite.library.v1', version: 1 },
      ]),
      open: (name: string) => makeOpenRequest(name),
      deleteDatabase: (name: string) => {
        deleted.push(name);
        return {};
      },
    });
    stubWindow(createMemoryStorage());

    await discardStoredSession();

    expect(cleared).toEqual(['openwrite.session.v1', 'openwrite.library.v1']);
    expect(deleted).toEqual(['openwrite.session.v1', 'openwrite.library.v1']);
  });
});

describe('the connection of the session database', () => {
  it('releases itself when another connection asks for a delete', async () => {
    // A delete that waits for a connection blocks every later open of the
    // database — the session could not be stored again in this tab. The
    // connection of the app must therefore let go of the database.
    const close = vi.fn();
    const db = {
      objectStoreNames: { contains: () => true },
      close,
      onversionchange: null as null | (() => void),
      transaction: () => ({
        objectStore: () => ({
          get: () => {
            const request: { onsuccess?: () => void; onerror?: () => void } = {};
            queueMicrotask(() => request.onsuccess?.());
            return request;
          },
        }),
      }),
    };
    let opens = 0;
    const factory = {
      open: () => {
        opens += 1;
        const request: { onsuccess?: () => void; onerror?: () => void; result: unknown } = {
          result: db,
        };
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
    } as unknown as IDBFactory;

    const backend = createIndexedDbBackend('openwrite.session.v1', 'kv', factory);
    expect(backend).not.toBeNull();
    await backend!.get('openwrite.title.v1');
    expect(opens).toBe(1);

    expect(db.onversionchange).toBeTypeOf('function');
    db.onversionchange!();
    expect(close).toHaveBeenCalledTimes(1);

    // The next read opens the database again instead of using the closed one.
    await backend!.get('openwrite.title.v1');
    expect(opens).toBe(2);
  });
});
