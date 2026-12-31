import {
  COMMENTS_KEY,
  DOCUMENT_KEY,
  DOCUMENT_RECOVERY_KEY,
  PAGE_SETUP_KEY,
  PROOFING_KEY,
  SIGNATURE_VAULT_KEY,
  SOURCES_KEY,
  TITLE_KEY,
  TRACK_CHANGES_KEY,
} from './sessionKeys';
import { KEEP_SETTING_KEY } from './keepSetting';
import { LIBRARY_DB_NAME, LIBRARY_STORE_KEY } from './documentLibrary';
import { SESSION_STORE_NAME } from './sessionStore';

/**
 * The keys the session content lives under in the browser.
 *
 * The language and the tour flag are preferences without document content,
 * so the discard leaves them standing. The switch of the keeping carries no
 * content either; only Clear All takes it away as well, so that the click
 * leaves the browser with nothing of the session. The library keeps its own
 * database, but a browser whose IndexedDB fails keeps the array under its key
 * in the local storage: that copy goes with the sweep.
 */
export const SESSION_CONTENT_KEYS = [
  DOCUMENT_KEY,
  DOCUMENT_RECOVERY_KEY,
  TITLE_KEY,
  COMMENTS_KEY,
  PAGE_SETUP_KEY,
  PROOFING_KEY,
  TRACK_CHANGES_KEY,
  SOURCES_KEY,
  SIGNATURE_VAULT_KEY,
  LIBRARY_STORE_KEY,
];

/** The IndexedDB database every session store writes into. */
export const SESSION_DB_NAME = 'openwrite.session.v1';

/**
 * Whether a database of this origin stands in this browser.
 *
 * `false` means it is not there, `null` that the browser cannot say — the
 * sweep then empties it as it is, rather than creating a database that was
 * never there.
 */
async function databaseExists(idb: IDBFactory, dbName: string): Promise<boolean | null> {
  try {
    const databases = await idb.databases();
    return databases.some((db) => db.name === dbName);
  } catch {
    return null;
  }
}

/**
 * Empty a database of the session content and take it away.
 *
 * The emptying comes first: it removes every entry whatever happens to the
 * delete. The delete then takes the empty shell away — it can stay blocked
 * while another connection of the origin holds the database, so it is not
 * awaited: the entries are already gone, and the next start without the
 * keeping runs the sweep again.
 */
async function sweepDatabase(dbName: string): Promise<void> {
  const idb = globalThis.indexedDB;
  if (!idb) return;

  const present = await databaseExists(idb, dbName);
  if (present === false) return;

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    try {
      const openRequest = idb.open(dbName);
      openRequest.onupgradeneeded = () => {
        // The database did not exist: create the store so the emptying can
        // run, and let the delete below take the empty shell away again.
        const db = openRequest.result;
        if (!db.objectStoreNames.contains(SESSION_STORE_NAME)) {
          db.createObjectStore(SESSION_STORE_NAME);
        }
      };
      openRequest.onsuccess = () => {
        const db = openRequest.result;
        try {
          const store = db.transaction(SESSION_STORE_NAME, 'readwrite').objectStore(SESSION_STORE_NAME);
          const clearRequest = store.clear();
          clearRequest.onsuccess = () => {
            db.close();
            finish();
          };
          clearRequest.onerror = () => {
            db.close();
            finish();
          };
        } catch {
          db.close();
          finish();
        }
      };
      openRequest.onerror = () => finish();
      openRequest.onblocked = () => finish();
    } catch {
      finish();
    }
  });

  try {
    // Best-effort: the delete can stay blocked while another connection of the
    // origin holds the database — the connections of the app release
    // themselves for it. The entries are already gone either way.
    const deleteRequest = idb.deleteDatabase(dbName);
    deleteRequest.onblocked = () => {
      // Another connection holds the database; the entries are gone already.
    };
  } catch {
    // Best-effort: the entries are already gone.
  }
}

/**
 * Throw away what the session content keys hold in the browser: the entries
 * of the local storage are removed, and the IndexedDB database is emptied
 * and then deleted.
 *
 * Preferences without content — the language and the tour flag — survive,
 * so a discarded session does not reset the whole application.
 */
export async function discardStoredSession(clearsKeepSwitch = false): Promise<void> {
  // The same access path the switch itself reads: where the local storage
  // cannot be reached, nothing of the sweep can run, and the browser keeps
  // what it had.
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }
  if (storage) {
    const keys = clearsKeepSwitch
      ? [...SESSION_CONTENT_KEYS, KEEP_SETTING_KEY]
      : SESSION_CONTENT_KEYS;
    for (const key of keys) {
      try {
        storage.removeItem(key);
      } catch {
        // Storage can be unavailable; the IndexedDB sweep runs all the same.
      }
    }
  }

  await sweepDatabase(SESSION_DB_NAME);
  await sweepDatabase(LIBRARY_DB_NAME);
}
