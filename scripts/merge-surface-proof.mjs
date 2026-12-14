#!/usr/bin/env node
/**
 * scripts/merge-surface-proof.mjs — the mail merge at 390x844 and in German
 * (`AT-U28`, `AT-U29`).
 *
 * Proves, in a real browser, that the source modal and the record navigator
 * render at 390 × 844 and at 1280 × 800, in English and in German, without a
 * horizontal overflow, a control outside the viewport or text cut off; that
 * the modal never covers more than 70 % of a phone however long the field
 * list grows, with its last field still reachable; that the navigator of a
 * phone reads as three lines, the field list, the steps and the exports; and
 * that closing a surface hands the focus back to the control that opened it.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { collectRuntimeErrors, launchBrowser, loadTemplate, seedLocalFlags, startPreviewServer } from './browser-harness.mjs';
import { clippedSelects } from './select-fit.mjs';
import {
  DESKTOP,
  MOBILE,
  barLines,
  closeMergeModal,
  fitProblems,
  focusName,
  openMergeModal,
  phoneLineProblems,
  pickMergeSource,
  viewportShare,
  writeMergeSource,
} from './merge-proof-helpers.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const WIDE_FIELDS = 30;
const problems = [];

function check(condition, message) {
  if (!condition) {
    problems.push(message);
  }
}

/** A source with more fields than a phone's modal can show at once: the 70 % rule has something to bite. */
function writeWideSource() {
  const names = Array.from({ length: WIDE_FIELDS }, (_, index) => `field${String(index + 1).padStart(2, '0')}`);
  const values = names.map((_, index) => `Wert${index + 1}`);
  const file = path.join(os.tmpdir(), 'merge-proof-wide.csv');
  fs.writeFileSync(file, `${names.join(',')}\n${values.join(',')}\n`, 'utf8');
  return file;
}

/** The fit of a surface: no overflow, no control outside, no text or option cut off. */
async function checkFit(page, surface, label, selectScope) {
  problems.push(...(await fitProblems(page, surface, label)));
  const cut = await clippedSelects(page, selectScope, 1);
  check(cut.length === 0, `${label}: a select cuts an option short: ${JSON.stringify(cut)}`);
}

/** The rule of the overlay surfaces below 900 px: the modal covers at most 70 % of the screen, its last field stays reachable. */
async function checkModalRule(page) {
  const share = await viewportShare(page, '.ow-modal');
  check(share !== null && share <= 0.7, `the merge modal covers ${((share ?? 1) * 100).toFixed(0)}% of the screen instead of at most 70%`);
  const list = await page.evaluate(() => {
    const modal = document.querySelector('.ow-modal');
    const last = modal.querySelector('.ow-merge-field-list li:last-child');
    last.scrollIntoView({ block: 'nearest' });
    const field = last.getBoundingClientRect();
    const box = modal.getBoundingClientRect();
    return { reachable: field.top >= box.top && field.bottom <= box.bottom, counted: modal.querySelectorAll('.ow-merge-field-name').length };
  });
  check(list.counted === WIDE_FIELDS, `the field list of the modal names ${list.counted} of ${WIDE_FIELDS} fields`);
  check(list.reachable, 'the field list of the merge modal cuts its last field off');
  await page.evaluate(() => document.querySelector('.ow-modal-body').scrollTo(0, 0));
}

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" first.');
  }
  const csvFile = writeMergeSource('surface');
  const wideFile = writeWideSource();
  const shots = [];
  const shot = async (page, name) => {
    const file = path.join(OUT_DIR, name);
    await page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });
    shots.push(file);
  };

  let browser;
  let server;
  try {
    server = await startPreviewServer();
    browser = await launchBrowser();
    const context = await browser.newContext({ viewport: MOBILE, acceptDownloads: true });
    const page = await context.newPage();
    const runtimeErrors = collectRuntimeErrors(page);
    seedLocalFlags(page);
    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await loadTemplate(page, 'Technical Specification');
    await page.waitForTimeout(400);

    // --- 390x844, English --------------------------------------------------
    await openMergeModal(page, 'Mail merge source');
    await pickMergeSource(page, wideFile);
    check(
      (await page.locator('.ow-modal button[aria-label="Close mail merge source"]').count()) === 1 &&
        (await page.locator('.ow-modal-backdrop').count()) === 1,
      'the merge modal on a phone has no backdrop and close button to dismiss it',
    );
    await checkModalRule(page);
    await checkFit(page, '.ow-modal', 'merge modal mobile', '.ow-modal select');
    await shot(page, '27-merge-source-modal-390x844.png');

    // A source of two fields for the navigator.
    await page.click('.ow-modal button:has-text("Remove source")');
    await page.waitForSelector('.ow-merge-source', { state: 'detached' });
    await pickMergeSource(page, csvFile);
    await closeMergeModal(page);
    await checkFit(page, '.ow-merge-bar', 'merge bar mobile', '.ow-merge-bar select');
    problems.push(...phoneLineProblems(await barLines(page), 'the English'));
    await shot(page, '22-merge-bar-mobile-390x844.png');

    // --- German at 1280x800 ------------------------------------------------
    await page.setViewportSize(DESKTOP);
    await page.click('.ow-locale-btn:has-text("DE")');
    await page.waitForFunction(() => document.documentElement.lang === 'de');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ow-merge-bar', { state: 'detached' });
    const germanEntries = await page.locator('.ow-import-menu button:has-text("Serienbrief-Quelle")').count();
    check(germanEntries === 1, 'the German Import menu does not carry exactly one merge entry');
    await page.click('.ow-import-trigger');
    await page.waitForSelector('.ow-import-menu:not([hidden])');
    await page.click('.ow-import-menu button:has-text("Serienbrief-Quelle")');
    await page.waitForSelector('.ow-modal');
    await pickMergeSource(page, csvFile);
    const germanSummary = (await page.locator('.ow-merge-summary').textContent()) ?? '';
    check(germanSummary.includes('Datensätze'), `the German source summary says "${germanSummary}"`);
    await checkFit(page, '.ow-modal', 'merge modal german', '.ow-modal select');
    await shot(page, '28-merge-source-modal-german-1280x800.png');
    await closeMergeModal(page);
    const germanFocus = await focusName(page);
    check(germanFocus === 'import trigger', `closing the merge modal left the focus on "${germanFocus}" instead of the import trigger`);
    const germanCount = (await page.locator('.ow-merge-bar .ow-find-count').textContent()) ?? '';
    check(germanCount.includes('Datensatz 1 von 2'), `the German navigator says "${germanCount}" instead of "Datensatz 1 von 2"`);
    await checkFit(page, '.ow-merge-bar', 'merge bar german', '.ow-merge-bar select');
    await shot(page, '23-merge-german-1280x800.png');

    // --- German at 390x844 -------------------------------------------------
    await page.setViewportSize(MOBILE);
    await page.waitForTimeout(400);
    await checkFit(page, '.ow-merge-bar', 'merge bar german mobile', '.ow-merge-bar select');
    problems.push(...phoneLineProblems(await barLines(page), 'the German'));
    await shot(page, '39-merge-bar-german-390x844.png');
    await openMergeModal(page, 'Serienbrief-Quelle');
    await checkFit(page, '.ow-modal', 'merge modal german mobile', '.ow-modal select');
    await shot(page, '29-merge-source-modal-german-390x844.png');
    await closeMergeModal(page);

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors observed:\n${runtimeErrors.join('\n')}`);
    }
    if (problems.length > 0) {
      throw new Error(`merge surface proof failed:\n- ${problems.join('\n- ')}`);
    }

    console.log('[MERGE-SURFACE-PROOF] PASS');
    for (const file of shots) {
      console.log(`  - ${path.relative(process.cwd(), file)}`);
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[MERGE-SURFACE-PROOF] FAIL:', err);
  process.exit(1);
});
