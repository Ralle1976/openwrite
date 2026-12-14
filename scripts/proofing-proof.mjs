#!/usr/bin/env node
/**
 * scripts/proofing-proof.mjs — Live proof for the proofing (Schreibprüfung).
 *
 * Proves, in a real browser, that:
 * - the language of the check is written on the editor surface, so the browser
 *   dictionary checks the document in that language
 * - the findings are marked in the document and listed in the panel
 * - a finding can be replaced by its correction and a word can be ignored
 * - an ignored word stays ignored after a reload
 * - the words of the personal dictionary are added, listed and removed, and
 *   they survive a reload
 * - a near miss of a word the writer owns is named by the edit-distance
 *   suggestions — the "Did you mean" chips of the panel — before it is added
 *   as a second spelling
 * - a misspelling of the dictionary tier carries the "Did you mean:" chips
 *   under the caption, one click replaces the word and keeps the focus in
 *   the panel, a curated finding carries neither chips nor caption, and the
 *   German interface captions the same chips "Meinten Sie:" (`AT-U26`)
 * - the marks never reach an export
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
import { KEEP_KEY } from './session-proof-helpers.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const DESKTOP = { width: 1280, height: 800 };

const problems = [];

function check(condition, message) {
  if (!condition) {
    problems.push(message);
  }
}

/** How many findings the document carries, and how the surface is set up. */
async function readProofing(page) {
  return page.evaluate(() => {
    const surface = document.querySelector('.ow-prose');
    const paragraph = document.querySelector('.ow-prose p');
    return {
      marks: document.querySelectorAll('.ow-prose .ow-proof-mark').length,
      markTexts: [...document.querySelectorAll('.ow-prose .ow-proof-mark')].map(
        (mark) => mark.textContent ?? '',
      ),
      lang: surface?.getAttribute('lang') ?? '',
      spellcheck: surface?.getAttribute('spellcheck') ?? '',
      text: paragraph?.textContent ?? '',
    };
  });
}

/**
 * The status line, read until it says what the proof waits for: the panel
 * announces its findings when they stand, not on the click that opens it.
 */
async function statusNote(page, expected) {
  let note = '';
  for (let attempt = 0; attempt < 200 && note !== expected; attempt += 1) {
    note = ((await page.textContent('.ow-status-note')) ?? '').trim();
    if (note !== expected) await page.waitForTimeout(100);
  }
  return note;
}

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
    // The reload phases prove what a session that is kept does: the opt-in
    // switch of the keeping stands on for the page before the app runs (the
    // privacy proof guards the default where it is off).
    page.addInitScript((key) => {
      window.localStorage.setItem(key, 'on');
    }, KEEP_KEY);
    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ow-title-input');
    await page.waitForTimeout(600);

    // The surface carries the language of the check — the browser dictionary
    // follows it. The demo document is English.
    const initial = await readProofing(page);
    check(initial.lang === 'en', `the editor surface carries lang="${initial.lang}" instead of "en"`);
    check(initial.spellcheck === 'true', 'the browser spellcheck is switched off');

    // A text with three findings: a typo, a repeated word and a phrase. The
    // whole document is replaced, so the proof does not depend on where the
    // caret of a wrapped line happens to stand.
    await page.click('.ow-prose p >> nth=0', { position: { x: 20, y: 10 } });
    await page.keyboard.press('Control+A');
    await page.keyboard.type(
      'This is teh the the report and you should of known that it is in the editor.',
    );
    await page.waitForTimeout(500);
    const typed = await readProofing(page);
    check(
      typed.marks >= 3,
      `the document carries ${typed.marks} marks instead of at least 3 (${typed.markTexts.join(' | ')})`,
    );
    check(typed.text.includes('teh'), 'the typed text is not in the document');

    // The panel lists them.
    await page.click('#ow-ribbon-tab-review');
    await page.click('.ow-proofing-open');
    await page.waitForSelector('.ow-proofing-panel');
    const rows = await page.locator('.ow-proof').count();
    check(rows === typed.marks, `the panel lists ${rows} findings while the document carries ${typed.marks}`);
    const badge = (await page.textContent('.ow-proofing-count'))?.trim();
    check(badge === String(typed.marks), `the badge shows "${badge}" instead of ${typed.marks}`);
    const subtitle = ((await page.textContent('.ow-proofing-subtitle')) ?? '').trim();
    check(
      subtitle === `${typed.marks} issues`,
      `the panel header counts "${subtitle}" instead of "${typed.marks} issues"`,
    );
    // Opening the panel announces the count in the status line, as a sentence
    // that names as many findings as the panel lists.
    const announced = await statusNote(page, `${badge} issues found`);
    check(
      announced === `${badge} issues found`,
      `opening the panel announces "${announced}" instead of "${badge} issues found"`,
    );
    await page.screenshot({
      path: path.join(OUT_DIR, '16-proofing-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // A correction replaces the wrong text and leaves the list.
    await page.click('.ow-proof.is-misspelling .ow-proof-actions button >> nth=0');
    await page.waitForTimeout(400);
    const replaced = await readProofing(page);
    check(replaced.marks === typed.marks - 1, 'the replaced finding is still marked');
    check(!replaced.text.includes('teh'), 'the replaced word is still in the text');
    check(replaced.text.includes('the the'), 'the correction removed more than the wrong word');

    // An ignored word leaves the list and the document.
    await page.click('.ow-proof.is-repeated .ow-proof-actions button >> nth=1');
    await page.waitForTimeout(400);
    const ignored = await readProofing(page);
    check(ignored.marks === replaced.marks - 1, 'the ignored finding is still marked');
    const footer = (await page.textContent('.ow-proofing-ignored'))?.trim() ?? '';
    check(footer.includes('1'), `the panel does not report the ignored word ("${footer}")`);

    // The language of the check is chosen in the panel and reaches the surface.
    await page.selectOption('.ow-proofing-language select', 'de');
    await page.waitForTimeout(300);
    const german = await readProofing(page);
    check(german.lang === 'de', `the surface carries lang="${german.lang}" instead of "de"`);
    check(german.marks === 0, `the English findings are still marked in German (${german.marks})`);
    await page.selectOption('.ow-proofing-language select', 'en');
    await page.waitForTimeout(300);
    const english = await readProofing(page);
    check(english.lang === 'en', 'the language does not switch back');
    check(english.marks === ignored.marks, 'the findings do not come back with the language');

    // Switching the proofing off switches the browser dictionary off as well.
    await page.selectOption('.ow-proofing-language select', 'off');
    await page.waitForTimeout(300);
    const off = await readProofing(page);
    check(off.spellcheck === 'false', 'the browser spellcheck stays on while the proofing is off');
    check(off.marks === 0, 'the proofing still marks the document while it is off');
    await page.selectOption('.ow-proofing-language select', 'en');
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');

    // The panel that captured the focus hands it back to the button that
    // opened it (`AT-U29`).
    await page.waitForTimeout(150);
    const focusBack = await page.evaluate(
      () => document.activeElement?.classList.contains('ow-proofing-open') ?? false,
    );
    check(focusBack, 'closing the proofing panel did not return the focus to its opener button');

    // The ignored word stays ignored after a reload.
    await page.waitForTimeout(600);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.ow-title-input');
    // The ignored words come back from the session store, and the store
    // answers when it answers — the proof waits for the state instead of for
    // a fixed time, so a busy machine cannot fail it.
    let reloaded = await readProofing(page);
    for (let attempt = 0; attempt < 40 && reloaded.marks !== ignored.marks; attempt += 1) {
      await page.waitForTimeout(100);
      reloaded = await readProofing(page);
    }
    check(reloaded.text.includes('the the'), 'the typed text did not survive the reload');
    check(
      reloaded.marks === ignored.marks,
      `after the reload ${reloaded.marks} findings are marked instead of ${ignored.marks} (${reloaded.markTexts.join(' | ')})`,
    );

    // The marks are decorations: they never reach an export.
    const htmlPath = await downloadExport(page, '.html', 'proofing.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    check(!html.includes('ow-proof-mark'), 'the export carries the proofing marks');
    check(html.includes('should of'), 'the export lost the text of the document');

    // The dictionary: a word the writer owns is added as a chip, survives a
    // reload and can be removed again. The gallery shot scrolls the panel to
    // the section, because the findings keep it below the fold.
    await page.click('#ow-ribbon-tab-review');
    await page.click('.ow-proofing-open');
    await page.waitForSelector('.ow-proofing-panel');
    await page.fill('.ow-dict-add input', 'Kayak');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    check(
      (await page.locator('.ow-dict-chip').count()) === 1,
      'the dictionary does not list the added word',
    );
    const dictCount = ((await page.textContent('.ow-dict-count')) ?? '').trim();
    check(
      dictCount === '1 word',
      `the dictionary header counts one word as "${dictCount}" instead of "1 word"`,
    );
    await page.evaluate(() => {
      const panel = document.querySelector('.ow-proofing-panel');
      if (panel) panel.scrollTop = panel.scrollHeight;
    });
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(OUT_DIR, '25-proofing-dictionary-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.ow-title-input');
    await page.click('#ow-ribbon-tab-review');
    await page.click('.ow-proofing-open');
    await page.waitForSelector('.ow-proofing-panel');
    let dictChips = await page.locator('.ow-dict-chip').count();
    for (let attempt = 0; attempt < 40 && dictChips === 0; attempt += 1) {
      await page.waitForTimeout(100);
      dictChips = await page.locator('.ow-dict-chip').count();
    }
    check(dictChips === 1, 'the dictionary word did not come back with the reload');

    // A near miss of the word the writer owns is named before it is added as
    // a second spelling: the edit-distance suggestions show the "Did you
    // mean" chips inside the panel.
    await page.fill('.ow-dict-add input', 'kyaka');
    await page.waitForTimeout(200);
    check(
      (await page.locator('.ow-dict-suggest').count()) === 1,
      'the dictionary names no near words for the drafted near miss',
    );
    const suggestText = ((await page.textContent('.ow-dict-suggest')) ?? '').toLowerCase();
    check(suggestText.includes('kayak'), `the suggestions do not name the owned word ("${suggestText.trim()}")`);
    await page.evaluate(() => {
      const panel = document.querySelector('.ow-proofing-panel');
      if (panel) panel.scrollTop = panel.scrollHeight;
    });
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(OUT_DIR, '26-proofing-suggestions-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await page.fill('.ow-dict-add input', '');

    await page.click('.ow-dict-remove >> nth=0');
    await page.waitForTimeout(200);
    check(
      (await page.locator('.ow-dict-chip').count()) === 0,
      'the removed word stays in the dictionary',
    );
    await page.keyboard.press('Escape');

    // One finding is announced in the singular.
    await page.click('.ow-prose p >> nth=0', { position: { x: 20, y: 10 } });
    await page.keyboard.press('Control+A');
    await page.keyboard.type('This is teh report.');
    await page.waitForTimeout(500);
    await page.click('.ow-proofing-open');
    await page.waitForSelector('.ow-proofing-panel');
    const single = await readProofing(page);
    const singleNote = await statusNote(page, '1 issue found');
    check(
      single.marks === 1 && singleNote === '1 issue found',
      `one finding is announced as "${singleNote}" with ${single.marks} marks instead of "1 issue found"`,
    );
    const singleSubtitle = ((await page.textContent('.ow-proofing-subtitle')) ?? '').trim();
    check(
      singleSubtitle === '1 issue',
      `the panel header counts one finding as "${singleSubtitle}" instead of "1 issue"`,
    );
    await page.keyboard.press('Escape');

    // A misspelling the curated lexicon does not know belongs to the
    // dictionary tier, which names its near spellings as chips under the
    // "Did you mean:" caption; a curated finding of the same list carries
    // neither chips nor caption (`AT-U26`).
    await page.click('.ow-prose p >> nth=0', { position: { x: 20, y: 10 } });
    await page.keyboard.press('Control+A');
    await page.keyboard.type('The langauge of the report should of be clear.');
    await page.waitForTimeout(500);
    await page.click('.ow-proofing-open');
    await page.waitForSelector('.ow-proofing-panel');
    // The tier loads with the panel; the chips wait for its dictionaries.
    await page.waitForSelector('.ow-proof-suggestions', { timeout: 20000 });
    // The finding of the dictionary tier joins the list while the panel
    // opens; the announcement counts it as well.
    const chipBadge = ((await page.textContent('.ow-proofing-count')) ?? '').trim();
    const chipAnnounced = await statusNote(page, `${chipBadge} issues found`);
    check(
      chipAnnounced === `${chipBadge} issues found`,
      `with the dictionary tier loaded the panel lists ${chipBadge} findings, the status line announces "${chipAnnounced}"`,
    );
    const caption = ((await page.textContent('.ow-proof-suggestions-caption')) ?? '').trim();
    check(
      caption === 'Did you mean:',
      `the chips carry the caption "${caption}" instead of "Did you mean:"`,
    );
    const chipCount = await page.locator('.ow-proof-suggestions button').count();
    check(
      chipCount >= 1,
      `the misspelling of the dictionary tier offers ${chipCount} chips instead of at least one`,
    );
    const chipText = (
      (await page.textContent('.ow-proof-suggestions button >> nth=0')) ?? ''
    ).trim();
    check(
      (await page.locator('.ow-proof.is-phrase .ow-proof-suggestions').count()) === 0,
      'a curated finding renders the chips or the caption of the dictionary tier',
    );

    // One click on a chip replaces the word as a normal edit; the finding
    // leaves the list and the focus stays inside the panel.
    await page.click('.ow-proof-suggestions button >> nth=0');
    await page.waitForTimeout(400);
    const chipped = await readProofing(page);
    check(!chipped.text.includes('langauge'), 'the chip did not replace the word in the document');
    check(
      chipped.text.includes(chipText),
      `the document does not carry the chosen spelling "${chipText}"`,
    );
    check(
      (await page.locator('.ow-proof-suggestions').count()) === 0,
      'the fixed finding still offers chips',
    );
    const focusHeld = await page.evaluate(() => {
      const panel = document.querySelector('.ow-proofing-panel');
      return Boolean(panel && panel.contains(document.activeElement));
    });
    check(focusHeld, 'the focus left the panel when a chip was applied');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    // The German interface captions the same chips "Meinten Sie:". The text
    // stays English so the dictionary tier surely has a spelling for it; the
    // language of the check is pinned in the panel for the same reason.
    const germanContext = await browser.newContext({ viewport: DESKTOP });
    const germanPage = await germanContext.newPage();
    const germanErrors = collectRuntimeErrors(germanPage);
    seedLocalFlags(germanPage, { locale: 'de' });
    await germanPage.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await germanPage.waitForSelector('.ow-title-input');
    await germanPage.waitForTimeout(600);
    await germanPage.click('.ow-prose p >> nth=0', { position: { x: 20, y: 10 } });
    await germanPage.keyboard.press('Control+A');
    await germanPage.keyboard.type('The langauge of the report is clear.');
    await germanPage.waitForTimeout(500);
    await germanPage.click('#ow-ribbon-tab-review');
    await germanPage.click('.ow-proofing-open');
    await germanPage.waitForSelector('.ow-proofing-panel');
    await germanPage.selectOption('.ow-proofing-language select', 'en');
    await germanPage.waitForSelector('.ow-proof-suggestions', { timeout: 20000 });
    const germanCaption = (
      (await germanPage.textContent('.ow-proof-suggestions-caption')) ?? ''
    ).trim();
    check(
      germanCaption === 'Meinten Sie:',
      `the German caption reads "${germanCaption}" instead of "Meinten Sie:"`,
    );
    await germanPage.screenshot({
      path: path.join(OUT_DIR, '40-proofing-chips-german-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    if (germanErrors.length > 0) {
      problems.push(`runtime errors (German interface): ${germanErrors.join(' | ')}`);
    }
    await germanContext.close();

    // On a phone the panel has to stay on the screen: the same findings are
    // typed, among them the misspelling of the dictionary tier so the panel
    // lists its chips as well. The panel keeps inside the viewport, so every
    // row and every chip stays reachable.
    const MOBILE = { width: 390, height: 844 };
    const mobileContext = await browser.newContext({ viewport: MOBILE });
    const mobilePage = await mobileContext.newPage();
    const mobileErrors = collectRuntimeErrors(mobilePage);
    seedLocalFlags(mobilePage);
    await mobilePage.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await mobilePage.waitForSelector('.ow-title-input');
    await mobilePage.waitForTimeout(600);

    await mobilePage.click('.ow-prose p >> nth=0', { position: { x: 10, y: 10 } });
    await mobilePage.keyboard.press('Control+A');
    await mobilePage.keyboard.type(
      'This is teh the the report and you should of known langauge in the editor.',
    );
    await mobilePage.waitForTimeout(500);
    const mobileTyped = await readProofing(mobilePage);
    check(
      mobileTyped.marks >= 3,
      `on the phone the document carries ${mobileTyped.marks} marks instead of at least 3 (${mobileTyped.markTexts.join(' | ')})`,
    );

    await mobilePage.click('#ow-ribbon-tab-review');
    await mobilePage.click('.ow-proofing-open');
    await mobilePage.waitForSelector('.ow-proofing-panel');
    // The chips of the dictionary tier join the list before it is measured.
    await mobilePage.waitForSelector('.ow-proof-suggestions', { timeout: 20000 });
    const mobileBadge = ((await mobilePage.textContent('.ow-proofing-count')) ?? '').trim();
    const mobileAnnounced = await statusNote(mobilePage, `${mobileBadge} issues found`);
    check(
      mobileAnnounced === `${mobileBadge} issues found`,
      `on the phone the panel lists ${mobileBadge} findings, the status line announces "${mobileAnnounced}"`,
    );
    const mobileBounds = await mobilePage.evaluate(() => {
      const panel = document.querySelector('.ow-proofing-panel');
      if (!panel) return null;
      const rect = panel.getBoundingClientRect();
      const statusTop =
        document.querySelector('.ow-statusbar')?.getBoundingClientRect().top ??
        window.innerHeight;
      const rows = [...document.querySelectorAll('.ow-proof')];
      const rowOutside = rows.some((row) => {
        const rowRect = row.getBoundingClientRect();
        return (
          rowRect.width === 0 || rowRect.right > window.innerWidth || rowRect.left < 0
        );
      });
      return {
        left: rect.left,
        right: rect.right,
        bottom: rect.bottom,
        statusTop,
        vw: window.innerWidth,
        vh: window.innerHeight,
        rows: rows.length,
        rowOutside,
      };
    });
    check(mobileBounds !== null, 'the proofing panel is missing on the phone');
    if (mobileBounds) {
      check(
        mobileBounds.rows >= 3,
        `on the phone the panel lists ${mobileBounds.rows} findings instead of at least 3`,
      );
      check(
        mobileBounds.left >= 0 && mobileBounds.right <= mobileBounds.vw,
        `the proofing panel leaves the screen sideways (left=${mobileBounds.left}, right=${mobileBounds.right}, screen=${mobileBounds.vw})`,
      );
      check(
        mobileBounds.bottom <= mobileBounds.vh,
        `the proofing panel leaves the screen at the bottom (bottom=${mobileBounds.bottom}, screen=${mobileBounds.vh})`,
      );
      check(
        mobileBounds.bottom <= mobileBounds.statusTop,
        `the proofing panel runs under the status bar (bottom=${mobileBounds.bottom.toFixed(1)}, status bar top=${mobileBounds.statusTop.toFixed(1)})`,
      );
      check(!mobileBounds.rowOutside, 'a finding row of the proofing panel leaves the screen');
    }

    // Every chip keeps inside the panel and inside the screen. The panel
    // scrolls with four findings, so each chip is scrolled into view and
    // measured where it stands — a chip wider than the panel, or one that
    // pushes its row past the panel edge, fails wherever it is scrolled to.
    const chipFit = await mobilePage.evaluate(() => {
      const panel = document.querySelector('.ow-proofing-panel');
      if (!panel) return null;
      const offenders = [];
      const chips = [...document.querySelectorAll('.ow-proof-suggestions button')];
      for (const chip of chips) {
        chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const chipRect = chip.getBoundingClientRect();
        const panelRect = panel.getBoundingClientRect();
        const inside =
          chipRect.left >= panelRect.left - 0.5 &&
          chipRect.right <= panelRect.right + 0.5 &&
          chipRect.top >= panelRect.top - 0.5 &&
          chipRect.bottom <= panelRect.bottom + 0.5 &&
          chipRect.left >= 0 &&
          chipRect.right <= window.innerWidth &&
          chipRect.top >= 0 &&
          chipRect.bottom <= window.innerHeight;
        if (!inside) {
          offenders.push(
            `"${chip.textContent}" x[${chipRect.left.toFixed(1)}, ${chipRect.right.toFixed(1)}] y[${chipRect.top.toFixed(1)}, ${chipRect.bottom.toFixed(1)}]`,
          );
        }
      }
      return {
        count: chips.length,
        offenders,
        pageOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    check(chipFit !== null, 'the proofing panel is missing on the phone before the chips');
    if (chipFit) {
      check(chipFit.count >= 1, 'the phone panel lists no chips of the dictionary tier');
      check(
        chipFit.offenders.length === 0,
        `a chip leaves the panel or the screen: ${chipFit.offenders.join(' | ')}`,
      );
      check(!chipFit.pageOverflow, 'the document grows wider than the screen with the chips');
    }
    await mobilePage.screenshot({
      path: path.join(OUT_DIR, '17-proofing-mobile-390x844.png'),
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
      throw new Error(`Proofing proof failed:\n - ${problems.join('\n - ')}`);
    }
    console.log('[PROOFING-PROOF] PASS');
    await context.close();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((error) => {
  console.error('[PROOFING-PROOF] FAIL:', error.message || error);
  process.exit(1);
});
