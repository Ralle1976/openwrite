/**
 * scripts/session-proof-helpers.mjs — shared pieces of the session proofs
 *
 * Readers, waits and fault injections for scripts/session-persistence-proof.mjs.
 * Everything here meets the built app the way a user or the browser does:
 * through the DOM, the keyboard, and the session store behind the app's back.
 *
 * The keys are spelled out on purpose: the proof must not learn them from the
 * code it checks.
 */

export const SESSION_DB = 'openwrite.session.v1';
export const SESSION_STORE = 'kv';
export const DOC_KEY = 'openwrite.document.v1';
export const RECOVERY_KEY = `${DOC_KEY}.recovery`;
export const TITLE_KEY = 'openwrite.title.v1';
export const COMMENTS_KEY = 'openwrite.comments.v1';
export const PAGE_SETUP_KEY = 'openwrite.pageSetup.v1';
export const PROOFING_KEY = 'openwrite.proofing.v1';
export const TRACK_CHANGES_KEY = 'openwrite.trackChanges.v1';
export const SOURCES_KEY = 'openwrite.sources.v1';
export const KEEP_KEY = 'openwrite-keeping';

/**
 * Every key under which session content can stand in the local storage. The
 * privacy proof asserts that all of them are gone where nothing may be kept.
 */
export const LOCAL_CONTENT_KEYS = [
  DOC_KEY,
  RECOVERY_KEY,
  TITLE_KEY,
  COMMENTS_KEY,
  PAGE_SETUP_KEY,
  PROOFING_KEY,
  TRACK_CHANGES_KEY,
  SOURCES_KEY,
];

/** The file the recovery notice hands out. */
const RECOVERY_FILENAME = 'openwrite-stored-copy.openwrite.json';

export const sameJson = (actual, expected) => JSON.stringify(actual) === JSON.stringify(expected);

// The readers below run in the page: they are handed over as source and can
// use nothing from this module.

export const isEditable = () =>
  document.querySelector('.ow-prose')?.getAttribute('contenteditable') === 'true';

export const proseText = () => document.querySelector('.ow-prose')?.textContent ?? '';

export const hasText = (expected) => document.querySelector('.ow-prose')?.textContent === expected;

export const containsText = (expected) =>
  document.querySelector('.ow-prose')?.textContent?.includes(expected) ?? false;

/** What the toolbar and the outline say about a session that has just started. */
const readSessionStart = () => ({
  activeBlock: document.querySelector('.ow-toolbar .ow-tool-btn.is-active')?.getAttribute('title') ?? null,
  outlineCurrent: document.querySelector('.ow-outline-item[aria-current="location"]')?.textContent ?? null,
  undoDisabled: document.querySelector('button[title="Undo (Ctrl+Z)"]')?.disabled ?? null,
});

/**
 * The status-bar note, read the way a reader sees it.
 *
 * A note that the layout hides counts as no note at all: a proof must not pass
 * on an element that nobody can see, or a change that hides the feedback of
 * the app would slip through unnoticed.
 */
const readNote = () => {
  const note = document.querySelector('.ow-status-note');
  if (!note) return '';
  const style = window.getComputedStyle(note);
  if (style.display === 'none' || style.visibility === 'hidden') return '';
  const rect = note.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return '';
  return note.textContent ?? '';
};

const readEditorFocused = () =>
  document.activeElement?.classList.contains('ow-prose') ?? false;

/**
 * Poll one reading of the page until it meets the expectation, and return the
 * last reading. The editor is released before React has re-rendered the chrome
 * around it, so a single reading right after hydration can be stale.
 */
async function poll(page, read, isExpected) {
  let reading = await page.evaluate(read);
  for (let attempt = 0; attempt < 50 && !isExpected(reading); attempt += 1) {
    await page.waitForTimeout(100);
    reading = await page.evaluate(read);
  }
  return reading;
}

/** Wait until the persisted session has been applied and the editor is released. */
export async function waitHydrated(page) {
  await page.waitForSelector('.ow-prose');
  await page.waitForFunction(isEditable, { timeout: 15000 });
}

/** Open the app and wait until the stored session is applied. */
export async function openSession(page, url) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await waitHydrated(page);
}

export async function reloadSession(page) {
  await page.reload({ waitUntil: 'networkidle' });
  await waitHydrated(page);
}

/** The status-bar note, polled until `isExpected` holds or the attempts run out. */
export async function readStatusNote(page, isExpected) {
  return poll(page, readNote, isExpected);
}

/** Fail with the last reading when it never meets the expectation. */
async function expectReading(page, read, isExpected, what) {
  const reading = await poll(page, read, isExpected);
  if (!isExpected(reading)) {
    throw new Error(`${what}: ${JSON.stringify(reading)}`);
  }
}

/**
 * A session starts at the beginning of its document: the toolbar shows the
 * type of its first block, the outline its first heading.
 */
export async function expectSessionStart(page, firstHeading) {
  await expectReading(
    page,
    readSessionStart,
    (start) =>
      start.activeBlock === 'Heading 1' && (start.outlineCurrent ?? '').includes(firstHeading),
    'The session did not start at the beginning of its document',
  );
}

export async function expectNothingToUndo(page) {
  await expectReading(
    page,
    readSessionStart,
    (start) => start.undoDisabled === true,
    'Undo is offered before the first edit of the session',
  );
}

/** A session that starts in front of its first heading has no current section. */
export async function expectNoCurrentSection(page) {
  await expectReading(
    page,
    readSessionStart,
    (start) => start.activeBlock === null && start.outlineCurrent === null,
    'A session that starts in front of its first heading marked a block or a section as current',
  );
}

/** The editor holds the focus, so a keystroke lands in the document without a click. */
export async function expectEditorFocused(page) {
  await expectReading(
    page,
    readEditorFocused,
    (focused) => focused === true,
    'The editor does not hold the focus when the session starts: the first keystroke goes nowhere',
  );
}

// --- The format toolbar follows the lock ------------------------------------

const countEnabledToolbarButtons = () =>
  [...document.querySelectorAll('.ow-toolbar button')].filter((button) => !button.disabled).length;

/** The toolbar offers formatting once the editor was released for editing. */
export async function expectToolbarEnabled(page) {
  await expectReading(
    page,
    countEnabledToolbarButtons,
    (count) => count > 0,
    'Enabled buttons of the format toolbar after the editor was released (expected more than 0)',
  );
}

/**
 * While the editor is read-only — the session is still loading, or editing is
 * locked — the toolbar offers nothing: a button that looks available invites
 * edits that cannot be saved.
 */
export async function expectToolbarDisabled(page) {
  await expectReading(
    page,
    countEnabledToolbarButtons,
    (count) => count === 0,
    'Enabled buttons of the format toolbar while the editor is read-only (expected 0)',
  );
}

// --- The notice about a stored document the editor could not read ----------

/** The recovery notice's text and buttons, or null when the page shows none. */
const readRecoveryNotice = () => {
  const notice = document.querySelector('.ow-recovery-notice[role="alert"]');
  if (!notice) return null;
  return {
    text: notice.querySelector('.ow-recovery-text')?.textContent ?? '',
    buttons: [...notice.querySelectorAll('button')].map((button) => button.textContent?.trim()),
  };
};

/**
 * Wait for the recovery notice and check that it says what the session state
 * is. A locked session has no way to dismiss it: the download is the only
 * way to the stored document.
 */
export async function expectRecoveryNotice(page, { locked }) {
  const reading = await poll(page, readRecoveryNotice, (notice) => notice !== null);
  const seen = JSON.stringify(reading);
  if (!reading || !reading.text.includes('could not read the stored document')) {
    throw new Error(`The unreadable stored document is not announced by a notice (seen ${seen})`);
  }
  const state = locked ? 'Editing stays locked' : 'A copy of the stored data was kept';
  if (!reading.text.includes(state)) {
    throw new Error(`The notice does not say "${state}" (seen ${seen})`);
  }
  const buttons = locked ? ['Download stored copy'] : ['Download stored copy', 'Dismiss'];
  if (!sameJson(reading.buttons, buttons)) {
    throw new Error(`The notice offers ${seen}; expected the buttons ${JSON.stringify(buttons)}`);
  }
}

/**
 * Download from the notice and check that the file holds the stored session as
 * it was: every field given in `stored`, the document value among them.
 */
export async function expectStoredCopyDownload(page, stored) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('.ow-recovery-download'),
  ]);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  let file = null;
  try {
    file = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    // Reported below with the file name.
  }

  const wrong = Object.keys(stored).filter((field) => !sameJson(file?.[field], stored[field]));
  if (download.suggestedFilename() !== RECOVERY_FILENAME || wrong.length > 0) {
    const seen = wrong.map((field) => `${field} ${JSON.stringify(file?.[field])}`).join(', ');
    throw new Error(
      `The notice's download does not hand out the stored session as it was (file "${download.suggestedFilename()}", ${seen || 'wrong file name'})`,
    );
  }
}

export async function dismissRecoveryNotice(page) {
  await page.click('.ow-recovery-dismiss');
  await page.waitForSelector('.ow-recovery-notice', { state: 'detached' });
}

/**
 * No notice on a session whose stored document was read. The notice renders
 * in the React commit after the editor was released, hence the wait.
 */
export async function expectNoRecoveryNotice(page) {
  await page.waitForTimeout(500);
  if (await page.evaluate(() => document.querySelector('.ow-recovery-notice') !== null)) {
    throw new Error('A session whose stored document was read shows the notice about an unreadable one');
  }
}

/** Read one key, or write it (`value` given), in the session store — bypassing the app. */
export const accessSessionStore = (page, key, value) =>
  page.evaluate(
    async ({ dbName, storeName, storeKey, payload }) => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const result = await new Promise((resolve, reject) => {
        const reading = payload === undefined;
        const tx = db.transaction(storeName, reading ? 'readonly' : 'readwrite');
        const store = tx.objectStore(storeName);
        if (reading) {
          const request = store.get(storeKey);
          request.onsuccess = () => resolve(request.result ?? null);
          request.onerror = () => reject(request.error);
        } else {
          store.put(payload, storeKey);
          tx.oncomplete = () => resolve(null);
          tx.onerror = () => reject(tx.error);
        }
      });
      db.close();
      return result;
    },
    { dbName: SESSION_DB, storeName: SESSION_STORE, storeKey: key, payload: value },
  );

/** Read what the named keys hold in the local storage — bypassing the app. */
export const readLocalKeys = (page, keys) =>
  page.evaluate((names) => {
    const out = {};
    for (const name of names) out[name] = window.localStorage.getItem(name);
    return out;
  }, keys);

/**
 * Count the entries of the session database — bypassing the app. A database
 * that does not exist counts as empty: the delete after a discard can stay
 * blocked, so the entries, not the existence of the database, decide whether
 * anything of a session is left.
 *
 * The open is put under a time limit: a delete that waits for a connection
 * blocks every later open, and a proof that hangs says nothing — it fails
 * loudly instead.
 */
export const countSessionEntries = (page) =>
  page.evaluate(async (dbName) => {
    const openWithLimit = (name) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Opening the session database "${name}" timed out`)),
          5000,
        );
        const request = indexedDB.open(name);
        request.onsuccess = () => {
          clearTimeout(timer);
          resolve(request.result);
        };
        request.onerror = () => {
          clearTimeout(timer);
          reject(request.error);
        };
      });
    const present = (await indexedDB.databases?.()).some((db) => db.name === dbName);
    if (!present) return { present: false, count: 0 };
    const db = await openWithLimit(dbName);
    let count = 0;
    if (db.objectStoreNames.contains('kv')) {
      count = await new Promise((resolve, reject) => {
        const request = db.transaction('kv', 'readonly').objectStore('kv').count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    db.close();
    return { present: true, count };
  }, SESSION_DB);

/**
 * Runs before the app on every load of a page opened with `?proof=slow-session`:
 * a read-write transaction on the session store keeps the app's reads waiting
 * until `window.__openwriteProofRelease()` is called.
 */
export function holdSessionStore({ dbName, storeName, key }) {
  if (window.top !== window || !location.search.includes('proof=slow-session')) return;
  const open = indexedDB.open(dbName, 1);
  open.onupgradeneeded = () => {
    if (!open.result.objectStoreNames.contains(storeName)) open.result.createObjectStore(storeName);
  };
  open.onsuccess = () => {
    const db = open.result;
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    let released = false;
    window.__openwriteProofRelease = () => {
      released = true;
    };
    // A request issued in the callback of the previous one keeps the transaction alive.
    const hold = () => {
      if (!released) store.get(key).onsuccess = hold;
    };
    hold();
    tx.oncomplete = () => db.close();
  };
}

/**
 * Runs before the app on every load of a page opened with `?proof=no-recovery-copy`:
 * every write of the recovery key fails with a quota error, in IndexedDB and in
 * the localStorage fallback alike.
 */
export function failRecoveryWrites({ key }) {
  if (window.top !== window || !location.search.includes('proof=no-recovery-copy')) return;
  const quotaError = () => new DOMException('Proof: storage is full', 'QuotaExceededError');
  const originalPut = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function put(value, query) {
    if (query === key) throw quotaError();
    return originalPut.call(this, value, query);
  };
  const originalSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function setItem(name, value) {
    if (name === key) throw quotaError();
    return originalSetItem.call(this, name, value);
  };
}
