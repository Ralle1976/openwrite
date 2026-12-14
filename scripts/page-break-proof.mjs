#!/usr/bin/env node
/**
 * scripts/page-break-proof.mjs — Manual page break in the browser
 *
 * Proves the end-user behaviour of `Ctrl+Enter` on the production build:
 * - the break appears in the document as a selectable, labelled marker
 * - the paged preview starts a new page at the break, and the marker is not
 *   printed as content (it forces the break instead)
 * - text behind the caret is the first content of the new page
 * - the Command Palette can insert a break as well
 * - `Backspace` removes a selected break and the page count returns
 * - the label follows the interface language
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
  loadTemplate,
  seedLocalFlags,
  startPreviewServer,
  waitForEditorReady,
} from './browser-harness.mjs';

const OUT_DIR = path.resolve('proof-artifacts');

async function countPages(page) {
  return page.locator('.ow-page-card').count();
}

/** How many pages a printed PDF really has, read from its page objects. */
function countPdfPages(pdf) {
  const text = Buffer.from(pdf).toString('latin1');
  return (text.match(/\/Type\s*\/Page[^s]/g) || []).length;
}

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:break".');
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  let browser;
  let server;

  try {
    server = await startPreviewServer();
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const runtimeErrors = collectRuntimeErrors(page);
    seedLocalFlags(page);

    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await loadTemplate(page, 'Technical Specification');

    // Baseline: how many pages does the demo document have without a break?
    await page.click('.ow-segmented-btn:has-text("Paged Preview")');
    await page.waitForSelector('.ow-paged-stack');
    const pagesBefore = await countPages(page);
    await page.click('.ow-segmented-btn:has-text("Write")');
    await page.waitForSelector('.ow-prose h1');

    // Ctrl+Enter in front of a heading: the heading and everything behind it
    // move to the next page, and the paragraph before it stays untouched.
    await page.locator('.ow-prose h2').first().click();
    await page.keyboard.press('Home');
    await page.keyboard.press('Control+Enter');
    await page.waitForSelector('.ow-prose .ow-page-break');

    const marker = page.locator('.ow-prose .ow-page-break');
    if ((await marker.count()) !== 1) {
      throw new Error(`Expected exactly one page-break marker after Ctrl+Enter, got ${await marker.count()}`);
    }
    const markerSemantics = await marker.evaluate((element) => ({
      role: element.getAttribute('role'),
      label: element.getAttribute('aria-label'),
      visible: element.getBoundingClientRect().height > 0,
    }));
    if (
      markerSemantics.role !== 'separator' ||
      markerSemantics.label !== 'Page break' ||
      !markerSemantics.visible
    ) {
      throw new Error(`Page-break marker semantics wrong: ${JSON.stringify(markerSemantics)}`);
    }

    // The preview starts page 2 with the block that followed the caret — and
    // the marker itself is not page content.
    await page.click('.ow-segmented-btn:has-text("Paged Preview")');
    await page.waitForSelector('.ow-paged-stack');
    const pagesAfter = await countPages(page);
    if (pagesAfter !== pagesBefore + 1) {
      throw new Error(`Preview page count: expected ${pagesBefore + 1}, got ${pagesAfter}`);
    }
    const previewCheck = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.ow-page-card'));
      return {
        markersInCards: document.querySelectorAll('.ow-page-card .ow-page-break').length,
        secondPageText: cards[1]?.textContent ?? '',
      };
    });
    if (previewCheck.markersInCards !== 0) {
      throw new Error(`The marker was printed as content: ${previewCheck.markersInCards} marker(s) in page cards`);
    }
    if (!previewCheck.secondPageText.includes('1. Summary & Design Invariant')) {
      throw new Error(`Page 2 does not start with the following block: ${JSON.stringify(previewCheck.secondPageText.slice(0, 120))}`);
    }

    // Print prints the sheet itself — there is no hidden second copy of the
    // document any more — and keeps the break in the flow (invisible, zero
    // height) so the paper breaks instead of dropping the break with the
    // marker's line.
    await page.click('.ow-segmented-btn:has-text("Write")');
    await page.waitForSelector('.ow-prose h1');
    await page.emulateMedia({ media: 'print' });
    const printCheck = await page.evaluate(() => {
      const sheet = document.querySelector('.ow-sheet-container');
      const marker = document.querySelector('.ow-prose .ow-page-break');
      const style = marker ? getComputedStyle(marker) : null;
      return {
        sheetVisible: Boolean(sheet) && getComputedStyle(sheet).display !== 'none',
        duplicateCopies: document.querySelectorAll('.ow-print-only, .ow-page-card').length,
        markerDisplay: style?.display ?? 'missing',
        markerVisibility: style?.visibility ?? 'missing',
        markerBreak: style?.breakAfter ?? 'missing',
      };
    });
    await page.emulateMedia({ media: 'screen' });
    if (
      !printCheck.sheetVisible ||
      printCheck.duplicateCopies !== 0 ||
      printCheck.markerDisplay === 'none' ||
      printCheck.markerVisibility !== 'hidden' ||
      printCheck.markerBreak !== 'page'
    ) {
      throw new Error(`Print check failed: ${JSON.stringify(printCheck)}`);
    }

    // The Command Palette can insert a break as well.
    await page.keyboard.press('Control+k');
    await page.waitForSelector('.ow-command-palette');
    await page.fill('.ow-palette-input', 'page break');
    const paletteHits = await page.locator('.ow-palette-item:has-text("Insert Page Break")').count();
    if (paletteHits < 1) {
      throw new Error('Command Palette offers no "Insert Page Break" entry');
    }
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () => document.querySelectorAll('.ow-prose .ow-page-break').length === 2,
      undefined,
      { timeout: 3000 },
    );

    // Inside a paragraph the block splits: the text behind the caret is the
    // first content of the new page, and one Ctrl+Z puts the paragraph back.
    const introText = await page.locator('.ow-prose > p').first().textContent();
    await page.locator('.ow-prose > p').first().click();
    await page.keyboard.press('Home');
    for (let step = 0; step < 5; step += 1) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Control+Enter');
    await page.waitForFunction(
      () => document.querySelectorAll('.ow-prose .ow-page-break').length === 3,
      undefined,
      { timeout: 3000 },
    );
    const split = await page.evaluate(() => {
      const blocks = Array.from(document.querySelector('.ow-prose').children);
      const index = blocks.findIndex((element) => element.querySelector('.ow-page-break'));
      return {
        before: blocks[index - 1]?.textContent ?? '',
        after: blocks[index + 1]?.textContent ?? '',
        found: index >= 0,
      };
    });
    if (!split.found || split.before.length !== 5 || `${split.before}${split.after}` !== introText) {
      throw new Error(`The paragraph did not split at the caret: ${JSON.stringify(split)}`);
    }
    await page.keyboard.press('Control+z');
    await page.waitForFunction(
      () => document.querySelectorAll('.ow-prose .ow-page-break').length === 2,
      undefined,
      { timeout: 3000 },
    );
    const restoredText = await page.locator('.ow-prose > p').first().textContent();
    if (restoredText !== introText) {
      throw new Error('Undo did not restore the split paragraph');
    }

    // The label follows the interface language.
    await page.click('.ow-locale-btn:has-text("DE")');
    await page.waitForFunction(() => document.documentElement.lang === 'de');
    const germanLabel = await page.locator('.ow-prose .ow-page-break').first().getAttribute('aria-label');
    if (germanLabel !== 'Seitenumbruch') {
      throw new Error(`German marker label is ${JSON.stringify(germanLabel)}, expected "Seitenumbruch"`);
    }
    await page.click('.ow-locale-btn:has-text("EN")');
    await page.waitForFunction(() => document.documentElement.lang === 'en');

    // Selecting a marker and pressing Backspace removes it. Two breaks were
    // inserted, so one page beyond the baseline remains.
    await page.locator('.ow-prose .ow-page-break').first().click();
    await page.waitForSelector('.ow-prose .ow-page-break.is-selected');
    await page.keyboard.press('Backspace');
    await page.waitForFunction(
      () => document.querySelectorAll('.ow-prose .ow-page-break').length === 1,
      undefined,
      { timeout: 3000 },
    );

    await page.click('.ow-segmented-btn:has-text("Paged Preview")');
    await page.waitForSelector('.ow-paged-stack');
    const pagesAfterRemoval = await countPages(page);
    if (pagesAfterRemoval !== pagesBefore + 1) {
      throw new Error(`Page count after removing one of two breaks: expected ${pagesBefore + 1}, got ${pagesAfterRemoval}`);
    }
    await page.click('.ow-segmented-btn:has-text("Write")');
    await page.waitForSelector('.ow-prose h1');

    // Gallery shot: the break as the writer sees it, on its own line and not
    // in its selected state (the selection shows the remove affordance).
    await page.locator('.ow-prose h2').first().click();
    await page.locator('.ow-prose .ow-page-break').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    await page.screenshot({
      path: path.join(OUT_DIR, '10-page-break.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // Behind the text of a short heading: the break follows the block and the
    // paragraph after it starts the new page.
    await page.locator('.ow-prose h2').last().click();
    await page.keyboard.press('End');
    await page.keyboard.press('Control+Enter');
    await page.waitForFunction(
      () => document.querySelectorAll('.ow-prose .ow-page-break').length === 2,
      undefined,
      { timeout: 3000 },
    );
    await page.click('.ow-segmented-btn:has-text("Paged Preview")');
    await page.waitForSelector('.ow-paged-stack');
    const pagesAfterTrailingBreak = await countPages(page);
    if (pagesAfterTrailingBreak !== pagesBefore + 2) {
      throw new Error(
        `A break behind a paragraph must add a page: expected ${pagesBefore + 2}, got ${pagesAfterTrailingBreak}`,
      );
    }
    await page.click('.ow-segmented-btn:has-text("Write")');
    await page.waitForSelector('.ow-prose h1');

    // The rendered print output carries the break as a page boundary: a fresh
    // one-page document prints as one page, the same document with one break
    // prints as two.
    const printPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    seedLocalFlags(printPage);
    await printPage.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await waitForEditorReady(printPage);
    await printPage.click('button[title="New Document from Template"]');
    await printPage.waitForSelector('.ow-modal-templates');
    await printPage.click('.ow-template-card:has-text("Blank Document")');
    await printPage.click('.ow-modal-templates button:has-text("Use Template")');
    await printPage.waitForTimeout(200);
    const pagesWithoutBreak = countPdfPages(await printPage.pdf({ format: 'A4', printBackground: true }));
    await printPage.locator('.ProseMirror').click();
    await printPage.keyboard.press('Control+Enter');
    await printPage.waitForTimeout(200);
    const pagesWithBreak = countPdfPages(await printPage.pdf({ format: 'A4', printBackground: true }));
    await printPage.close();
    if (pagesWithoutBreak !== 1 || pagesWithBreak !== 2) {
      throw new Error(
        `Printed paper must break at the break: one page without, two with it, got ${pagesWithoutBreak} and ${pagesWithBreak}`,
      );
    }

    if (runtimeErrors.length > 0) {
      throw new Error(`Runtime errors observed:\n${runtimeErrors.join('\n')}`);
    }
    console.log('[PAGE-BREAK-PROOF] PASS');
    console.log(`  - preview pages: ${pagesBefore} before, ${pagesAfter} with the break, ${pagesAfterRemoval} after removal`);
    console.log('  - label DE/EN, palette command, Backspace removal, print break');
    console.log(`  - ${path.relative(process.cwd(), path.join(OUT_DIR, '10-page-break.png'))}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[PAGE-BREAK-PROOF] FAIL:', err);
  process.exit(1);
});
