#!/usr/bin/env node
/**
 * scripts/final-text-proof.mjs — the paged preview shows the final text.
 *
 * Proves, in a real browser, that a break recorded as a tracked deletion no
 * longer splits the printed page: the two paragraphs show as one, the gone
 * break leaves no pilcrow and no empty line behind, and the page carries the
 * text of both paragraphs in a single one.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
  seedLocalFlags,
  startPreviewServer,
} from './browser-harness.mjs';

const OUT_DIR = path.resolve('proof-artifacts');

const problems = [];

function check(condition, message) {
  if (!condition) {
    problems.push(message);
  }
}

/** The counts the editor and the printed page report. */
async function readEditorCounts(page) {
  return page.evaluate(() => ({
    paragraphs: document.querySelectorAll('.ow-prose p').length,
    struck: document.querySelectorAll('.ow-prose p[data-mark-kind="deletion"]').length,
  }));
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

    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const runtimeErrors = collectRuntimeErrors(page);
    seedLocalFlags(page);
    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ow-title-input');
    await page.waitForSelector('.ow-prose p');
    await page.waitForTimeout(400);

    const base = await readEditorCounts(page);

    // The recording comes on. Enter at the end of the intro paragraph records
    // the new break as an insertion and leaves the caret at the start of the
    // fresh, empty paragraph; Backspace there turns the break into a deletion,
    // and both paragraphs stay until the change is resolved.
    await page.click('#ow-ribbon-tab-review');
    const toggle = '.ow-changes button[aria-pressed]';
    check(
      (await page.getAttribute(toggle, 'aria-pressed')) === 'false',
      'the recording is switched on before anyone asked for it',
    );
    await page.click(toggle);
    await page.waitForTimeout(200);
    check((await page.getAttribute(toggle, 'aria-pressed')) === 'true', 'the recording does not switch on');

    // The changes panel would lie over the right half of the sheet: the click
    // goes to the left edge of the paragraph.
    await page.click('.ow-prose p >> nth=0', { position: { x: 20, y: 10 } });
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    await page.click('.ow-prose p >> nth=1', { position: { x: 20, y: 10 } });
    await page.keyboard.press('Home');
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(400);
    // A tail the page must carry in the merged paragraph: with the recording
    // on, the typed word is an insertion and part of the final text.
    await page.keyboard.type('Tail');
    await page.waitForTimeout(400);

    const editor = await readEditorCounts(page);
    check(editor.struck === 1, 'the break was not recorded as a deleted break');
    check(
      editor.paragraphs === base.paragraphs + 1,
      `the recording lost a paragraph: ${editor.paragraphs} instead of ${base.paragraphs + 1}`,
    );

    // The text the two paragraphs carry together: the page must show it in
    // one paragraph.
    const joined = await page.evaluate(() => {
      const paragraphs = document.querySelectorAll('.ow-prose p');
      return (paragraphs[0]?.textContent ?? '') + (paragraphs[1]?.textContent ?? '');
    });
    check(joined.length > 0, 'the two paragraphs carry no text at all');

    // Onto the printed page: the second mode of the segmented control.
    await page.click('.ow-segmented button >> nth=1');
    await page.waitForSelector('.ow-page-card');
    await page.waitForTimeout(400);

    const printed = await page.evaluate(() => ({
      paragraphs: document.querySelectorAll('.ow-page-body p').length,
      marks: document.querySelectorAll('.ow-page-body p[data-mark-kind]').length,
      emptyLines: Array.from(document.querySelectorAll('.ow-page-body p')).filter(
        (p) => p.textContent === '',
      ).length,
      firstText: document.querySelector('.ow-page-body p')?.textContent ?? '',
    }));
    check(
      printed.paragraphs === base.paragraphs,
      `the page shows ${printed.paragraphs} paragraphs instead of ${base.paragraphs}`,
    );
    check(printed.marks === 0, 'the gone break still carries its mark on the page');
    check(printed.emptyLines === 0, 'the gone break leaves an empty line on the page');
    check(
      printed.firstText === joined,
      'the first page paragraph does not carry the text of both paragraphs',
    );

    await page.screenshot({
      path: path.join(OUT_DIR, 'final-text-merge-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // Back into the editor, the document still carries the recorded break.
    await page.click('.ow-segmented button >> nth=0');
    await page.waitForSelector('.ow-prose p');
    const back = await readEditorCounts(page);
    check(back.struck === 1, 'the recorded break did not survive the round trip through the page');

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }
    if (problems.length > 0) {
      throw new Error(`Final text proof failed:\n - ${problems.join('\n - ')}`);
    }
    console.log('[FINAL-TEXT-PROOF] PASS');
    await page.context().close();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((error) => {
  console.error('[FINAL-TEXT-PROOF] FAIL:', error.message || error);
  process.exit(1);
});
