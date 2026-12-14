#!/usr/bin/env node
/**
 * scripts/merge-band-proof.mjs — the mail merge and an open band
 * (`AT-F34`, `AT-F31`, `AT-U29`).
 *
 * Proves, in a real browser at 1280x800 and at 390x844, that:
 * - while a record stands projected, an open band edits the template and not
 *   the projection: a merge chip writes its placeholder into the open half,
 *   typing goes on behind it, and the half at rest shows the record again
 * - the record navigator hides no part of the header of the first page, and
 *   the navigator and the find bar never cover the tools of an open band:
 *   both stand under them, and a click on either leaves the band open
 * - `Escape` out of the band brings the focus back to its half and keeps the
 *   navigator; a step of the navigator keeps the band open
 * - one `Escape` has one surface to close: in the field of the find bar it
 *   closes that bar and leaves the band, and with the focus fallen onto the
 *   body it closes the band and leaves the find bar
 * - without the navigator the bands show the template with its placeholders
 */
import fs from 'node:fs';
import path from 'node:path';
import { collectRuntimeErrors, launchBrowser, loadTemplate, seedLocalFlags, startPreviewServer } from './browser-harness.mjs';
import {
  DESKTOP,
  MOBILE,
  canvasBoxes,
  closeMergeModal,
  focusName,
  openMergeModal,
  overlapArea,
  pickMergeSource,
  writeMergeSource,
} from './merge-proof-helpers.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const problems = [];

function check(condition, message) {
  if (!condition) {
    problems.push(message);
  }
}

/** A bar under the tools of an open band shares no pixel with them and starts below them. */
function barUnderTools(tools, bar, label) {
  const shared = overlapArea(tools, bar);
  if (shared === 0 && bar.top >= tools.bottom) return;
  problems.push(
    `${label}: the bar and the band's tools share ${shared ?? 'an unknown'} px² (tools ${JSON.stringify(tools)}, bar ${JSON.stringify(bar)})`,
  );
}

/** Two boxes on one canvas share no pixel. */
function apart(a, b, label) {
  const shared = overlapArea(a, b);
  if (shared === 0) return;
  problems.push(`${label}: the boxes share ${shared ?? 'an unknown'} px² (${JSON.stringify(a)}, ${JSON.stringify(b)})`);
}

async function proveDevice(page, device, csvFile, shots) {
  const size = `${page.viewportSize().width}x${page.viewportSize().height}`;
  await openMergeModal(page, 'Mail merge source');
  await pickMergeSource(page, csvFile);
  await closeMergeModal(page);

  // --- The navigator and an open band share the top of the canvas --------
  await page.click('.ow-segmented-btn:has-text("Paged Preview")');
  await page.waitForSelector('.ow-paged-stack');
  await page.waitForTimeout(300);
  const half = page.locator('.ow-live-header .ow-band-half.is-left').first();
  const atRest = async () => ((await half.textContent()) ?? '').trim();

  // The navigator hides nothing the writer has to reach: the header of the first page lies clear of it.
  const docked = await canvasBoxes(page);
  apart(docked.bar, docked.half, `${device}: the navigator over the header half of the first page`);

  await half.click();
  const field = page.locator('.ow-band.is-open .ow-band-field').nth(0);
  await field.waitFor({ state: 'visible', timeout: 3000 });
  // At rest the half shows the resolved title; the open field holds the template's token.
  const opened = await field.inputValue();
  check(opened === '{title}', `the open band holds "${opened}" instead of the template's token`);
  const openedBoxes = await canvasBoxes(page);
  barUnderTools(openedBoxes.tools, openedBoxes.bar, `${device}: the navigator with an open band`);
  // A page at 100 % is wider than a phone: the shot starts at the left edge of the canvas.
  await page.evaluate(() => document.querySelector('.ow-canvas-scroll').scrollTo({ left: 0 }));
  await shot(page, `${device === 'desktop' ? 41 : 42}-merge-band-open-${size}.png`, shots);

  // A chip of the field list writes into the open half; typing goes on behind the placeholder.
  const focusInBand = () => page.evaluate(() => Boolean(document.activeElement?.closest('.ow-band')));
  await field.press('End');
  await page.keyboard.type(' — ');
  await page.click('.ow-merge-fields button >> nth=0');
  check(await focusInBand(), 'a click on a merge chip took the focus out of the open band');
  await page.keyboard.type(' from ');
  await page.focus('.ow-merge-fields button >> nth=1');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  check(await focusInBand(), 'a merge chip reached by keyboard kept the focus out of the open band');
  await page.keyboard.type(' tail');
  const edited = await field.inputValue();
  check(edited.endsWith(' — {{name}} from {{city}} tail'), `the open band holds "${edited}" instead of the template with its new placeholders`);

  // A step of the navigator leaves the band open and the bar where it stands.
  const boxes = await canvasBoxes(page);
  await page.click('.ow-merge-bar button[aria-label="Next record"]');
  check((await page.locator('.ow-band.is-open').count()) === 1, 'a step of the navigator closed the open band');
  barUnderTools(boxes.tools, boxes.bar, `${device}: the navigator with an open band`);

  // `Escape` ends the editing; the half takes the focus back and shows the record.
  await field.press('Escape');
  await page.waitForSelector('.ow-band.is-open', { state: 'detached' });
  check((await page.locator('.ow-merge-bar').count()) === 1, 'Escape out of the band closed the navigator too');
  const focusAfterBand = await focusName(page);
  check(focusAfterBand === 'header half on page 1', `Escape out of the band left the focus on "${focusAfterBand}"`);
  const projected = await atRest();
  check(
    projected.includes('Max from München tail') && !projected.includes('{{'),
    `the band at rest shows "${projected}" instead of the projected record`,
  );

  // Without the navigator the bands show the template.
  await page.click('.ow-merge-bar button[aria-label="Close mail merge"]');
  await page.waitForSelector('.ow-merge-bar', { state: 'detached' });
  const template = await atRest();
  check(template.includes('{{name}} from {{city}} tail'), `without the navigator the band shows "${template}" instead of the template`);

  // --- The find bar and an open band share the top of the canvas ---------
  await page.click('.ow-segmented-btn:has-text("Write")');
  await page.waitForSelector('.ow-prose h1');
  await page.waitForTimeout(250);
  await page.click('.ow-live-header .ow-band-half.is-left');
  const writeField = page.locator('.ow-band.is-open .ow-band-field').nth(0);
  await writeField.waitFor({ state: 'visible', timeout: 3000 });
  await page.keyboard.press('Control+f');
  await page.waitForSelector('.ow-find-bar');
  const withFind = await canvasBoxes(page);
  check((await page.locator('.ow-band.is-open').count()) === 1, 'opening the find bar closed the band');
  barUnderTools(withFind.tools, withFind.find, `${device}: the find bar with an open band`);
  await shot(page, `${device === 'desktop' ? 43 : 44}-find-bar-under-band-tools-${size}.png`, shots);

  // A click on the find bar leaves the band open and the bar where it stands.
  await page.click('.ow-find-bar button:has-text("Aa")');
  check((await page.locator('.ow-band.is-open').count()) === 1, 'a click on the find bar closed the band');
  barUnderTools(withFind.tools, (await canvasBoxes(page)).find, `${device}: the find bar after a click on it`);

  // `Escape` in the field of the find bar closes that bar alone: the key
  // belongs to the surface that has the focus, and the band stays.
  await page.focus('.ow-find-bar .ow-find-input');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.ow-find-bar', { state: 'detached' });
  check((await page.locator('.ow-band.is-open').count()) === 1, 'Escape in the find bar closed the band too');

  // With the focus fallen out of the band onto the body — where a print-media
  // round trip leaves it — `Escape` closes the band alone; a find bar open
  // beside it keeps the next one.
  await page.keyboard.press('Control+f');
  await page.waitForSelector('.ow-find-bar');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Escape');
  await page.waitForSelector('.ow-band.is-open', { state: 'detached' });
  check(
    (await page.locator('.ow-find-bar').count()) === 1,
    'Escape out of the body closed the find bar with the band',
  );
  await page.keyboard.press('Escape');
  await page.waitForSelector('.ow-find-bar', { state: 'detached' });
}

async function shot(page, name, shots) {
  await page.screenshot({ path: path.join(OUT_DIR, name), animations: 'disabled', caret: 'hide' });
  shots.push(name);
}

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" first.');
  }
  const csvFile = writeMergeSource('band');
  const shots = [];

  let browser;
  let server;
  try {
    server = await startPreviewServer();
    browser = await launchBrowser();
    const runtimeErrors = [];
    try {
      for (const [device, viewport] of [
        ['desktop', DESKTOP],
        ['mobile', MOBILE],
      ]) {
        const context = await browser.newContext({ viewport, acceptDownloads: true });
        const page = await context.newPage();
        runtimeErrors.push(...collectRuntimeErrors(page));
        seedLocalFlags(page);
        await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
        await loadTemplate(page, 'Technical Specification');
        await page.waitForTimeout(400);
        await proveDevice(page, device, csvFile, shots);
        await context.close();
      }
    } catch (error) {
      // A step that gives up early still reports what the checks collected until then.
      if (problems.length === 0) throw error;
      throw new Error(`${error.message}\n- ${problems.join('\n- ')}`);
    }

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors observed:\n${runtimeErrors.join('\n')}`);
    }
    if (problems.length > 0) {
      throw new Error(`merge band proof failed:\n- ${problems.join('\n- ')}`);
    }

    console.log('[MERGE-BAND-PROOF] PASS');
    for (const file of shots) {
      console.log(`  - ${path.relative(process.cwd(), path.join(OUT_DIR, file))}`);
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[MERGE-BAND-PROOF] FAIL:', err);
  process.exit(1);
});
