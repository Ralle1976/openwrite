#!/usr/bin/env node
/**
 * scripts/even-odd-bands-proof.mjs — The backs of the sheets carry bands of
 * their own
 *
 * Proves, in a real browser, that:
 * - Page Setup turns the even pages on: they start with the bands of the
 *   document, take a head of their own and lose their foot
 * - the paged preview shows that head on the even pages only, no foot there,
 *   and the running bands on the odd pages
 * - a click on the head of an even page opens the band of the even pages — the
 *   row names it and stays in view above the second sheet — and a typed page
 *   token resolves on every even page with its own number; the odd pages do
 *   not follow, and a change of the running head leaves the even pages as they
 *   are
 * - the even pages come back from the Word and the OpenDocument file the app
 *   exports, and they survive a reload
 * - Page Setup shows the even pages, head and foot, inside a 1280x800 viewport
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
  loadTemplate,
  seedLocalFlags,
  startPreviewServer,
} from './browser-harness.mjs';
import { KEEP_KEY } from './session-proof-helpers.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const PAGE_SETUP_TRIGGER = 'button[title="Page Setup (Paper, Margins, Header & Footer)"]';
const TITLE = 'Double-sided proof';
const BACK_HEAD = 'Back of the sheet';

const problems = [];

function check(condition, message) {
  if (!condition) problems.push(message);
}

/** Download one export of the document and return the bytes. */
async function downloadExport(page, menuText, fileName) {
  await page.click('.ow-export-trigger');
  await page.waitForTimeout(200);
  const downloadPromise = page.waitForEvent('download', { timeout: 20000 });
  await page.click(`.ow-export-menu [role="menuitem"]:has-text("${menuText}")`);
  const download = await downloadPromise;
  // The export is a test result, not gallery evidence: it stays in the temp
  // directory of the machine that ran the proof.
  const target = path.join(os.tmpdir(), fileName);
  await download.saveAs(target);
  return fs.readFileSync(target);
}

/** The text of a half of a band on a page of the paged preview; null without the band. */
async function readHalf(page, pageNumber, band, side = 'left') {
  return page.evaluate(
    ({ pageNumber, band, side }) => {
      const card = document.querySelectorAll('.ow-paged-stack .ow-page-card')[pageNumber - 1];
      if (!card) return 'no page';
      const half = card.querySelector(`.ow-page-${band} .ow-band-half.is-${side}`);
      return half ? half.textContent.trim() : null;
    },
    { pageNumber, band, side },
  );
}

async function enterPagedPreview(page) {
  await page.click('.ow-segmented-btn:has-text("Paged Preview")');
  await page.waitForSelector('.ow-paged-stack .ow-page-card');
}

/**
 * Whether the bar of the row covers the top of the work area while the pages
 * are scrolled, the row inside it: no page may show above or beside the row.
 */
async function barHoldsTheTop(page) {
  return page.evaluate(() => {
    const scrollArea = document.querySelector('.ow-canvas-scroll');
    const area = scrollArea.getBoundingClientRect();
    const bar = document.querySelector('.ow-band-row-bar')?.getBoundingClientRect();
    const row = document.querySelector('.ow-band-row')?.getBoundingClientRect();
    return Boolean(
      bar &&
        row &&
        bar.top <= area.top + 1 &&
        bar.bottom <= area.bottom &&
        bar.right - bar.left >= scrollArea.clientWidth - 1 &&
        row.top >= area.top &&
        row.bottom <= area.bottom,
    );
  });
}

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" first.');
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let browser;
  let server;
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
    // The reload phase proves what a session that is kept does: the opt-in
    // switch of the keeping stands on for the page before the app runs (the
    // privacy proof guards the default where it is off).
    page.addInitScript((key) => {
      window.localStorage.setItem(key, 'on');
    }, KEEP_KEY);

    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await loadTemplate(page, 'Technical Specification');

    // The sample document leaves its demonstration note behind when its text
    // is replaced; the shots show the bands, not that note.
    const demoNote = page.locator('.ow-comment-card .ow-btn-danger-subtle');
    if ((await demoNote.count()) > 0) {
      await demoNote.first().click();
      await page.waitForFunction(() => document.querySelectorAll('.ow-comment-card').length === 0);
    }

    // Four pages with a short text each: a document printed on both sides of
    // two sheets.
    await page.fill('.ow-title-input', TITLE);
    await page.locator('.ow-prose h1').click();
    await page.keyboard.press('Control+a');
    for (const [index, [line, note]] of [
      ['Front of the first sheet', 'A front carries the bands of the document.'],
      ['Back of the first sheet', 'A back carries its own head and no foot.'],
      ['Front of the second sheet', 'The odd pages follow the running bands.'],
      ['Back of the second sheet', 'The even pages follow their own bands.'],
    ].entries()) {
      if (index > 0) await page.keyboard.press('Control+Enter');
      await page.keyboard.type(line);
      await page.keyboard.press('Enter');
      await page.keyboard.type(note);
    }

    // --- Page Setup turns the even pages on -------------------------------
    await page.click('#ow-ribbon-tab-layout');
    await page.click(PAGE_SETUP_TRIGGER);
    await page.waitForSelector('.ow-modal');
    const evenGroup = page.locator('.ow-modal .ow-setup-group:has-text("Different even pages")');
    await evenGroup.locator('.ow-checkbox-row:has-text("Different even pages") input').check();
    // Each field is named after the band it belongs to.
    check(
      (await evenGroup.getByRole('textbox', { name: 'Header Left' }).count()) === 1 &&
        (await evenGroup.getByRole('textbox', { name: 'Footer Left' }).count()) === 1,
      'the halves of the even pages must be named after their band',
    );
    const headField = evenGroup.getByRole('textbox', { name: 'Header Left' });
    const startHead = await headField.inputValue();
    check(startHead === '{title}', `the even pages must start with the head of the document, got ${JSON.stringify(startHead)}`);
    await headField.fill(BACK_HEAD);
    await evenGroup.locator('.ow-checkbox-row:has-text("Show a footer on the even pages") input').uncheck();
    await page.click('.ow-modal .ow-btn-primary:has-text("Done")');
    await page.waitForSelector('.ow-modal', { state: 'detached' });

    // --- The preview shows the even pages where they belong ---------------
    await enterPagedPreview(page);
    const pageCount = await page.locator('.ow-paged-stack .ow-page-card').count();
    check(pageCount === 4, `the proof needs four pages, got ${pageCount}`);
    const runningFoot = await readHalf(page, 1, 'footer');
    check(Boolean(runningFoot), 'the first page must show the running foot');
    for (const pageNumber of [1, 3]) {
      check(
        (await readHalf(page, pageNumber, 'header')) === TITLE,
        `page ${pageNumber} must show the running head`,
      );
      check(
        (await readHalf(page, pageNumber, 'footer')) === runningFoot,
        `page ${pageNumber} must show the running foot`,
      );
    }
    for (const pageNumber of [2, 4]) {
      check(
        (await readHalf(page, pageNumber, 'header')) === BACK_HEAD,
        `page ${pageNumber} must show the head of the even pages`,
      );
      check(
        (await readHalf(page, pageNumber, 'footer')) === null,
        `page ${pageNumber} must show no foot`,
      );
    }

    // --- The gallery shot: a front with its bands, a back with its head ----
    // The viewport is tall enough for a whole sheet and the head of the next.
    await page.setViewportSize({ width: 1440, height: 1400 });
    await page.selectOption('.ow-status-right .ow-select', '90');
    await page.locator('.ow-canvas-scroll').evaluate((canvas) => {
      canvas.scrollTop = 0;
    });
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(OUT_DIR, '22-even-odd-bands-1440x1400.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.selectOption('.ow-status-right .ow-select', '100');

    // --- The head of an even page opens the band of the even pages ---------
    const openBand = page.locator('.ow-band.is-open');
    const row = page.locator('.ow-band-row');
    const headOn = (pageNumber) =>
      page
        .locator('.ow-paged-stack .ow-page-card')
        .nth(pageNumber - 1)
        .locator('.ow-page-header .ow-band-half.is-left');
    await headOn(2).scrollIntoViewIfNeeded();
    await headOn(2).click();
    await openBand.waitFor({ state: 'visible', timeout: 3000 });
    const rowName = ((await row.locator('.ow-band-row-name').textContent()) ?? '').trim();
    check(rowName === 'Header of the even pages', `the row must name the band of the even pages, got ${JSON.stringify(rowName)}`);
    const template = await openBand.locator('.ow-band-field').nth(0).inputValue();
    check(template === BACK_HEAD, `the open band must show the template of the even pages, got ${JSON.stringify(template)}`);
    // Nothing scrolled on purpose: the bar must have stayed over the top of
    // the work area by itself, above a band that lies below the first sheet.
    check(await barHoldsTheTop(page), 'the bar of the row must cover the top of the work area above a second page');
    // The shot brings the second sheet up to the row, as a writer would.
    await page.locator('.ow-canvas-scroll').evaluate((canvas, selector) => {
      const sheet = document.querySelector(selector).getBoundingClientRect();
      canvas.scrollTop += sheet.top - canvas.getBoundingClientRect().top - 56;
    }, '.ow-paged-stack .ow-page-card:nth-child(2)');
    await page.waitForTimeout(150);
    check(await barHoldsTheTop(page), 'the bar must still cover the top with the second sheet under the row');
    await page.screenshot({
      path: path.join(OUT_DIR, '23-even-odd-bands-edit-1440x900.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await openBand.locator('.ow-band-field').nth(0).fill(`${BACK_HEAD} ({page})`);
    check(
      (await readHalf(page, 4, 'header')) === `${BACK_HEAD} (4)`,
      'page 4 must follow the edit with its own page number',
    );
    await page.keyboard.press('Escape');
    await openBand.waitFor({ state: 'detached' });
    check(
      (await readHalf(page, 2, 'header')) === `${BACK_HEAD} (2)`,
      'the edited page must resolve its own page number',
    );
    check(
      (await readHalf(page, 1, 'header')) === TITLE,
      'a change of the even pages must not reach the odd pages',
    );

    // --- The running head is still the band of the odd pages ---------------
    await headOn(3).scrollIntoViewIfNeeded();
    await headOn(3).click();
    await openBand.waitFor({ state: 'visible' });
    const runningName = ((await row.locator('.ow-band-row-name').textContent()) ?? '').trim();
    check(runningName === 'Header', `a click on an odd page must open the running head, got ${JSON.stringify(runningName)}`);
    await openBand.locator('.ow-band-field').nth(0).fill('Front of the sheet ({page})');
    check(
      (await readHalf(page, 2, 'header')) === `${BACK_HEAD} (2)`,
      'a change of the running head must not reach the even pages',
    );
    await row.locator('.ow-band-row-done').click();
    await openBand.waitFor({ state: 'detached' });
    check(
      (await readHalf(page, 3, 'header')) === 'Front of the sheet (3)',
      'the running head must resolve on the odd pages',
    );

    // --- The even pages come back from the exported files ------------------
    await page.click('.ow-segmented-btn:has-text("Write")');
    await page.waitForSelector('.ow-live-header .ow-band-half.is-left');
    for (const [menuText, fileName] of [
      ['.docx', 'even-odd-bands.docx'],
      ['.odt', 'even-odd-bands.odt'],
    ]) {
      const file = path.join(os.tmpdir(), fileName);
      fs.writeFileSync(file, await downloadExport(page, menuText, fileName));

      await page.setInputFiles('.ow-topbar input[type="file"]', file);
      await page.waitForTimeout(900);
      check(
        (await page.locator('.ow-import-notice').count()) === 0,
        `the ${menuText} import shows a notice although the even pages were taken over`,
      );
      await enterPagedPreview(page);
      check(
        (await readHalf(page, 2, 'header')) === `${BACK_HEAD} (2)`,
        `the ${menuText} file lost the head of the even pages`,
      );
      check((await readHalf(page, 2, 'footer')) === null, `the ${menuText} file brought back a foot on the even pages`);
      check(
        (await readHalf(page, 3, 'header')) === 'Front of the sheet (3)',
        `the ${menuText} file lost the running head`,
      );
      await page.click('.ow-segmented-btn:has-text("Write")');
      await page.waitForSelector('.ow-live-header .ow-band-half.is-left');
    }

    // --- The even pages survive a reload ----------------------------------
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(
      () => document.querySelector('.ProseMirror')?.getAttribute('contenteditable') === 'true',
    );
    await enterPagedPreview(page);
    check(
      (await readHalf(page, 2, 'header')) === `${BACK_HEAD} (2)`,
      'the even pages must survive a reload',
    );
    check(
      (await readHalf(page, 4, 'header')) === `${BACK_HEAD} (4)`,
      'the even pages must survive a reload',
    );
    check((await readHalf(page, 4, 'footer')) === null, 'the reload must keep the foot off the even pages');

    // --- Page Setup shows the even pages inside a 1280x800 viewport -------
    await page.click('.ow-segmented-btn:has-text("Write")');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.click('#ow-ribbon-tab-layout');
    await page.click(PAGE_SETUP_TRIGGER);
    await page.waitForSelector('.ow-modal');
    const checked = await page
      .locator('.ow-modal .ow-checkbox-row:has-text("Different even pages") input')
      .isChecked();
    check(checked, 'Page Setup must show the even pages as switched on');
    // The group is the last one: the body of the dialog scrolls to its end.
    await page.locator('.ow-modal-body').evaluate((body) => {
      body.scrollTop = body.scrollHeight;
    });
    const layout = await page.evaluate(() => {
      const body = document.querySelector('.ow-modal-body').getBoundingClientRect();
      const group = [...document.querySelectorAll('.ow-modal .ow-setup-group')].find((node) =>
        node.textContent.includes('Show a header on the even pages'),
      );
      const rect = group.getBoundingClientRect();
      const done = [...document.querySelectorAll('.ow-modal .ow-btn-primary')].at(-1);
      const doneRect = done.getBoundingClientRect();
      return {
        // Head and foot of the even pages, both visible in the scrolling body.
        groupInside: rect.top >= body.top - 1 && rect.bottom <= body.bottom + 1,
        groupInsideWidth: rect.left >= 0 && rect.right <= window.innerWidth,
        doneInside:
          doneRect.left >= 0 &&
          doneRect.right <= window.innerWidth &&
          doneRect.top >= 0 &&
          doneRect.bottom <= window.innerHeight,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    check(layout.groupInside, 'the even pages, head and foot, must lie inside the dialog at 1280x800');
    check(layout.groupInsideWidth, 'the even pages must lie inside the 1280x800 viewport');
    check(layout.doneInside, 'the Done button must lie inside the 1280x800 viewport');
    check(!layout.overflowX, 'Page Setup must not overflow horizontally at 1280x800');
    await page.screenshot({
      path: path.join(OUT_DIR, '24-page-setup-even-pages-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await page.click('.ow-modal .ow-btn-primary:has-text("Done")');
    await page.waitForSelector('.ow-modal', { state: 'detached' });

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }

    if (problems.length > 0) {
      throw new Error(`Even/odd bands proof failed:\n - ${problems.join('\n - ')}`);
    }

    console.log('[EVEN-ODD-BANDS-PROOF] PASS');
    console.log('  - Page Setup turns the even pages on; they start with the bands of the document');
    console.log('  - the even pages show their own head and no foot, the odd pages the running bands');
    console.log('  - a click on an even page opens the band of the even pages, the row names it and stays in view');
    console.log('  - a typed page token resolves on every even page with its own number');
    console.log('  - a change of the running head leaves the even pages as they are');
    console.log('  - the even pages come back from the .docx and the .odt the app exports');
    console.log('  - the even pages survive a reload');
    console.log('  - Page Setup shows the even pages, head and foot, inside 1280x800');
    console.log(`  - proof-artifacts${path.sep}22-even-odd-bands-1440x1400.png`);
    console.log(`  - proof-artifacts${path.sep}23-even-odd-bands-edit-1440x900.png`);
    console.log(`  - proof-artifacts${path.sep}24-page-setup-even-pages-1280x800.png`);
  } finally {
    await browser?.close().catch(() => {});
    server?.stop();
  }
}

main().catch((error) => {
  console.error('[EVEN-ODD-BANDS-PROOF] FAIL');
  console.error(error);
  process.exit(1);
});
