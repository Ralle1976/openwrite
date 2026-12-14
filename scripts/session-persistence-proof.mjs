#!/usr/bin/env node
/**
 * scripts/session-persistence-proof.mjs — Session Hydration & Persistence Proof
 *
 * Guards the session layer end-to-end, which unit tests cannot cover because
 * it spans IndexedDB, the React editor and the browser. Every scenario starts
 * from its own app load, so each one can also run alone:
 *
 *   session-start      The editor is read-only until the stored session is
 *                      applied, holds the focus when the session starts, starts
 *                      at the beginning of the document, and a typed edit
 *                      survives a full page reload.
 *   undo-boundary      The undo history starts at the persisted document.
 *                      Hydrating through a transaction made the hydration
 *                      itself undoable: the first Ctrl+Z of a session brought
 *                      back the built-in demo document, and the next autosave
 *                      persisted that over the user's document. The same
 *                      transaction moved the caret to the end of the document.
 *   outline            The outline follows the caret the session starts with.
 *   unreadable-values  A stored value the editor cannot read — a document with
 *                      an unknown node, or a value that is not a document — is
 *                      reported and kept instead of being replaced. A notice
 *                      announces it, outlives the autosave that replaces the
 *                      status-bar note, and hands the stored session out as a
 *                      file: the value as it was, with the title, the notes and
 *                      the page setup the session still holds.
 *   locked             Without a recovery copy, editing stays locked — the
 *                      format toolbar included; the notice says so and hands
 *                      the session out all the same.
 *   save-window        Ctrl+S while the session is still loading does not
 *                      overwrite the stored document, and the toolbar offers
 *                      nothing to press.
 *
 * Usage: npm run build && npm run proof:session [scenario ...]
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
  accessSessionStore,
  COMMENTS_KEY,
  DOC_KEY,
  KEEP_KEY,
  dismissRecoveryNotice,
  expectEditorFocused,
  expectNoCurrentSection,
  expectNoRecoveryNotice,
  expectNothingToUndo,
  expectRecoveryNotice,
  expectSessionStart,
  expectStoredCopyDownload,
  expectToolbarDisabled,
  expectToolbarEnabled,
  failRecoveryWrites,
  hasText,
  containsText,
  holdSessionStore,
  isEditable,
  openSession,
  PAGE_SETUP_KEY,
  proseText,
  readStatusNote,
  RECOVERY_KEY,
  reloadSession,
  sameJson,
  SESSION_DB,
  SESSION_STORE,
  TITLE_KEY,
  waitHydrated,
} from './session-proof-helpers.mjs';

const PROBE_TEXT = 'OPENWRITE-SESSION-PROBE';
const REPLACEMENT_TEXT = 'OPENWRITE-UNDO-BOUNDARY';
const EDIT_TEXT = ' EDITED';
const DEMO_MARKER = 'Q4 Local-First';
const TYPED_TEXT = 'OPENWRITE-TYPED-AFTER-RECOVERY';

// As written by a newer build: the editor schema of this build has no `footnote`.
const UNREADABLE_DOC = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'UNREADABLE-STORED-BODY' }] },
    // A node type this build does not know — deliberately not a real one, so
    // the proof cannot collide with a node a later build adds.
    { type: 'mystery', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'note' }] }] },
  ],
};
// A stored document that does not start with a heading.
const LEADING_PARAGRAPH_DOC = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'INTRO-PARAGRAPH' }] },
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'LEADING-HEADING' }] },
  ],
};
const PROTECTED_DOC = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'OPENWRITE-PROTECTED-STORE' }] }],
};
// What the session keeps while it cannot read the document. None of it is the
// default, so a file that fell back to the defaults is caught.
const STORED_SESSION = {
  title: 'Recovery Probe',
  comments: [
    {
      id: 'probe-note',
      author: 'Editorial Lead',
      text: 'Check this passage.',
      quote: 'UNREADABLE-STORED-BODY',
      createdAt: '2026-11-30T09:00:00.000Z',
      resolved: false,
    },
  ],
  pageSetup: {
    pageSize: 'Letter',
    orientation: 'landscape',
    marginsMm: { top: 12, right: 14, bottom: 12, left: 14 },
    header: { enabled: true, left: '{title}', right: 'Confidential' },
    footer: { enabled: false, left: '', right: '' },
  },
};

/** Store a document the editor cannot read, next to what the session must not lose. */
async function storeUnreadableSession(page, doc) {
  const entries = [
    [DOC_KEY, doc],
    [TITLE_KEY, STORED_SESSION.title],
    [COMMENTS_KEY, STORED_SESSION.comments],
    [PAGE_SETUP_KEY, STORED_SESSION.pageSetup],
  ];
  for (const [key, value] of entries) await accessSessionStore(page, key, value);
}

async function proveSessionStart({ page, baseUrl }) {
  await openSession(page, baseUrl);
  await expectToolbarEnabled(page);
  await expectNoRecoveryNotice(page);
  await expectNoCurrentSection(page);
  await expectNothingToUndo(page);
  await expectEditorFocused(page);

  // Typed without a click into the document: the session starts with the focus.
  await page.keyboard.type(PROBE_TEXT);
  await page.waitForFunction(containsText, PROBE_TEXT, { timeout: 15000 });

  // The status bar already reads "Saved locally" before typing, so give the
  // autosave triggered by the keystrokes time to reach IndexedDB.
  await page.waitForTimeout(1000);

  // The typed edit must survive a full page reload.
  await reloadSession(page);
  await page.waitForFunction(containsText, PROBE_TEXT, { timeout: 15000 });
  await expectNoCurrentSection(page);
  await expectNothingToUndo(page);
}

async function proveUndoBoundary({ page, baseUrl }) {
  await openSession(page, baseUrl);

  // Replace the whole document, reload, and press Ctrl+Z without having edited
  // anything in the new session.
  await page.click('.ow-prose');
  await page.keyboard.press('Control+a');
  await page.keyboard.type(REPLACEMENT_TEXT);
  await page.waitForFunction(hasText, REPLACEMENT_TEXT, { timeout: 15000 });
  await page.waitForTimeout(1000);

  await reloadSession(page);
  const restored = await page.evaluate(proseText);
  if (restored !== REPLACEMENT_TEXT) {
    throw new Error(`The replaced document did not survive the reload (now "${restored}")`);
  }
  await expectNothingToUndo(page);

  await page.click('.ow-prose');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  const afterBareUndo = await page.evaluate(proseText);
  if (afterBareUndo !== REPLACEMENT_TEXT) {
    const cause = afterBareUndo.includes(DEMO_MARKER)
      ? 'the built-in demo document is back'
      : `it now reads "${afterBareUndo}"`;
    throw new Error(`Ctrl+Z without any edit in this session changed the document: ${cause}`);
  }

  // An edit made in this session is still undone, exactly one step deep.
  await page.keyboard.press('Control+End');
  await page.keyboard.type(EDIT_TEXT);
  await page.waitForFunction(hasText, `${REPLACEMENT_TEXT}${EDIT_TEXT}`, { timeout: 15000 });
  await page.keyboard.press('Control+z');
  await page.waitForFunction(hasText, REPLACEMENT_TEXT, { timeout: 15000 });
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  const afterSecondUndo = await page.evaluate(proseText);
  if (afterSecondUndo !== REPLACEMENT_TEXT) {
    throw new Error(`A second Ctrl+Z reached behind the persisted document (now "${afterSecondUndo}")`);
  }

  // Give an autosave triggered by the undo time to land, then make sure the
  // persisted document is still the replaced one.
  await page.waitForTimeout(1000);
  await reloadSession(page);
  const persisted = await page.evaluate(proseText);
  if (persisted !== REPLACEMENT_TEXT) {
    throw new Error(`The undo steps leaked into the persisted document (now "${persisted}")`);
  }
  await expectNothingToUndo(page);
}

async function proveOutlineFollowsCaret({ page, baseUrl }) {
  await openSession(page, baseUrl);
  await accessSessionStore(page, DOC_KEY, LEADING_PARAGRAPH_DOC);
  await reloadSession(page);
  await page.waitForFunction(hasText, 'INTRO-PARAGRAPHLEADING-HEADING', { timeout: 15000 });
  await expectNoCurrentSection(page);
  await expectNothingToUndo(page);
}

async function proveUnreadableValues({ page, baseUrl }) {
  await openSession(page, baseUrl);

  const storedValues = [
    ['a document with a node this build does not know', UNREADABLE_DOC],
    ['a value that is not a document', 'OPENWRITE-NOT-A-DOCUMENT'],
  ];
  for (const [what, storedValue] of storedValues) {
    // Put it into the session store behind the app's back and reload.
    await storeUnreadableSession(page, storedValue);
    await reloadSession(page);

    const note = await readStatusNote(page, (text) => text.includes('unreadable'));
    if (!note.includes('unreadable')) {
      throw new Error(`The editor replaced ${what} without a notice (status: "${note}")`);
    }

    const blankPage = await page.evaluate(proseText);
    if (blankPage.trim() !== '') {
      throw new Error(`The editor rendered ${what} instead of a blank page ("${blankPage}")`);
    }

    const recovery = await accessSessionStore(page, RECOVERY_KEY);
    if (!sameJson(recovery, storedValue)) {
      throw new Error(`The recovery copy does not hold ${what} (got ${JSON.stringify(recovery)})`);
    }

    // The notice is announced, and its download hands out the stored session as
    // it was.
    await expectRecoveryNotice(page, { locked: false });
    // A kept copy means the page can be edited: the lock is not over-applied.
    await expectToolbarEnabled(page);
    await expectStoredCopyDownload(page, { ...STORED_SESSION, doc: storedValue });

    // Writing on the blank page must not touch the recovery copy.
    await page.click('.ow-prose');
    await page.keyboard.type(TYPED_TEXT);
    await page.waitForFunction(hasText, TYPED_TEXT, { timeout: 15000 });
    await page.waitForTimeout(1000);
    // The autosave replaced the status-bar note; the notice is still there.
    await expectRecoveryNotice(page, { locked: false });
    await dismissRecoveryNotice(page);

    await reloadSession(page);
    const typed = await page.evaluate(proseText);
    if (typed !== TYPED_TEXT) {
      throw new Error(`The text typed after ${what} did not survive the reload (now "${typed}")`);
    }
    await expectNoRecoveryNotice(page);
    const recoveryAfterTyping = await accessSessionStore(page, RECOVERY_KEY);
    if (!sameJson(recoveryAfterTyping, storedValue)) {
      throw new Error(`The autosave overwrote the recovery copy of ${what}`);
    }
  }
}

async function proveLockedWithoutRecoveryCopy({ baseUrl, newPage }) {
  const page = await newPage();
  await page.addInitScript(failRecoveryWrites, { key: RECOVERY_KEY });
  await openSession(page, `${baseUrl}?proof=no-recovery-copy`);
  await storeUnreadableSession(page, UNREADABLE_DOC);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.ow-prose');

  const note = await readStatusNote(page, (text) => text.includes('unreadable'));
  if (!note.includes('locked')) {
    throw new Error(`No recovery copy could be kept, but the editor was not reported as locked (status: "${note}")`);
  }
  // The release would follow right after the notice.
  await page.waitForTimeout(500);
  if (await page.evaluate(isEditable)) {
    throw new Error('The editor was released for editing although no copy of the stored document could be kept');
  }
  // The toolbar follows the lock: formatting that cannot be saved is not offered.
  await expectToolbarDisabled(page);
  const stored = await accessSessionStore(page, DOC_KEY);
  if (!sameJson(stored, UNREADABLE_DOC)) {
    throw new Error('The unreadable stored document was changed while editing is locked');
  }

  // The locked session still has a way to the stored document: the notice
  // says what is going on, and its download hands the session out.
  await expectRecoveryNotice(page, { locked: true });
  await expectStoredCopyDownload(page, { ...STORED_SESSION, doc: UNREADABLE_DOC });

  // Without the fault a reload reports the document and keeps the copy: the
  // lock is not a dead end.
  await openSession(page, baseUrl);
  const afterReload = await readStatusNote(page, (text) => text.includes('unreadable'));
  if (!afterReload.includes('unreadable')) {
    throw new Error(`After a reload without the storage fault the unreadable document was not reported (status: "${afterReload}")`);
  }
  const recovery = await accessSessionStore(page, RECOVERY_KEY);
  if (!sameJson(recovery, UNREADABLE_DOC)) {
    throw new Error(`The recovery copy was not stored without the storage fault (got ${JSON.stringify(recovery)})`);
  }
  await expectRecoveryNotice(page, { locked: false });
}

async function proveNothingSavedWhileLoading({ baseUrl, newPage }) {
  const page = await newPage();
  await page.addInitScript(holdSessionStore, {
    dbName: SESSION_DB,
    storeName: SESSION_STORE,
    key: DOC_KEY,
  });
  await openSession(page, baseUrl);
  await accessSessionStore(page, DOC_KEY, PROTECTED_DOC);

  // From here on the stored session stays unread until the proof releases it.
  await page.goto(`${baseUrl}?proof=slow-session`, { waitUntil: 'commit' });
  await page.waitForSelector('.ow-prose');
  await page.waitForTimeout(500);
  if (await page.evaluate(isEditable)) {
    throw new Error('The session store lock did not hold: the scenario cannot reach the loading window');
  }
  // Nothing to press in the toolbar either while the session is loading.
  await expectToolbarDisabled(page);

  // The read-only editor shows a placeholder here; saving it would replace the
  // stored document.
  await page.keyboard.press('Control+s');
  const note = await readStatusNote(page, (text) => text.includes('No snapshot saved'));
  await page.evaluate(() => window.__openwriteProofRelease());
  await waitHydrated(page);
  await expectToolbarEnabled(page);

  await openSession(page, baseUrl);
  const stored = await accessSessionStore(page, DOC_KEY);
  if (!sameJson(stored, PROTECTED_DOC)) {
    throw new Error(
      `Ctrl+S pressed while the session was loading overwrote the stored document (now ${JSON.stringify(stored)})`,
    );
  }
  if (!note.includes('No snapshot saved')) {
    throw new Error(`Ctrl+S while the session was loading was not reported (status: "${note}")`);
  }
}

async function proveTrackingSession({ page, baseUrl }) {
  const toggle = '.ow-changes button[aria-pressed]';
  await openSession(page, baseUrl);

  // The recording starts switched off.
  await page.click('#ow-ribbon-tab-review');
  if ((await page.getAttribute(toggle, 'aria-pressed')) !== 'false') {
    throw new Error('The recording of the changes starts switched on');
  }

  // Switched on and named: the panel keeps the author, and the next change
  // carries the name.
  await page.click(toggle);
  await page.waitForTimeout(200);
  await page.click('.ow-changes-open');
  await page.waitForSelector('.ow-changes-panel');
  await page.fill('.ow-changes-author input', 'Ada');
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  await page.click('.ow-prose p >> nth=0');
  await page.keyboard.press('End');
  await page.keyboard.type(' recorded');
  await page.waitForFunction(containsText, 'recorded', { timeout: 15000 });
  if ((await page.locator('.ow-prose ins[data-author="Ada"]').count()) < 1) {
    throw new Error('The change did not carry the name typed into the panel');
  }

  // A reload keeps the recording and the name — the session owns both.
  await page.waitForTimeout(1000);
  await reloadSession(page);
  await page.click('#ow-ribbon-tab-review');
  if ((await page.getAttribute(toggle, 'aria-pressed')) !== 'true') {
    throw new Error('The recording did not survive the reload');
  }
  await page.click('.ow-changes-open');
  await page.waitForSelector('.ow-changes-panel');
  const keptAuthor = await page.inputValue('.ow-changes-author input');
  if (keptAuthor !== 'Ada') {
    throw new Error(`The author did not survive the reload (now "${keptAuthor}")`);
  }

  // Switched off, the off state survives the next reload, the name stays.
  await page.click(toggle);
  await page.waitForTimeout(200);
  await page.waitForTimeout(600);
  await reloadSession(page);
  await page.click('#ow-ribbon-tab-review');
  if ((await page.getAttribute(toggle, 'aria-pressed')) !== 'false') {
    throw new Error('The switched-off recording did not survive the reload');
  }
  await page.click('.ow-changes-open');
  await page.waitForSelector('.ow-changes-panel');
  const authorAfterOff = await page.inputValue('.ow-changes-author input');
  if (authorAfterOff !== 'Ada') {
    throw new Error(`Switching the recording off lost the author (now "${authorAfterOff}")`);
  }

  // Leave the session clean for the scenarios that follow.
  await page.fill('.ow-changes-author input', '');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
}

const SCENARIOS = {
  'session-start': [
    'editor read-only and toolbar disabled until the session is applied, focused and at the document start, edit survives a reload',
    proveSessionStart,
  ],
  'undo-boundary': [
    'undo history starts at the persisted document (Ctrl+Z without an edit has nothing to undo)',
    proveUndoBoundary,
  ],
  outline: ['outline marks no section in front of the first heading', proveOutlineFollowsCaret],
  'unreadable-values': [
    'unreadable stored values (unknown node, not a document) reported by a notice that stays and hands the stored session out as a file; kept as a recovery copy',
    proveUnreadableValues,
  ],
  locked: [
    'editing stays locked when no recovery copy can be kept, toolbar included; the notice says so and hands the session out all the same',
    proveLockedWithoutRecoveryCopy,
  ],
  'save-window': [
    'Ctrl+S while the session is loading leaves the stored document untouched, and the toolbar offers nothing',
    proveNothingSavedWhileLoading,
  ],
  tracking: [
    'the recording of the changes and its author survive a reload, on and off, and switching off keeps the name',
    proveTrackingSession,
  ],
};

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:session".');
  }
  const requested = process.argv.slice(2);
  const unknown = requested.filter((name) => !SCENARIOS[name]);
  if (unknown.length > 0) {
    throw new Error(
      `Unknown scenario(s): ${unknown.join(', ')}. Known scenarios: ${Object.keys(SCENARIOS).join(', ')}`,
    );
  }

  let browser;
  let server;

  try {
    server = await startPreviewServer();
    const baseUrl = server.baseUrl;
    browser = await launchBrowser();
    const runtimeErrors = [];
    const newPage = async () => {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      seedLocalFlags(page);
      // This proof guards the persistence of a session that is kept: the
      // opt-in switch of the keeping is turned on for every page before the
      // app runs (the privacy proof guards the default where it is off).
      page.addInitScript((key) => {
        window.localStorage.setItem(key, 'on');
      }, KEEP_KEY);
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

    console.log('[SESSION-PERSISTENCE-PROOF] PASS');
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
  console.error('[SESSION-PERSISTENCE-PROOF] FAIL:', err);
  process.exit(1);
});
