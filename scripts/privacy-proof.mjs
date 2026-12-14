#!/usr/bin/env node
/**
 * scripts/privacy-proof.mjs — Privacy & Opt-In Proof
 *
 * Proves, in a real browser, what the strict opt-in of the keeping means for
 * a session — the gate the unit tests can only reach one store at a time:
 *
 *   default-off   A browser that was never asked keeps nothing: the switch
 *                 stands off, the status says so, a typed text writes no
 *                 entry into the local storage and none into IndexedDB, and
 *                 a reload loses it. Screenshot on the desktop viewport.
 *   auto-discard  A session an earlier version left behind — entries in the
 *                 local storage and in IndexedDB — is swept when the app
 *                 starts without the opt-in: the document comes back as the
 *                 built-in one, every content key is gone and the session
 *                 database holds no entry. Screenshot on the mobile viewport.
 *   opt-in        Clicking the switch turns the keeping on: the entry "on"
 *                 stands in the local storage, a typed text is stored and
 *                 survives a reload. Switching off takes everything back out.
 *                 Screenshot on the desktop viewport.
 *   clear-all     The Clear button asks in a modal of its own; the accepted
 *                 click resets the session in memory, empties the session
 *                 database, takes the entries and the switch itself out of
 *                 the browser, and says so. Screenshots of the modal and of
 *                 the cleared state on both viewports.
 *
 * Usage: npm run build && npm run proof:privacy [scenario ...]
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
  seedLocalFlags,
  startPreviewServer,
} from './browser-harness.mjs';
import {
  DOC_KEY,
  KEEP_KEY,
  LOCAL_CONTENT_KEYS,
  SESSION_DB,
  SESSION_STORE,
  TITLE_KEY,
  countSessionEntries,
  openSession,
  readLocalKeys,
  readStatusNote,
  reloadSession,
} from './session-proof-helpers.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const DEMO_TITLE = '';
const PROBE_TEXT = 'OPENWRITE-PRIVACY-PROBE';
const LEGACY_MARKER = 'LEGACY-STORED-BODY';
const LEGACY_TITLE = 'Confidential legacy title';
const containsText = (expected) =>
  document.querySelector('.ow-prose')?.textContent?.includes(expected) ?? false;

const takeShot = (page, file) =>
  page.screenshot({ path: path.join(OUT_DIR, file), animations: 'disabled', caret: 'hide' });

/** Poll until the sweep has taken every entry out of the browser. */
async function expectSwept(page) {
  let local = null;
  let db = null;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    local = await readLocalKeys(page, [...LOCAL_CONTENT_KEYS, KEEP_KEY]);
    db = await countSessionEntries(page);
    const empty = Object.values(local).every((value) => value === null) && db.count === 0;
    if (empty) return;
    await page.waitForTimeout(100);
  }
  const left = Object.entries(local)
    .filter(([, value]) => value !== null)
    .map(([key]) => key);
  throw new Error(
    `The browser still holds session entries after the sweep (local: ${JSON.stringify(left)}, indexeddb: ${db.count})`,
  );
}

/** Type the probe text into the document and give an autosave its window. */
async function typeProbe(page) {
  await page.click('.ow-prose');
  await page.keyboard.type(PROBE_TEXT);
  await page.waitForFunction(containsText, PROBE_TEXT, { timeout: 15000 });
  await page.waitForTimeout(1200);
}

/**
 * Seed a session the way an earlier build left it — while the app runs, then
 * reload so the app boots into the leftovers without the opt-in. The seed
 * opens the session database at a bumped version and creates the store when
 * an earlier build had not: with the keeping off, the app itself creates
 * nothing.
 */
async function seedLegacySession(page) {
  await page.evaluate(({ key, title }) => {
    window.localStorage.setItem(key, JSON.stringify(title));
  }, { key: TITLE_KEY, title: LEGACY_TITLE });
  const legacyDoc = {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: LEGACY_MARKER }] }],
  };
  await page.evaluate(async ({ dbName, storeName, rows }) => {
    const databases = await indexedDB.databases();
    const existing = databases.find((db) => db.name === dbName);
    const version = (existing?.version ?? 0) + 1;
    const db = await new Promise((resolve, reject) => {
      // A delete that waits for a connection blocks every later open: the
      // seed fails loudly instead of hanging the proof.
      const timer = setTimeout(
        () => reject(new Error(`Opening the session database "${dbName}" timed out`)),
        5000,
      );
      const request = indexedDB.open(dbName, version);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(storeName)) {
          request.result.createObjectStore(storeName);
        }
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        resolve(request.result);
      };
      request.onerror = () => {
        clearTimeout(timer);
        reject(request.error);
      };
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const [storeKey, value] of Object.entries(rows)) {
        store.put(value, storeKey);
      }
      tx.oncomplete = () => resolve(null);
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, {
    dbName: SESSION_DB,
    storeName: SESSION_STORE,
    rows: { [DOC_KEY]: legacyDoc, [TITLE_KEY]: LEGACY_TITLE },
  });
  await reloadSession(page);
}

async function proveDefaultOff({ page, baseUrl }) {
  await openSession(page, baseUrl);

  const pressed = await page.getAttribute('.ow-btn-keep', 'aria-pressed');
  if (pressed !== 'false') {
    throw new Error(`The switch of the keeping does not stand off at the start (aria-pressed: ${pressed})`);
  }
  const title = await page.getAttribute('.ow-btn-keep', 'title');
  if (!title.includes('Keeping is off')) {
    throw new Error(`The switch does not say what its off state means (title: "${title}")`);
  }
  const note = await readStatusNote(page, (text) => text.includes('Nothing is kept'));
  if (!note.includes('Nothing is kept')) {
    throw new Error(`The status does not say that nothing is kept (status: "${note}")`);
  }

  await typeProbe(page);
  await expectSwept(page);

  await reloadSession(page);
  if (await page.evaluate(containsText, PROBE_TEXT)) {
    throw new Error('A typed text survived a reload although nothing may be kept');
  }
  const backToDemo = await page.evaluate((demo) =>
    document.querySelector('.ow-title-input')?.value === demo, DEMO_TITLE);
  if (!backToDemo) {
    throw new Error('A reload without the opt-in did not come back to the built-in document');
  }
  await takeShot(page, '31-privacy-default-off-1440x900.png');
}

async function proveAutoDiscard({ page, baseUrl }) {
  await page.setViewportSize(MOBILE);
  await openSession(page, baseUrl);
  await seedLegacySession(page);

  // The app booted without the opt-in into a leftover session: the sweep must
  // have taken it all, and the built-in document is back.
  if (await page.evaluate(containsText, LEGACY_MARKER)) {
    throw new Error('A leftover document was loaded although nothing may be kept');
  }
  const title = await page.evaluate(() => document.querySelector('.ow-title-input')?.value);
  if (title === LEGACY_TITLE) {
    throw new Error('A leftover title was loaded although nothing may be kept');
  }
  await expectSwept(page);
  const note = await readStatusNote(page, (text) => text.includes('Nothing is kept'));
  if (!note.includes('Nothing is kept')) {
    throw new Error(`The status does not say that nothing is kept (status: "${note}")`);
  }
  await takeShot(page, '32-privacy-auto-discard-390x844.png');
}

async function proveOptIn({ page, baseUrl }) {
  await page.setViewportSize(DESKTOP);
  await openSession(page, baseUrl);

  await page.click('.ow-btn-keep');
  await page.waitForFunction(
    (key) => window.localStorage.getItem(key) === 'on',
    KEEP_KEY,
    { timeout: 5000 },
  );
  const pressed = await page.getAttribute('.ow-btn-keep', 'aria-pressed');
  if (pressed !== 'true') {
    throw new Error(`The switch does not show the keeping as on (aria-pressed: ${pressed})`);
  }

  await typeProbe(page);
  let db = null;
  for (let attempt = 0; attempt < 50 && (db = await countSessionEntries(page)).count === 0; attempt += 1) {
    await page.waitForTimeout(100);
  }
  if (db.count === 0) {
    throw new Error('With the keeping on, a typed text stored no entry in IndexedDB');
  }
  const note = await readStatusNote(page, (text) => text.includes('Saved locally'));
  if (!note.includes('Saved locally')) {
    throw new Error(`A kept write was not reported as saved (status: "${note}")`);
  }

  await reloadSession(page);
  if (!(await page.evaluate(containsText, PROBE_TEXT))) {
    throw new Error('A kept session lost the typed text on reload');
  }
  if ((await page.getAttribute('.ow-btn-keep', 'aria-pressed')) !== 'true') {
    throw new Error('The switch of the keeping did not stay on across the reload');
  }
  await takeShot(page, '33-privacy-keep-on-1440x900.png');

  // Switching off takes the entry away and sweeps what was stored.
  await page.click('.ow-btn-keep');
  await page.waitForFunction(
    (key) => window.localStorage.getItem(key) === null,
    KEEP_KEY,
    { timeout: 5000 },
  );
  await expectSwept(page);
  await reloadSession(page);
  if (await page.evaluate(containsText, PROBE_TEXT)) {
    throw new Error('A session survived after the keeping was switched off');
  }
}

async function proveClearAll({ page, baseUrl }) {
  await page.setViewportSize(DESKTOP);
  await openSession(page, baseUrl);
  // The scenarios share one origin: the keeping may already stand on from the
  // opt-in scenario, so the switch is clicked only where it stands off.
  if ((await page.getAttribute('.ow-btn-keep', 'aria-pressed')) !== 'true') {
    await page.click('.ow-btn-keep');
    await page.waitForFunction((key) => window.localStorage.getItem(key) === 'on', KEEP_KEY, { timeout: 5000 });
  }
  await typeProbe(page);

  await page.click('.ow-clear-all');
  await page.waitForSelector('.ow-clear-all-body', { timeout: 5000 });
  const title = await page.textContent('#ow-clear-all-title');
  if (!title.includes('Delete everything')) {
    throw new Error(`The modal does not ask what is thrown away (title: "${title}")`);
  }
  const body = await page.textContent('.ow-clear-all-body');
  // The body names what the click throws away — the document, the title, the
  // margin notes, the page setup, the recording and the words of the proofing.
  for (const named of ['document', 'title', 'margin notes', 'page setup', 'recording', 'proofing']) {
    if (!body.includes(named)) {
      throw new Error(`The modal does not name "${named}" as thrown away (body: "${body}")`);
    }
  }
  await takeShot(page, '34-privacy-clear-all-modal-1440x900.png');

  await page.setViewportSize(MOBILE);
  await takeShot(page, '35-privacy-clear-all-modal-390x844.png');

  await page.click('.ow-help-actions button.ow-btn-danger');
  await page.waitForSelector('.ow-clear-all-body', { state: 'detached', timeout: 5000 });

  // The editor holds the built-in document again, the browser holds nothing.
  if (await page.evaluate(containsText, PROBE_TEXT)) {
    throw new Error('Clear All left the typed text in the editor');
  }
  const backToClean = await page.evaluate(
    () => (document.querySelector('.ow-prose')?.textContent ?? '').trim() === '',
  );
  if (!backToClean) {
    throw new Error('Clear All did not restore an empty blank document');
  }
  await expectSwept(page);
  const pressed = await page.getAttribute('.ow-btn-keep', 'aria-pressed');
  if (pressed !== 'false') {
    throw new Error(`Clear All left the switch of the keeping on (aria-pressed: ${pressed})`);
  }
  const note = await readStatusNote(page, (text) => text.includes('Everything deleted'));
  if (!note.includes('Everything deleted')) {
    throw new Error(`Clear All was not reported in the status bar (status: "${note}")`);
  }
  await takeShot(page, '36-privacy-cleared-390x844.png');
}

const SCENARIOS = {
  'default-off': [
    'a browser that was never asked keeps nothing: switch off, typed text stored nowhere, reload loses it',
    proveDefaultOff,
  ],
  'auto-discard': [
    'a leftover session of an earlier build is swept at the start without the opt-in, on desktop storage and in IndexedDB',
    proveAutoDiscard,
  ],
  'opt-in': [
    'the switch turns the keeping on (entry "on"), a typed text is stored and survives a reload; switching off sweeps it',
    proveOptIn,
  ],
  'clear-all': [
    'the Clear button asks in its own modal; confirming resets the session and leaves the browser with nothing of it',
    proveClearAll,
  ],
};

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:privacy".');
  }
  const requested = process.argv.slice(2);
  const unknown = requested.filter((name) => !SCENARIOS[name]);
  if (unknown.length > 0) {
    throw new Error(
      `Unknown scenario(s): ${unknown.join(', ')}. Known scenarios: ${Object.keys(SCENARIOS).join(', ')}`,
    );
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  let browser;
  let server;

  try {
    server = await startPreviewServer();
    const baseUrl = server.baseUrl;
    browser = await launchBrowser();
    const runtimeErrors = [];
    const newPage = async () => {
      const page = await browser.newPage({ viewport: DESKTOP });
      seedLocalFlags(page);
      runtimeErrors.push(collectRuntimeErrors(page));
      return page;
    };
    const session = { baseUrl, newPage, page: await newPage() };

    const names = requested.length > 0 ? requested : Object.keys(SCENARIOS);
    const passed = [];
    for (const name of names) {
      const [note, run] = SCENARIOS[name];
      await run(session);
      passed.push(note);
    }

    const errors = runtimeErrors.flat();
    if (errors.length > 0) {
      throw new Error(`Runtime errors observed:\n${errors.join('\n')}`);
    }

    console.log('[PRIVACY-PROOF] PASS');
    for (const note of passed) {
      console.log(`  - ${note}`);
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[PRIVACY-PROOF] FAIL:', err);
  process.exit(1);
});
