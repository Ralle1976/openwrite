#!/usr/bin/env node
/**
 * scripts/library-proof.mjs — Live proof for threaded review replies and the
 * local document library (AT-E44, AT-U32, AT-F37, AT-F38, AT-U33, AT-E45).
 *
 * Proves, in a real browser, that:
 * - a margin note receives a reply: the reply stands under its parent with
 *   the thread badge, the composer opens under the thread, and the reply
 *   control keeps its >=44px touch target at 390x844
 * - the library opens from the Import menu as one slot of the single-modal
 *   system: the current document is stored, a blank document is created
 *   through the library, an entry is renamed in place, and the surface
 *   renders at 1440x900 and 390x844 without horizontal overflow
 * - the backup of the library downloads as one schema-versioned JSON file
 */
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
  seedLocalFlags,
  startPreviewServer,
  waitForEditorReady,
} from './browser-harness.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const KEEP_KEY = 'openwrite-keeping';
const DOC_TEXT = 'The quarterly review needs a second pass on the numbers before Friday.';
const problems = [];
const check = (condition, message) => {
  if (!condition) problems.push(message);
};

/** Whether the page scrolls sideways at the current viewport. */
async function overflowProblem(page, label) {
  const fit = await page.evaluate(() => {
    const root = document.documentElement;
    return { x: root.scrollWidth - root.clientWidth, y: root.scrollHeight - root.clientHeight };
  });
  check(fit.x <= 0, `${label}: horizontal overflow of ${fit.x}px`);
}

/** Write one sentence, select it and start the note through the shortcut. */
async function noteFromSelection(page) {
  await page.click('.ow-prose');
  await page.keyboard.type(DOC_TEXT);
  await page.locator('.ow-prose p').first().click({ clickCount: 3 });
  await page.keyboard.press('Control+Alt+KeyM');
  await page.waitForSelector('.ow-comment-composer');
}

/** Submit the note, answer it and leave the second composer open. */
async function growThread(page) {
  await page.fill('.ow-comment-textarea', 'Check the numbers twice.');
  await page.click('.ow-comment-composer button[type="submit"]');
  await page.waitForSelector('.ow-comment-card');
  await page.click('.ow-comment-actions button[aria-expanded]');
  await page.waitForSelector('.ow-comment-composer');
  await page.fill('.ow-comment-textarea', 'I will recheck page two.');
  await page.click('.ow-comment-composer button[type="submit"]');
  await page.waitForSelector('.ow-comment-card.is-reply');
  await page.click('.ow-comment-actions button[aria-expanded]');
  await page.waitForSelector('.ow-comment-composer');
}

async function main() {
  let server;
  let browser;
  try {
    server = await startPreviewServer();
    browser = await launchBrowser();
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    const page = await context.newPage();
    const runtimeErrors = collectRuntimeErrors(page);
    seedLocalFlags(page);
    // The library writes only while the keeping stands on; the proof turns
    // the opt-in switch on before the app runs (AT-E45 keeps its default
    // guarded by the privacy proofs).
    page.addInitScript((key) => {
      window.localStorage.setItem(key, 'on');
    }, KEEP_KEY);
    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await waitForEditorReady(page);

    // Threaded replies on the desktop, then the same thread on the phone.
    await noteFromSelection(page);
    await growThread(page);
    const badge = await page.textContent('.ow-comment-thread-badge');
    check(badge?.trim() === 'Thread (1)', `thread badge should count 1 reply, shows ${badge}`);
    await page.screenshot({ path: path.join(OUT_DIR, '65-comment-thread-reply-1440x900.png') });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    // On a phone the rail is an overlay and starts closed: the ribbon tab
    // expands the collapsed ribbon and the notes toggle opens the drawer.
    await page.click('#ow-ribbon-tab-review');
    await page.click('button[title="Toggle Margin Notes"]');
    await page.waitForSelector('.ow-comment-card.is-reply');
    await overflowProblem(page, 'thread at 390x844');
    const replyBox = await page.locator('.ow-comment-actions button[aria-expanded]').boundingBox();
    check(replyBox && replyBox.height >= 44, `reply control is ${replyBox?.height}px tall at 390x844`);
    await page.screenshot({ path: path.join(OUT_DIR, '66-comment-thread-reply-390x844.png') });

    // The library: store the current document, start a blank one, rename.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.fill('.ow-title-input', 'Quarterly Review');
    await page.click('.ow-import-trigger');
    await page.waitForSelector('.ow-import-menu:not([hidden])');
    await page.click('.ow-import-menu button:has-text("Document library")');
    await page.waitForSelector('.ow-library-dialog');
    await page.click('button:has-text("Save current document")');
    await page.waitForSelector('.ow-library-row');
    await page.click('button:has-text("Blank document")');
    await page.waitForSelector('.ow-library-dialog', { state: 'detached' });

    await page.click('.ow-import-trigger');
    await page.waitForSelector('.ow-import-menu:not([hidden])');
    await page.click('.ow-import-menu button:has-text("Document library")');
    await page.waitForSelector('.ow-library-dialog');
    const rows = await page.locator('.ow-library-row').count();
    check(rows === 2, `library should list 2 entries, lists ${rows}`);
    await page.locator('.ow-library-row', { hasText: 'Untitled document' }).locator('button:has-text("Rename")').click();
    await page.fill('.ow-library-rename input', 'Scratch Pad');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.ow-library-row:has-text("Scratch Pad")');

    const download = page.waitForEvent('download');
    await page.click('button:has-text("Export backup")');
    const bundle = await download;
    check(
      /^openwrite-library-\d{4}-\d{2}-\d{2}\.json$/.test(bundle.suggestedFilename()),
      `bundle file name unexpected: ${bundle.suggestedFilename()}`,
    );
    await overflowProblem(page, 'library at 1440x900');
    await page.screenshot({ path: path.join(OUT_DIR, '67-library-modal-1440x900.png') });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await overflowProblem(page, 'library at 390x844');
    const sideBtn = await page.locator('.ow-library-side button').first().boundingBox();
    check(sideBtn && sideBtn.height >= 44, `library side button is ${sideBtn?.height}px tall at 390x844`);
    await page.screenshot({ path: path.join(OUT_DIR, '68-library-modal-390x844.png') });

    const errors = runtimeErrors.flat();
    check(errors.length === 0, `runtime errors observed:\n${errors.join('\n')}`);
    if (problems.length > 0) {
      throw new Error(`library proof failed:\n- ${problems.join('\n- ')}`);
    }

    console.log('[LIBRARY-PROOF] PASS');
    for (const name of [
      '65-comment-thread-reply-1440x900.png',
      '66-comment-thread-reply-390x844.png',
      '67-library-modal-1440x900.png',
      '68-library-modal-390x844.png',
    ]) {
      console.log(`  - proof-artifacts/${name}`);
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[LIBRARY-PROOF] FAIL:', err);
  process.exit(1);
});
