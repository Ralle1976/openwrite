#!/usr/bin/env node
/**
 * scripts/confusable-proof.mjs — Live proof for the confusable words of the
 * proofing (Verwechslungswörter).
 *
 * Proves, in a real browser, that:
 * - a word that is spelled correctly and wrong in its context is marked and
 *   listed in the panel with its own kind
 * - the correction replaces the word and leaves the rest of the sentence alone
 * - the readings the rules must leave alone stay unmarked
 * - a confusable finding is drawn as a decoration and never reaches an export
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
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

/** The confusable marks of the document and the text of its first paragraph. */
async function readConfusables(page) {
  return page.evaluate(() => {
    const paragraph = document.querySelector('.ow-prose p');
    return {
      marks: document.querySelectorAll('.ow-prose .ow-proof-mark.is-confusable').length,
      markTexts: [...document.querySelectorAll('.ow-prose .ow-proof-mark.is-confusable')].map(
        (mark) => mark.textContent ?? '',
      ),
      allMarks: document.querySelectorAll('.ow-prose .ow-proof-mark').length,
      text: paragraph?.textContent ?? '',
    };
  });
}

/** Replace the whole document with one sentence and let the panel catch up. */
async function typeDocument(page, text) {
  await page.click('.ow-prose p >> nth=0', { position: { x: 20, y: 10 } });
  await page.keyboard.press('Control+A');
  await page.keyboard.type(text);
  await page.waitForTimeout(500);
}

async function downloadExport(page, menuText, fileName) {
  await page.click('.ow-export-trigger');
  await page.waitForTimeout(200);
  const downloadPromise = page.waitForEvent('download', { timeout: 20000 });
  await page.click(`.ow-export-menu [role="menuitem"]:has-text("${menuText}")`);
  const download = await downloadPromise;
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
    await page.waitForTimeout(600);

    // German: "das" in front of a subject pronoun is the conjunction "dass".
    await page.click('#ow-ribbon-tab-review');
    await page.click('.ow-proofing-open');
    await page.waitForSelector('.ow-proofing-panel');
    await page.selectOption('.ow-proofing-language select', 'de');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    await typeDocument(page, 'Ich weiß, das es regnet, und das Haus bleibt trocken.');
    const german = await readConfusables(page);
    check(
      german.marks === 1,
      `the German sentence carries ${german.marks} confusable marks instead of 1 (${german.markTexts.join(' | ')})`,
    );
    check(german.markTexts[0] === 'das', `the mark covers "${german.markTexts[0]}" instead of "das"`);

    // The panel lists it with its own kind and the correction.
    await page.click('.ow-proofing-open');
    await page.waitForSelector('.ow-proofing-panel');
    const rows = await page.locator('.ow-proof.is-confusable').count();
    check(rows === 1, `the panel lists ${rows} confusable findings instead of 1`);
    const excerpt = (await page.textContent('.ow-proof.is-confusable .ow-proof-excerpt'))?.trim() ?? '';
    check(excerpt.includes('das → dass'), `the finding reads "${excerpt}" instead of "das → dass"`);
    await page.screenshot({
      path: path.join(OUT_DIR, '21-confusable-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // One click replaces the word and leaves the rest of the sentence alone.
    await page.click('.ow-proof.is-confusable .ow-proof-actions button >> nth=0');
    await page.waitForTimeout(400);
    const fixed = await readConfusables(page);
    check(fixed.marks === 0, 'the corrected word is still marked');
    check(fixed.text.includes('dass es regnet'), `the correction did not reach the text ("${fixed.text}")`);
    check(fixed.text.includes('das Haus'), 'the correction touched a second "das"');
    await page.keyboard.press('Escape');

    // The readings the rule must leave alone stay unmarked.
    await typeDocument(page, 'Seit dem Tag ist das so und das Haus bleibt.');
    const quiet = await readConfusables(page);
    check(
      quiet.marks === 0,
      `a correct German sentence carries ${quiet.marks} confusable marks (${quiet.markTexts.join(' | ')})`,
    );

    // English: an "its" in front of a determiner is "it's".
    await page.click('.ow-proofing-open');
    await page.waitForSelector('.ow-proofing-panel');
    await page.selectOption('.ow-proofing-language select', 'en');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    await typeDocument(page, 'The report says its the best one and its own cover is fine.');
    const english = await readConfusables(page);
    check(
      english.marks === 1,
      `the English sentence carries ${english.marks} confusable marks instead of 1 (${english.markTexts.join(' | ')})`,
    );
    check(english.markTexts[0] === 'its', `the mark covers "${english.markTexts[0]}" instead of "its"`);
    check(english.text.includes('its own'), 'the possessive "its own" is not in the text any more');

    // The marks are decorations: they never reach an export.
    const htmlPath = await downloadExport(page, '.html', 'confusable.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    check(!html.includes('ow-proof-mark'), 'the export carries the proofing marks');
    check(html.includes('its the best'), 'the export lost the text of the document');

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }
    if (problems.length > 0) {
      throw new Error(`Confusable proof failed:\n - ${problems.join('\n - ')}`);
    }
    console.log('[CONFUSABLE-PROOF] PASS');
    await context.close();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((error) => {
  console.error('[CONFUSABLE-PROOF] FAIL:', error.message || error);
  process.exit(1);
});
