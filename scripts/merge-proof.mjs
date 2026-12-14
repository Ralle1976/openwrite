#!/usr/bin/env node
/**
 * scripts/merge-proof.mjs — Live proof for the mail merge (`AT-F34`, `AT-U28`).
 *
 * Proves, in a real browser, that:
 * - the merge opens from the Command Palette and the source modal rides the
 *   single-modal trap: the focus stays inside, and closing hands it back
 * - a CSV source is read locally: records and fields are named, the field
 *   list inserts `{{field}}` at the caret as plain text, and typing goes on
 *   behind the placeholder
 * - the record navigator walks "Record x of y"; the paged preview and the
 *   metrics describe the projection while the template keeps its placeholders
 * - a field no record fills renders empty and is named, once, before an
 *   export; the outcomes reach the live region of the status bar, and the
 *   focus stays on the export that ran
 * - the export writes `{title}-{field}.docx` for one record and the batch in
 *   sequence, and nothing leaves the machine: no call out of the page, no
 *   request beyond the app's own files
 *
 * The rendering at 390x844 and in German is `scripts/merge-surface-proof.mjs`,
 * the interplay with an open band `scripts/merge-band-proof.mjs`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { collectRuntimeErrors, launchBrowser, loadTemplate, seedLocalFlags, startPreviewServer } from './browser-harness.mjs';
import { DESKTOP, fitProblems, focusName, writeMergeSource } from './merge-proof-helpers.mjs';
import { networkLeaks, watchNetwork } from './network-ledger.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const problems = [];

function check(condition, message) {
  if (!condition) {
    problems.push(message);
  }
}

/** Watch the live region of the status bar and the `aria-disabled` of the exports. */
async function watchExports(page) {
  await page.evaluate(() => {
    const log = { status: [], blocked: [] };
    window.__mergeProof = log;
    const note = document.querySelector('.ow-status-note');
    new MutationObserver(() => log.status.push(note.textContent.trim())).observe(note, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    for (const button of document.querySelectorAll('.ow-merge-bar .ow-btn')) {
      if (!button.textContent.includes('Export')) continue;
      new MutationObserver(() => log.blocked.push(`${button.textContent.trim()}=${button.getAttribute('aria-disabled')}`)).observe(
        button,
        { attributes: true, attributeFilter: ['aria-disabled'] },
      );
    }
  });
}

/** What was watched since the last look. */
function takeLog(page) {
  return page.evaluate(() => {
    const log = window.__mergeProof;
    const taken = { status: log.status.filter(Boolean), blocked: [...log.blocked] };
    log.status.length = 0;
    log.blocked.length = 0;
    return taken;
  });
}

/** Wait until `count` downloads have arrived and both exports are free again. */
async function settled(page, downloads, count) {
  const deadline = Date.now() + 30000;
  while (downloads.length < count && Date.now() < deadline) {
    await page.waitForTimeout(100);
  }
  await page.waitForFunction(
    () => ![...document.querySelectorAll('.ow-merge-bar .ow-btn')].some((button) => button.getAttribute('aria-disabled') === 'true'),
    null,
    { timeout: 30000 },
  );
}

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" first.');
  }
  const csvFile = writeMergeSource('surface');

  let browser;
  let server;
  try {
    server = await startPreviewServer();
    browser = await launchBrowser();
    const context = await browser.newContext({ viewport: DESKTOP, acceptDownloads: true });
    const page = await context.newPage();
    const runtimeErrors = collectRuntimeErrors(page);
    // The wire and the page: the gate at the end reads what left the machine.
    const network = await watchNetwork(context);
    const downloads = [];
    page.on('download', (download) => downloads.push(download.suggestedFilename()));
    seedLocalFlags(page);
    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await loadTemplate(page, 'Technical Specification');
    await page.click('.ow-prose h1');
    await page.waitForTimeout(250);

    // --- The palette opens the modal; the modal holds the focus ------------
    await page.keyboard.press('Control+k');
    await page.waitForSelector('.ow-command-palette');
    await page.fill('.ow-palette-input', 'mail merge');
    await page.waitForTimeout(100);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.ow-modal');
    check(
      (await page.locator('.ow-modal:has-text("Mail merge source")').count()) === 1,
      'the Command Palette did not open the merge source modal',
    );
    // The single-modal trap: a competing shortcut must not open a second surface.
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(200);
    check(
      (await page.locator('.ow-command-palette').count()) === 0,
      'the palette opened while the merge modal was up (single-modal trap broken)',
    );

    // --- The CSV source is read locally -----------------------------------
    await page.setInputFiles('.ow-modal input[type="file"]', csvFile);
    await page.waitForSelector('.ow-merge-summary');
    const summary = await page.locator('.ow-merge-summary').textContent();
    check(
      summary?.includes('2 records') && summary?.includes('2 fields'),
      `the source summary says "${summary}" instead of 2 records, 2 fields`,
    );
    check(
      (await page.locator('.ow-merge-field-list .ow-merge-field-name').count()) === 2,
      'the field list of the modal does not carry both field names',
    );
    problems.push(...(await fitProblems(page, '.ow-modal', 'merge modal desktop')));
    const shotModal = path.join(OUT_DIR, '20-merge-source-modal-1280x800.png');
    await page.screenshot({ path: shotModal, animations: 'disabled', caret: 'hide' });

    // With four controls to reach, Tab and Shift+Tab keep circling inside.
    const focusInsideModal = () => page.evaluate(() => Boolean(document.activeElement?.closest('.ow-modal')));
    check(await focusInsideModal(), 'the merge modal lost the focus when the source was read');
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      if (!(await focusInsideModal())) {
        check(false, `the focus left the merge modal on ${key}`);
        break;
      }
    }

    // Closing hands the work to the record navigator; the focus goes back to
    // where the writer was — the document caret on the palette path.
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ow-merge-bar');
    const focusAfterClose = await focusName(page);
    check(focusAfterClose === 'document', `closing the merge modal left the focus on "${focusAfterClose}" instead of the document`);

    // --- The field list inserts the placeholder at the caret --------------
    // The writer ends the opening paragraph, starts a new one and writes a sentence of two fields.
    const endOfOpening = await page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('.ow-prose p'));
      const lines = range.getClientRects();
      const last = lines[lines.length - 1];
      return { x: last.right - 1, y: last.top + last.height / 2 };
    });
    await page.mouse.click(endOfOpening.x, endOfOpening.y);
    await page.keyboard.press('Enter');
    const sentence = page.locator('.ow-prose p >> nth=1');
    check((await sentence.textContent()) === '', 'Enter under the opening paragraph did not start an empty one');
    const placeholders = 'Prepared for {{name}} from {{city}}. Region: {{country}}.';
    const filled = 'Prepared for Max from München. Region: .';
    await page.keyboard.type('Prepared for ');
    await page.click('.ow-merge-fields button >> nth=0');
    const focusAfterChip = await focusName(page);
    check(focusAfterChip === 'document', `a chip moved the focus to "${focusAfterChip}" instead of leaving it in the document`);
    await page.keyboard.type(' from ');
    await page.click('.ow-merge-fields button >> nth=1');
    await page.keyboard.type('. Region: {{country}}.');
    const typed = await sentence.textContent();
    check(typed === placeholders, `the chips did not write their placeholders at the caret: "${typed}"`);

    const unknown = (await page.locator('.ow-merge-unknown').textContent())?.trim();
    check(
      unknown === 'Unknown merge fields rendered empty: country',
      `the navigator names the unknown fields as "${unknown}"`,
    );

    // --- The navigator walks the records, the preview shows the projection
    const count = async () => (await page.locator('.ow-merge-bar .ow-find-count').textContent())?.trim();
    check((await count()) === 'Record 1 of 2', `the navigator says "${await count()}" instead of "Record 1 of 2"`);
    await page.click('.ow-merge-bar button[aria-label="Next record"]');
    check((await count()) === 'Record 2 of 2', `after Next the navigator says "${await count()}"`);
    const characters = async () =>
      Number((await page.locator('.ow-status-metrics span', { hasText: 'chars' }).textContent())?.replace(/\D/g, ''));
    const projectedCharacters = await characters();

    await page.click('.ow-segmented-btn:has-text("Paged Preview")');
    await page.waitForSelector('.ow-paged-stack');
    const previewText = (await page.locator('.ow-paged-stack').textContent()) ?? '';
    check(
      previewText.includes(filled) && !previewText.includes('{{'),
      'the paged preview does not show the projected record',
    );
    const shotPreview = path.join(OUT_DIR, '21-merge-preview-record-1280x800.png');
    await page.screenshot({ path: shotPreview, animations: 'disabled', caret: 'hide' });
    problems.push(...(await fitProblems(page, '.ow-merge-bar', 'merge bar desktop')));

    // --- Back in Write the template is the template ------------------------
    await page.click('.ow-segmented-btn:has-text("Write")');
    await page.waitForSelector('.ow-prose h1');
    check(
      (await sentence.textContent()) === placeholders,
      'walking the records wrote into the template',
    );

    // --- The export writes the filled copy through the existing pipeline --
    await watchExports(page);
    // The control that has the focus when an export is clicked is where the navigator brings it back to.
    await page.evaluate(() => {
      window.__mergeReturn = document.activeElement;
    });
    await page.click('.ow-merge-bar button:has-text("Export record")');
    await settled(page, downloads, 1);
    check(downloads[0]?.endsWith('-max.docx'), `the export of the current record is named "${downloads[0]}" instead of ending in "-max.docx"`);
    const recordLog = await takeLog(page);
    const recordSaid = recordLog.status.filter((line) => /country|exported|failed/i.test(line));
    check(
      recordSaid.join(' | ') === 'Unknown merge fields rendered empty: country | Record "max" exported',
      `the status bar said "${recordSaid.join(' | ')}" around the export of the record`,
    );
    const focusAfterRecord = await focusName(page);
    check(focusAfterRecord === 'ow-merge-bar: Export record', `the export of the record left the focus on "${focusAfterRecord}"`);

    await page.click('.ow-merge-bar button:has-text("Export all")');
    await settled(page, downloads, 3);
    check(
      downloads.length === 3 && downloads[1]?.endsWith('-anna.docx') && downloads[2]?.endsWith('-max.docx'),
      `the batch is named "${downloads.join(', ')}" instead of one record after the other`,
    );
    const batchLog = await takeLog(page);
    const batchSaid = batchLog.status.filter((line) => /country|exported|failed/i.test(line));
    check(
      batchSaid.join(' | ') === 'Unknown merge fields rendered empty: country | 2 records exported',
      `the status bar said "${batchSaid.join(' | ')}" around the batch`,
    );
    const blocked = [...recordLog.blocked, ...batchLog.blocked];
    check(
      blocked.includes('Export record=true') && blocked.includes('Export all=true'),
      `the exports were not held back while one ran: "${blocked.join(', ')}"`,
    );
    const focusAfterBatch = await focusName(page);
    check(focusAfterBatch === 'ow-merge-bar: Export all', `the batch left the focus on "${focusAfterBatch}"`);

    // --- `Escape` closes the navigator: the focus returns, the template shows again
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ow-merge-bar', { state: 'detached' });
    check(
      await page.evaluate(() => document.activeElement === window.__mergeReturn),
      `closing the navigator left the focus on "${await focusName(page)}" instead of the control that had it before`,
    );
    check(
      (await characters()) === projectedCharacters + placeholders.length - filled.length,
      'the metrics did not follow from the projected record back to the template',
    );

    // --- Nothing leaves the machine ---------------------------------------
    const origin = new URL(server.baseUrl).origin;
    problems.push(...networkLeaks(network, origin));

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors observed:\n${runtimeErrors.join('\n')}`);
    }
    if (problems.length > 0) {
      throw new Error(`merge proof failed:\n- ${problems.join('\n- ')}`);
    }

    console.log('[MERGE-PROOF] PASS');
    console.log(`  - ${network.requests.length} requests, all from ${origin}; ${network.calls.length} calls out of the page`);
    console.log(`  - downloads: ${downloads.join(', ')}`);
    for (const file of [shotModal, shotPreview]) {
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
  console.error('[MERGE-PROOF] FAIL:', err);
  process.exit(1);
});
