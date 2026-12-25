#!/usr/bin/env node
/**
 * scripts/track-changes-proof.mjs — Live proof for the tracked changes.
 *
 * Proves, in a real browser, that:
 * - the recording can be switched on and off
 * - a typed text is marked as an insertion, a deleted text stays in the
 *   document and is marked as a deletion
 * - the panel lists the open changes and can accept or reject them
 * - a paragraph break is recorded itself: Enter marks the break as an
 *   insertion, Backspace at the boundary marks it as a deletion, and the
 *   review resolves both like any other change
 * - a selection across paragraphs records every break it takes, and accepting
 *   every change folds the document the way the breaks would fold it
 * - the change survives the export into Word
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import {
  collectRuntimeErrors,
  launchBrowser,
  loadTemplate,
  seedLocalFlags,
  startPreviewServer,
} from './browser-harness.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const DESKTOP = { width: 1280, height: 800 };

const problems = [];

function check(condition, message) {
  if (!condition) {
    problems.push(message);
  }
}

/** Read the changes the document carries. */
async function readChanges(page) {
  return page.evaluate(() => {
    const paragraph = document.querySelector('.ow-prose p');
    return {
      insertions: document.querySelectorAll('.ow-prose ins[data-change-id]').length,
      deletions: document.querySelectorAll('.ow-prose del[data-change-id]').length,
      text: paragraph?.textContent ?? '',
    };
  });
}

/** Read the paragraphs whose break carries a recorded change. */
async function readParagraphMarks(page) {
  return page.evaluate(() => ({
    breaks: document.querySelectorAll('.ow-prose p[data-mark-kind]').length,
    paragraphs: document.querySelectorAll('.ow-prose p').length,
  }));
}

/** Read every block whose break carries a recorded change, headings too. */
async function readRangeMarks(page) {
  return page.evaluate(() => ({
    breaks: document.querySelectorAll('.ow-prose [data-mark-kind]').length,
    text: document.querySelector('.ow-prose')?.textContent ?? '',
  }));
}

/** Download one export of the document and return the path of the file. */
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
  return target;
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
      viewport: DESKTOP,
      acceptDownloads: true,
    });
    const page = await context.newPage();
    const runtimeErrors = collectRuntimeErrors(page);
    seedLocalFlags(page);
    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ow-title-input');
    await loadTemplate(page, 'Technical Specification');
    await page.waitForTimeout(400);

    // The recording starts switched off.
    await page.click('#ow-ribbon-tab-review');
    const toggle = '.ow-changes button[aria-pressed]';
    check(
      (await page.getAttribute(toggle, 'aria-pressed')) === 'false',
      'the recording is switched on before anyone asked for it',
    );

    await page.click(toggle);
    await page.waitForTimeout(200);
    check(
      (await page.getAttribute(toggle, 'aria-pressed')) === 'true',
      'the recording does not switch on',
    );

    // A typed text is an insertion.
    const before = await readChanges(page);
    await page.click('.ow-prose p >> nth=0');
    await page.keyboard.press('End');
    await page.keyboard.type(' tracked');
    await page.waitForTimeout(400);
    const typed = await readChanges(page);
    check(typed.insertions >= 1, 'the typed text is not marked as an insertion');
    check(typed.text.includes('tracked'), 'the typed text is not in the document');

    // A deleted text stays in the document and is marked as a deletion.
    // The word is taken from the text that was there before — a text of this
    // session would simply disappear again.
    await page.dblclick('.ow-prose p >> nth=0', { position: { x: 20, y: 10 } });
    await page.keyboard.press('Delete');
    await page.waitForTimeout(400);
    const deleted = await readChanges(page);
    check(deleted.deletions >= 1, 'the deleted text is not marked as a deletion');
    check(
      deleted.text.length === typed.text.length,
      'the deleted text left the document',
    );

    // The panel lists the open changes.
    await page.click('.ow-changes-open');
    await page.waitForSelector('.ow-changes-panel');
    const rows = await page.locator('.ow-change').count();
    check(rows === 2, `the panel lists ${rows} changes instead of 2`);
    const badge = (await page.textContent('.ow-changes-count'))?.trim();
    check(badge === '2', `the badge shows "${badge}" instead of 2`);
    await page.screenshot({
      path: path.join(OUT_DIR, '15-track-changes-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // Rejecting an insertion removes the text it added.
    await page.click('.ow-change.is-insertion .ow-change-actions button >> nth=1');
    await page.waitForTimeout(400);
    const rejected = await readChanges(page);
    check(rejected.insertions === 0, 'the rejected insertion is still marked');
    check(!rejected.text.includes('tracked'), 'the rejected insertion is still in the text');
    check(
      rejected.text.length === before.text.length,
      'the rejected insertion changed the text of the paragraph',
    );

    // Accepting a deletion removes the text it removed.
    await page.click('.ow-change.is-deletion .ow-change-actions button >> nth=0');
    await page.waitForTimeout(400);
    const accepted = await readChanges(page);
    check(accepted.deletions === 0, 'the accepted deletion is still marked');
    check(
      accepted.text.length < before.text.length,
      'the accepted deletion did not remove the text',
    );

    // The change travels into the Word file — with the author of the panel.
    await page.fill('.ow-changes-author input', 'Ada');
    await page.waitForTimeout(200);
    // The panel lies over the right half of the sheet: the click goes to the
    // left edge of the paragraph.
    await page.click('.ow-prose p >> nth=0', { position: { x: 20, y: 10 } });
    await page.waitForFunction(() => Boolean(document.activeElement?.classList.contains('ProseMirror')));
    await page.keyboard.press('End');
    await page.keyboard.type(' again');
    await page.waitForTimeout(400);
    // A deletion with the same author, so that the file carries both kinds.
    await page.dblclick('.ow-prose p >> nth=0', { position: { x: 85, y: 10 } });
    await page.keyboard.press('Delete');
    await page.waitForTimeout(400);

    const docxPath = await downloadExport(page, 'Word (.docx)', 'track-changes.docx');
    const docxZip = await JSZip.loadAsync(fs.readFileSync(docxPath));
    const documentXml = await docxZip.file('word/document.xml').async('string');
    check(documentXml.includes('<w:ins '), 'the Word export carries no insertion');
    check(documentXml.includes('w:author="Ada"'), 'the Word export carries no author');

    // With the recording off, a typed text is ordinary text.
    await page.keyboard.press('Escape');
    await page.click(toggle);
    await page.waitForTimeout(200);
    const plainBefore = await readChanges(page);
    await page.click('.ow-prose p >> nth=0', { position: { x: 20, y: 10 } });
    await page.keyboard.press('End');
    await page.keyboard.type(' plain');
    await page.waitForTimeout(400);
    const plainAfter = await readChanges(page);
    check(
      plainAfter.insertions === plainBefore.insertions,
      'a text typed with the recording off is marked anyway',
    );

    // A break between two paragraphs is a change of its own: Enter records
    // the new break, Backspace at the boundary records the break as going
    // away, and the review resolves both like any other change.
    await page.click(toggle);
    await page.waitForTimeout(200);
    // The counts compare against the document as it stands before the flow.
    const baseParagraphs = (await readParagraphMarks(page)).paragraphs;
    await page.click('.ow-prose p >> nth=0', { position: { x: 20, y: 10 } });
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const entered = await readParagraphMarks(page);
    check(entered.breaks === 1, 'Enter did not record the new break as an insertion');
    check(entered.paragraphs === baseParagraphs + 1, `Enter left ${entered.paragraphs} paragraphs instead of ${baseParagraphs + 1}`);

    // The review lists the break like any other change and accepting it
    // keeps both paragraphs, with the break as an ordinary one.
    await page.click('.ow-changes-open');
    await page.waitForSelector('.ow-changes-panel');
    const breakRow = page.locator('.ow-change', { hasText: 'Paragraph break' });
    check((await breakRow.count()) === 1, 'the review does not list the recorded break');
    await breakRow.locator('.ow-change-actions button >> nth=0').click();
    await page.waitForTimeout(400);
    const keptBreak = await readParagraphMarks(page);
    check(keptBreak.breaks === 0, 'the accepted break is still marked');
    check(keptBreak.paragraphs === baseParagraphs + 1, 'the accepted break lost a paragraph');

    // Backspace at the start of the second paragraph records the break as a
    // deletion; both paragraphs stay until the change is resolved. The panel
    // lies over the right half of the sheet, so the click goes to the left
    // edge of the paragraph, like the clicks above.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.click('.ow-prose p >> nth=1', { position: { x: 20, y: 10 } });
    await page.keyboard.press('Home');
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(400);
    const struck = await readParagraphMarks(page);
    check(struck.breaks === 1, 'Backspace at the boundary did not record the break');
    check(struck.paragraphs === baseParagraphs + 1, 'Backspace at the boundary removed a paragraph');
    await page.screenshot({
      path: path.join(OUT_DIR, '20-paragraph-mark-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // Rejecting brings the ordinary break back; recording the deletion again
    // and accepting it merges the paragraphs, the way Word does it.
    await page.click('.ow-changes-open');
    await page.waitForSelector('.ow-changes-panel');
    const struckRow = page.locator('.ow-change', { hasText: 'Paragraph break' });
    await struckRow.locator('.ow-change-actions button >> nth=1').click();
    await page.waitForTimeout(400);
    const brought = await readParagraphMarks(page);
    check(brought.breaks === 0, 'the rejected deletion of the break is still marked');

    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.click('.ow-prose p >> nth=1', { position: { x: 20, y: 10 } });
    await page.keyboard.press('Home');
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(300);
    await page.click('.ow-changes-open');
    await page.waitForSelector('.ow-changes-panel');
    const againRow = page.locator('.ow-change', { hasText: 'Paragraph break' });
    await againRow.locator('.ow-change-actions button >> nth=0').click();
    await page.waitForTimeout(400);
    const merged = await readParagraphMarks(page);
    check(merged.breaks === 0, 'the merged break is still marked');
    check(merged.paragraphs === baseParagraphs, `accepting the deleted break left ${merged.paragraphs} paragraphs instead of ${baseParagraphs}`);
    await page.keyboard.press('Escape');

    // A selection that reaches across the whole document records every break
    // it takes: Ctrl+A and Backspace keep the text and the breaks in the
    // document and mark all of them as pending deletions, and accepting every
    // change drops the struck text and folds the paragraphs.
    const rangeBase = await readRangeMarks(page);
    check(rangeBase.breaks === 0, 'the document carries a break change before the range proof');
    await page.click('.ow-prose p >> nth=0', { position: { x: 20, y: 10 } });
    await page.keyboard.press('Control+a');
    await page.waitForTimeout(200);
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(400);
    const rangeStruck = await readRangeMarks(page);
    check(rangeStruck.breaks >= 1, 'the selection across paragraphs recorded no break');
    check(
      rangeStruck.text.length === rangeBase.text.length,
      'the selection across paragraphs removed text instead of striking it',
    );
    await page.click('.ow-changes-open');
    await page.waitForSelector('.ow-changes-panel');
    const breakRowCount = await page.locator('.ow-change', { hasText: 'Paragraph break' }).count();
    check(
      breakRowCount === rangeStruck.breaks,
      `the review lists ${breakRowCount} breaks instead of the recorded ${rangeStruck.breaks}`,
    );
    await page.screenshot({
      path: path.join(OUT_DIR, '21-range-breaks-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await page.click('.ow-changes-footer button >> nth=0'); // accept every change
    await page.waitForTimeout(400);
    const rangeAccepted = await readRangeMarks(page);
    check(rangeAccepted.breaks === 0, 'an accepted break of the range is still marked');
    // A code block allows no marks, so its text can carry no revision and
    // stays; every change that could be recorded has to be gone.
    const pending = await page
      .locator('.ow-prose ins[data-change-id], .ow-prose del[data-change-id]')
      .count();
    check(pending === 0, `accepting every change left ${pending} pending revisions`);
    await page.keyboard.press('Escape');

    // The exported file comes back with its changes — in the browser, where
    // there is no Buffer.
    await page.setInputFiles('input[type="file"]', docxPath);
    await page.waitForTimeout(1200);
    const imported = await readChanges(page);
    check(imported.insertions >= 1, 'the imported file carries no insertion');
    check(imported.deletions >= 1, 'the imported file carries no deletion');
    check(
      (await page.locator('.ow-prose ins[data-author="Ada"]').count()) >= 1,
      'the imported insertion lost its author',
    );

    // On a phone the panel of the changes has to stay on the screen: the
    // recording switches on, one insertion fills the list, and the panel keeps
    // inside the viewport with the author field reachable.
    const MOBILE = { width: 390, height: 844 };
    const mobileContext = await browser.newContext({ viewport: MOBILE });
    const mobilePage = await mobileContext.newPage();
    const mobileErrors = collectRuntimeErrors(mobilePage);
    seedLocalFlags(mobilePage);
    await mobilePage.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await mobilePage.waitForSelector('.ow-title-input');
    await loadTemplate(mobilePage, 'Technical Specification');
    await mobilePage.waitForTimeout(600);

    await mobilePage.click('#ow-ribbon-tab-review');
    await mobilePage.click(toggle);
    await mobilePage.waitForTimeout(200);
    check(
      (await mobilePage.getAttribute(toggle, 'aria-pressed')) === 'true',
      'on the phone the recording does not switch on',
    );

    await mobilePage.click('.ow-prose p >> nth=0');
    await mobilePage.keyboard.press('End');
    await mobilePage.keyboard.type(' phone');
    await mobilePage.waitForTimeout(400);
    const mobileChanges = await readChanges(mobilePage);
    check(
      mobileChanges.insertions >= 1,
      'on the phone the typed text is not marked as an insertion',
    );

    await mobilePage.click('.ow-changes-open');
    await mobilePage.waitForSelector('.ow-changes-panel');
    const mobileBounds = await mobilePage.evaluate(() => {
      const panel = document.querySelector('.ow-changes-panel');
      if (!panel) return null;
      const rect = panel.getBoundingClientRect();
      const rows = [...document.querySelectorAll('.ow-change')];
      const authorField = document.querySelector('.ow-changes-author input');
      const rowOutside = rows.some((row) => {
        const rowRect = row.getBoundingClientRect();
        return (
          rowRect.width === 0 || rowRect.right > window.innerWidth || rowRect.left < 0
        );
      });
      const authorRect = authorField?.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        bottom: rect.bottom,
        vw: window.innerWidth,
        vh: window.innerHeight,
        rows: rows.length,
        rowOutside,
        authorVisible: authorRect
          ? authorRect.width > 0 &&
            authorRect.left >= 0 &&
            authorRect.right <= window.innerWidth
          : false,
      };
    });
    check(mobileBounds !== null, 'the panel of the changes is missing on the phone');
    if (mobileBounds) {
      check(
        mobileBounds.rows >= 1,
        `on the phone the panel lists ${mobileBounds.rows} changes instead of at least 1`,
      );
      check(
        mobileBounds.left >= 0 && mobileBounds.right <= mobileBounds.vw,
        `the panel of the changes leaves the screen sideways (left=${mobileBounds.left}, right=${mobileBounds.right}, screen=${mobileBounds.vw})`,
      );
      check(
        mobileBounds.bottom <= mobileBounds.vh,
        `the panel of the changes leaves the screen at the bottom (bottom=${mobileBounds.bottom}, screen=${mobileBounds.vh})`,
      );
      check(!mobileBounds.rowOutside, 'a change row leaves the screen on the phone');
      check(
        mobileBounds.authorVisible,
        'the author field of the changes panel is not reachable on the phone',
      );
    }
    await mobilePage.screenshot({
      path: path.join(OUT_DIR, '18-track-changes-mobile-390x844.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    if (mobileErrors.length > 0) {
      problems.push(`runtime errors on the phone: ${mobileErrors.join(' | ')}`);
    }
    await mobileContext.close();

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }
    if (problems.length > 0) {
      throw new Error(`Track changes proof failed:\n - ${problems.join('\n - ')}`);
    }
    console.log('[TRACK-CHANGES-PROOF] PASS');
    await context.close();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((error) => {
  console.error('[TRACK-CHANGES-PROOF] FAIL:', error.message || error);
  process.exit(1);
});
