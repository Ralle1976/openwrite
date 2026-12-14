import { isKeepingOn } from './keepSetting';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AsyncKeyValueBackend {
  readonly name: 'indexeddb' | 'localStorage' | 'memory';
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
}

export interface SessionStoreOptions<T> {
  key: string;
  fallback: T;
  normalize?: (raw: unknown) => T;
  serialize?: (value: T) => string;
  deserialize?: (raw: string) => unknown;
  onQuotaError?: (error: unknown) => void;
  /** Optional custom IndexedDB database name (default: 'openwrite.session.v1'). */
  dbName?: string;
  /** Optional custom IndexedDB factory for testing. */
  idbFactory?: IDBFactory | null;
  /** Optional custom localStorage implementation for testing. */
  localStorage?: StorageLike | null;
  /** Optional pre-built async backend (overrides idbFactory when provided). */
  backend?: AsyncKeyValueBackend | null;
}

export interface SessionLoadResult<T> {
  value: T;
  migrated: boolean;
  backend: 'indexeddb' | 'localStorage' | 'memory';
}

export interface SessionSaveResult {
  ok: boolean;
  backend: 'indexeddb' | 'localStorage' | 'memory';
  error?: unknown;
  /** False when the store skipped the write because the keeping stands off. */
  kept?: boolean;
}

export interface LocalSessionStore<T> {
  readonly key: string;
  readSync(): T;
  load(): Promise<SessionLoadResult<T>>;
  save(value: T): Promise<SessionSaveResult>;
}

const DEFAULT_DB_NAME = 'openwrite.session.v1';
/** The object store the session content lives in. Shared with the sweep. */
export const SESSION_STORE_NAME = 'kv';
const DEFAULT_STORE_NAME = SESSION_STORE_NAME;

function getDefaultLocalStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

function getDefaultIdbFactory(): IDBFactory | null {
  try {
    if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
      return globalThis.indexedDB;
    }
  } catch {
    // Ignore restricted IndexedDB environments
  }
  return null;
}

export function createIndexedDbBackend(
  dbName = DEFAULT_DB_NAME,
  storeName = DEFAULT_STORE_NAME,
  idbFactory: IDBFactory | null = getDefaultIdbFactory(),
): AsyncKeyValueBackend | null {
  if (!idbFactory) return null;

  let dbPromise: Promise<IDBDatabase> | null = null;

  const openDb = (): Promise<IDBDatabase> => {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      try {
        const request = idbFactory.open(dbName, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName);
          }
        };
        request.onsuccess = () => {
          const db = request.result;
          // A delete or an upgrade asked for by another connection must not be
          // blocked by this handle: release it and let the next open build a
          // fresh connection. Without this a discard could never delete the
          // database, and every later open would queue behind the pending
          // delete — the session could not be stored again in this tab.
          db.onversionchange = () => {
            db.close();
            dbPromise = null;
          };
          resolve(db);
        };
        request.onerror = () => {
          dbPromise = null;
          reject(request.error ?? new Error('Failed to open IndexedDB'));
        };
      } catch (err) {
        dbPromise = null;
        reject(err);
      }
    });
    return dbPromise;
  };

  return {
    name: 'indexeddb',
    async get<T>(key: string): Promise<T | undefined> {
      const db = await openDb();
      return new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error ?? new Error(`IndexedDB get failed for ${key}`));
      });
    },
    async set<T>(key: string, value: T): Promise<void> {
      const db = await openDb();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error ?? new Error(`IndexedDB put failed for ${key}`));
      });
    },
  };
}

/**
 * Create a quota-safe local-first session store backed by IndexedDB
 * with automatic one-time migration from legacy localStorage entries
 * and graceful fallback to localStorage when IndexedDB is unavailable.
 *
 * Every store is gated by the opt-in switch of the keeping (`isKeepingOn`):
 * while it stands off, a store never reads, never writes, never migrates a
 * legacy entry — it answers with the fallback and reports a save as skipped,
 * whatever backend was handed in. Only a start that finds the switch on
 * touches the browser at all.
 */
export function createLocalSessionStore<T>(
  options: SessionStoreOptions<T>,
): LocalSessionStore<T> {
  const {
    key,
    fallback,
    normalize,
    serialize = (v: T) => JSON.stringify(v),
    deserialize = (raw: string) => JSON.parse(raw) as unknown,
    onQuotaError,
    dbName = DEFAULT_DB_NAME,
    idbFactory = getDefaultIdbFactory(),
    localStorage: injectedStorage = getDefaultLocalStorage(),
    backend: injectedBackend,
  } = options;

  const idbBackend =
    injectedBackend !== undefined
      ? injectedBackend
      : createIndexedDbBackend(dbName, DEFAULT_STORE_NAME, idbFactory);

  const applyNormalize = (raw: unknown): T => {
    if (normalize) return normalize(raw);
    return raw as T;
  };

  const readFromLocalStorage = (): { found: boolean; value: T } => {
    if (!injectedStorage) return { found: false, value: fallback };
    try {
      const raw = injectedStorage.getItem(key);
      if (raw === null) return { found: false, value: fallback };
      const parsed = deserialize(raw);
      return { found: true, value: applyNormalize(parsed) };
    } catch {
      return { found: false, value: fallback };
    }
  };

  const writeToLocalStorage = (value: T): SessionSaveResult => {
    if (!injectedStorage) {
      return { ok: false, backend: 'localStorage', error: new Error('No storage available') };
    }
    try {
      injectedStorage.setItem(key, serialize(value));
      return { ok: true, backend: 'localStorage' };
    } catch (err) {
      onQuotaError?.(err);
      return { ok: false, backend: 'localStorage', error: err };
    }
  };

  return {
    key,

    readSync(): T {
      // The opt-in switch gates the read: without it the store never answers
      // with a stored value, whatever a previous visit left behind.
      if (!isKeepingOn()) return fallback;
      return readFromLocalStorage().value;
    },

    async load(): Promise<SessionLoadResult<T>> {
      // The opt-in switch gates the load, and with it the legacy migration:
      // without it nothing is read and nothing is copied into IndexedDB.
      if (!isKeepingOn()) {
        return { value: fallback, migrated: false, backend: 'memory' };
      }
      if (idbBackend) {
        try {
          const existing = await idbBackend.get<unknown>(key);
          if (existing !== undefined) {
            return {
              value: applyNormalize(existing),
              migrated: false,
              backend: idbBackend.name,
            };
          }

          const legacy = readFromLocalStorage();
          if (legacy.found) {
            await idbBackend.set(key, legacy.value);
            try {
              injectedStorage?.removeItem(key);
            } catch {
              // Ignore cleanup errors
            }
            return {
              value: legacy.value,
              migrated: true,
              backend: idbBackend.name,
            };
          }

          return {
            value: fallback,
            migrated: false,
            backend: idbBackend.name,
          };
        } catch {
          // Fall back to localStorage if IndexedDB fails at runtime
        }
      }

      const local = readFromLocalStorage();
      return {
        value: local.found ? local.value : fallback,
        migrated: false,
        backend: 'localStorage',
      };
    },

    async save(value: T): Promise<SessionSaveResult> {
      // The opt-in switch gates the write: nothing of the session content
      // reaches the browser while the keeping stands off.
      if (!isKeepingOn()) {
        return { ok: true, kept: false, backend: 'memory' };
      }
      if (idbBackend) {
        try {
          await idbBackend.set(key, value);
          return { ok: true, backend: idbBackend.name };
        } catch (err) {
          // If IndexedDB fails, attempt localStorage fallback before reporting error
          const fallbackResult = writeToLocalStorage(value);
          if (fallbackResult.ok) return fallbackResult;
          onQuotaError?.(err);
          return { ok: false, backend: idbBackend.name, error: err };
        }
      }

      return writeToLocalStorage(value);
    },
  };
}

/** Trigger a browser download for a generated Blob without leaking object URLs. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
