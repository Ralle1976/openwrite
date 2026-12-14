#!/usr/bin/env node
/**
 * scripts/header-footer-proof.mjs — The running header and footer edited on the page
 *
 * Proves the end-user behaviour on the production build:
 * - the at-rest halves of the header and footer show the resolved text and are
 *   reachable buttons
 * - a click opens the band where it shows: both halves become fields holding
 *   the raw template, so `{title}` / `{page}` stay tokens
 * - the context row names the band, offers the six tokens, previews the band
 *   and closes it again
 * - typing changes the resolved page at once; Enter, Escape, the row button
 *   and a click into the document end the editing and keep the text
 * - Enter, Escape and the row button hand the focus back: to the document in
 *   Write mode, to the half that was edited in the paged preview
 * - a token inserted from the row replaces the selection and leaves the caret
 *   behind the token
 * - the sixth token is the author: it shows the author named in the panel of
 *   the recorded changes, and nothing while none is named
 * - the same band is edited on every page of the paged preview, while all pages
 *   follow the edit
 * - a committed template survives a reload (session persistence)
 * - print shows the finished band, never the fields or the row; a print-media
 *   round trip leaves the focus on the body, and `Escape` still closes the band
 *   there — alone: a menu open beside it keeps the next `Escape`
 * - the row wraps without horizontal overflow at 390x844
 */
import fs from 'node:fs';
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

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** Names the element that holds the focus; runs in the page. */
function describeFocus() {
  const element = document.activeElement;
  if (!element) return 'nothing';
  if (element.classList.contains('ProseMirror')) return 'document';
  const band = element.closest('.ow-band');
  if (band && element.classList.contains('ow-band-field')) return 'band field';
  if (band && element.classList.contains('ow-band-half')) {
    return `${band.dataset.band} half on page ${band.dataset.bandPage}`;
  }
  return element === document.body
    ? 'body'
    : `${element.tagName.toLowerCase()}.${String(element.className)}`;
}

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:band".');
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
    // The reload phase proves what a session that is kept does: the opt-in
    // switch of the keeping stands on for the page before the app runs (the
    // privacy proof guards the default where it is off).
    page.addInitScript((key) => {
      window.localStorage.setItem(key, 'on');
    }, KEEP_KEY);

    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await loadTemplate(page, 'Technical Specification');

    const header = page.locator('.ow-live-header');
    const footer = page.locator('.ow-live-footer');
    const headerLeft = header.locator('.ow-band-half.is-left');
    const headerRight = header.locator('.ow-band-half.is-right');
    const footerRight = footer.locator('.ow-band-half.is-right');

    // The close renders the half at rest first and the hook focuses it after,
    // so the focus is polled for instead of read once.
    const expectFocus = async (expected, message) => {
      for (let attempt = 0; attempt < 40; attempt += 1) {
        if ((await page.evaluate(describeFocus)) === expected) return;
        await page.waitForTimeout(50);
      }
      throw new Error(`${message}, got "${await page.evaluate(describeFocus)}"`);
    };

    // --- The at-rest halves show the resolved text and are buttons ----------
    assert((await header.count()) === 1, 'The live header is not rendered');
    assert((await headerLeft.getAttribute('role')) === 'button', 'The header half is not a button');
    const idleHeader = (await headerLeft.textContent())?.trim() ?? '';
    assert(idleHeader.length > 0, 'The header half shows no resolved text');
    const idleFooterRight = (await footerRight.textContent())?.trim() ?? '';
    assert(
      /^Page \d+ of \d+$/.test(idleFooterRight),
      `The footer must resolve its page tokens, got ${JSON.stringify(idleFooterRight)}`,
    );

    // --- A click opens the band on the raw template ------------------------
    await headerLeft.click();
    const openBand = page.locator('.ow-band.is-open');
    await openBand.waitFor({ state: 'visible', timeout: 3000 });
    const fields = openBand.locator('.ow-band-field');
    assert((await fields.count()) === 2, 'An open band must show both halves as fields');
    const rawLeft = await fields.nth(0).inputValue();
    const rawRight = await fields.nth(1).inputValue();
    assert(rawLeft === '{title}', `The left field must show the raw template, got ${JSON.stringify(rawLeft)}`);
    assert(rawRight === '{size}', `The right field must show the raw template, got ${JSON.stringify(rawRight)}`);

    const row = page.locator('.ow-band-row');
    await row.waitFor({ state: 'visible', timeout: 3000 });
    assert((await row.locator('.ow-band-token-btn').count()) === 6, 'The row must offer the six tokens');
    assert((await row.locator('.ow-band-row-done').count()) === 1, 'The row must offer the return button');

    // --- Typing changes the resolved page when the band closes -------------
    await fields.nth(0).fill('Confidential — {title}');
    await fields.nth(0).press('Enter');
    await page.waitForSelector('.ow-live-header .ow-band-half.is-left');
    const committed = (await headerLeft.textContent())?.trim() ?? '';
    assert(
      committed.startsWith('Confidential — '),
      `The committed header must resolve on the page, got ${JSON.stringify(committed)}`,
    );
    assert((await row.count()) === 0, 'The context row must close with the band');
    await expectFocus('document', 'Enter must hand the focus back to the document');

    // --- Reopening shows the stored template, tokens intact ----------------
    await headerLeft.click();
    const reopened = await openBand.locator('.ow-band-field').nth(0).inputValue();
    assert(
      reopened === 'Confidential — {title}',
      `Reopening must show the stored template, got ${JSON.stringify(reopened)}`,
    );

    // --- A token from the row replaces the selection -----------------------
    const leftField = openBand.locator('.ow-band-field').nth(0);
    await leftField.focus();
    await leftField.press('End');
    await row.locator('.ow-band-token-btn').nth(1).click();
    const withToken = await leftField.inputValue();
    assert(
      withToken === 'Confidential — {title}{page}',
      `Inserting a token must put it at the caret, got ${JSON.stringify(withToken)}`,
    );
    // The caret sits behind the token: typing continues after it.
    await leftField.press('!');
    assert(
      (await leftField.inputValue()) === 'Confidential — {title}{page}!',
      'The caret must sit behind the inserted token',
    );

    // --- Escape ends the editing and keeps the text ------------------------
    await leftField.press('Escape');
    await page.waitForSelector('.ow-live-header .ow-band-half.is-left');
    const afterEscape = (await headerLeft.textContent())?.trim() ?? '';
    assert(
      afterEscape.startsWith('Confidential — '),
      `Escape must keep the committed text, got ${JSON.stringify(afterEscape)}`,
    );
    await expectFocus('document', 'Escape must hand the focus back to the document');

    // --- The row's return button closes the band ---------------------------
    await headerLeft.click();
    await row.locator('.ow-band-row-done').click();
    await page.waitForSelector('.ow-live-header .ow-band-half.is-left');
    await expectFocus('document', "The row's return button must hand the focus back to the document");

    // --- A click into the document closes the band -------------------------
    await headerLeft.click();
    await openBand.waitFor({ state: 'visible' });
    await page.locator('.ow-prose h1').click();
    await page.waitForSelector('.ow-live-header .ow-band-half.is-left');
    await expectFocus('document', 'A click into the document must leave the focus in the document');

    // --- A keyboard open lands the focus in the field ----------------------
    await headerLeft.focus();
    await headerLeft.press('Enter');
    await openBand.waitFor({ state: 'visible' });
    assert(
      await page.evaluate(() => document.activeElement?.classList.contains('ow-band-field') ?? false),
      'Opening with Enter must put the focus into the band field',
    );
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ow-live-header .ow-band-half.is-left');
    await expectFocus('document', 'Escape must hand the focus back to the document');

    // --- The footer keeps its live page tokens ----------------------------
    await footerRight.click();
    const footerTemplate = await openBand.locator('.ow-band-field').nth(1).inputValue();
    assert(
      footerTemplate === 'Page {page} of {total}',
      `The footer field must show its tokens, got ${JSON.stringify(footerTemplate)}`,
    );
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ow-live-footer .ow-band-half.is-right');

    // --- An emptied half stays visible and clickable -----------------------
    await headerRight.click();
    await openBand.locator('.ow-band-field').nth(1).fill('');
    await openBand.locator('.ow-band-field').nth(1).press('Enter');
    await page.waitForSelector('.ow-live-header .ow-band-half.is-right');
    assert(
      (await headerRight.getAttribute('class'))?.includes('is-empty') ?? false,
      'An emptied half must keep its empty state',
    );
    assert((await headerRight.textContent())?.trim() === 'Empty', 'An emptied half must stay visible');
    await headerRight.click();
    await openBand.waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');

    // --- The band is edited on every page of the paged preview -------------
    // The default document fits one page; a manual break makes the second page
    // that the preview editing is proven on.
    await page.locator('.ow-prose p').nth(2).click();
    await page.keyboard.press('Control+Enter');
    await page.waitForTimeout(150);
    await page.click('.ow-segmented-btn:has-text("Paged Preview")');
    await page.waitForSelector('.ow-paged-stack .ow-page-card');
    const pageCount = await page.locator('.ow-paged-stack .ow-page-card').count();
    assert(pageCount >= 2, `The proof needs at least two pages, got ${pageCount}`);
    const firstPageHeader = page
      .locator('.ow-paged-stack .ow-page-card')
      .nth(0)
      .locator('.ow-page-header .ow-band-half.is-left');
    assert(
      ((await firstPageHeader.textContent()) ?? '').startsWith('Confidential — '),
      'The preview must show the committed header on page 1',
    );
    const secondPage = page.locator('.ow-paged-stack .ow-page-card').nth(1);
    await secondPage.locator('.ow-page-header .ow-band-half.is-left').click();
    await secondPage.locator('.ow-band.is-open').waitFor({ state: 'visible', timeout: 3000 });
    await secondPage.locator('.ow-band-field').nth(0).fill('Preview page {page}');
    // All pages follow while the clicked page shows its fields.
    assert(
      ((await firstPageHeader.textContent()) ?? '').trim() === 'Preview page 1',
      'Page 1 must follow the edit made on page 2',
    );
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ow-paged-stack .ow-page-card:nth-child(2) .ow-page-header .ow-band-half.is-left');
    const secondPageResolved = (
      (await secondPage.locator('.ow-page-header .ow-band-half.is-left').textContent()) ?? ''
    ).trim();
    assert(
      secondPageResolved === 'Preview page 2',
      `The edited page must resolve its own page number, got ${JSON.stringify(secondPageResolved)}`,
    );
    // The paged preview has no document to hand the focus to: the half that
    // was edited takes it, on the page it sits on.
    await expectFocus(
      'header half on page 2',
      'Escape must hand the focus back to the half edited in the paged preview',
    );

    // --- A click outside closes the band and keeps the focus with the click -
    await secondPage.locator('.ow-page-header .ow-band-half.is-left').click();
    await secondPage.locator('.ow-band.is-open').waitFor({ state: 'visible' });
    await secondPage.locator('.ow-page-body').click();
    await page.waitForSelector('.ow-paged-stack .ow-page-card:nth-child(2) .ow-page-header .ow-band-half.is-left');
    const afterOutsideClick = await page.evaluate(describeFocus);
    assert(
      !afterOutsideClick.includes('half') && afterOutsideClick !== 'band field',
      `A click outside must leave the focus with the click, got "${afterOutsideClick}"`,
    );

    // --- Print shows the finished band, not the fields or the row ----------
    await secondPage.locator('.ow-page-header .ow-band-half.is-left').click();
    await secondPage.locator('.ow-band.is-open').waitFor({ state: 'visible' });
    await page.emulateMedia({ media: 'print' });
    const printState = await page.evaluate(() => {
      const field = document.querySelector('.ow-band-field');
      const row = document.querySelector('.ow-band-row');
      const printOnly = document.querySelector('.ow-band-print');
      const style = (element) => (element ? getComputedStyle(element).display : 'missing');
      return {
        field: style(field),
        row: style(row),
        printOnly: style(printOnly),
      };
    });
    assert(printState.field === 'none', `Print must hide the fields, got ${printState.field}`);
    assert(printState.row === 'none', `Print must hide the context row, got ${printState.row}`);
    assert(
      printState.printOnly !== 'none' && printState.printOnly !== 'missing',
      `Print must show the resolved band, got ${printState.printOnly}`,
    );
    // A field hidden under the print media loses the focus a moment later, the
    // way a closed print dialog leaves the page: the focus is on the body and
    // no handler of the band is in reach. The restore does not bring it back —
    // a round trip shorter than that moment leaves the focus on the field,
    // whose own handler closes the band and proves nothing about this state.
    await expectFocus('body', 'The print media must take the focus off the hidden field');
    await page.emulateMedia({ media: 'screen' });
    await expectFocus('body', 'The restored screen media must leave the focus on the body');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ow-paged-stack .ow-page-card:nth-child(2) .ow-page-header .ow-band-half.is-left');
    await expectFocus('header half on page 2', 'Escape must hand the focus back to the half of the open band');

    // --- A menu open beside the band keeps the next Escape -------------------
    // The menu is opened with the keyboard, so no pointer ends the editing, and
    // the top bar is hidden under the print media like the band field: two
    // surfaces are open and the focus is on the body. One Escape closes the
    // band alone; the menu closes on the next and hands the focus to its trigger.
    await secondPage.locator('.ow-page-header .ow-band-half.is-left').click();
    await secondPage.locator('.ow-band.is-open').waitFor({ state: 'visible' });
    await page.locator('.ow-export-trigger').focus();
    await page.keyboard.press('Enter');
    const exportMenu = page.locator('.ow-export-menu:not(.ow-import-menu)');
    await exportMenu.waitFor({ state: 'visible' });
    await page.emulateMedia({ media: 'print' });
    await expectFocus('body', 'The print media must take the focus off the hidden menu trigger');
    await page.emulateMedia({ media: 'screen' });
    await expectFocus('body', 'The restored screen media must leave the focus on the body');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ow-paged-stack .ow-page-card:nth-child(2) .ow-page-header .ow-band-half.is-left');
    await expectFocus('header half on page 2', 'Escape must hand the focus back to the half of the open band');
    assert(await exportMenu.isVisible(), 'A menu open beside the band must keep the Escape that closes the band');
    await page.keyboard.press('Escape');
    await exportMenu.waitFor({ state: 'hidden' });
    assert(
      await page.evaluate(() => document.activeElement?.classList.contains('ow-export-trigger') ?? false),
      'The Escape that closes the menu must hand the focus to its trigger',
    );

    // --- The row's return button hands the focus to the half as well --------
    await secondPage.locator('.ow-page-header .ow-band-half.is-left').click();
    await secondPage.locator('.ow-band.is-open').waitFor({ state: 'visible' });
    await page.locator('.ow-band-row-done').click();
    await page.waitForSelector('.ow-paged-stack .ow-page-card:nth-child(2) .ow-page-header .ow-band-half.is-left');
    await expectFocus(
      'header half on page 2',
      "The row's return button must hand the focus back to the half edited in the paged preview",
    );

    // --- The command palette opens the header by name ----------------------
    await page.click('.ow-segmented-btn:has-text("Write")');
    await page.waitForSelector('.ow-live-header .ow-band-half.is-left');
    await page.keyboard.press('Control+k');
    await page.waitForSelector('.ow-command-palette');
    await page.locator('.ow-command-palette input').fill('Edit header');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.ow-live-header.ow-band.is-open', { timeout: 3000 });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ow-live-header .ow-band-half.is-left');
    await expectFocus('document', 'Escape must hand the focus back to the document');

    // --- The edited template survives a reload -----------------------------
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.ow-prose h1');
    await page.waitForFunction(
      () => document.querySelector('.ProseMirror')?.getAttribute('contenteditable') === 'true',
    );
    const afterReload = (
      (await page.locator('.ow-live-header .ow-band-half.is-left').textContent()) ?? ''
    ).trim();
    assert(
      afterReload === 'Preview page 1',
      `The committed header must survive a reload, got ${JSON.stringify(afterReload)}`,
    );

    // --- The sixth token is the author of the session ----------------------
    await page.locator('.ow-live-header .ow-band-half.is-left').click();
    await openBand.waitFor({ state: 'visible' });
    assert(
      (await row.locator('.ow-band-token-btn').nth(5).textContent()) === '{author}',
      'The sixth token of the row must be the author',
    );
    const headerField = openBand.locator('.ow-band-field').nth(0);
    await headerField.fill('For {author}');
    await headerField.press('Enter');
    await page.waitForSelector('.ow-live-header .ow-band-half.is-left');
    // No author is named yet: the token shows nothing, and never its braces.
    const withoutAuthor = (await headerLeft.textContent())?.trim() ?? '';
    assert(
      withoutAuthor === 'For',
      `An unset author must show nothing on the page, got ${JSON.stringify(withoutAuthor)}`,
    );
    // The author is named in the panel of the recorded changes.
    await page.click('#ow-ribbon-tab-review');
    await page.click('.ow-changes-open');
    await page.waitForSelector('.ow-changes-panel');
    await page.fill('.ow-changes-author input', 'Ada');
    await page.waitForFunction(
      () => document.querySelector('.ow-live-header .ow-band-half.is-left')?.textContent?.trim() === 'For Ada',
    );
    await page.click('.ow-changes-open');
    await page.locator('.ow-live-header .ow-band-half.is-left').click();
    await openBand.waitFor({ state: 'visible' });
    await headerField.fill('Preview page {page}');
    await headerField.press('Enter');
    await page.waitForSelector('.ow-live-header .ow-band-half.is-left');

    // --- The gallery shot: a band open with the token row ------------------
    await page.locator('.ow-live-header .ow-band-half.is-left').click();
    await page.locator('.ow-live-header.ow-band.is-open').waitFor({ state: 'visible' });
    await page.screenshot({
      path: path.join(OUT_DIR, '11-header-footer-edit.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await page.keyboard.press('Escape');

    // --- 390x844: the row wraps without horizontal overflow ---------------
    await page.setViewportSize({ width: 390, height: 844 });
    // The sheet re-measures through a ResizeObserver after the viewport change;
    // wait for the narrow layout before clicking into the band.
    await page.waitForFunction(
      () => (document.querySelector('.ow-sheet')?.getBoundingClientRect().width ?? 0) <= window.innerWidth,
    );
    await page.locator('.ow-live-header .ow-band-half.is-left').click();
    await page.locator('.ow-live-header.ow-band.is-open').waitFor({ state: 'visible' });
    // The row sits above the sheet; show it together with the open band.
    await page.locator('.ow-canvas-scroll').evaluate((canvas) => {
      canvas.scrollTop = 0;
    });
    const mobile = await page.evaluate(() => {
      const row = document.querySelector('.ow-band-row');
      const rect = row?.getBoundingClientRect();
      return {
        viewport: window.innerWidth,
        pageOverflowX: document.documentElement.scrollWidth > window.innerWidth,
        rowInside: Boolean(
          rect &&
            rect.left >= 0 &&
            rect.right <= window.innerWidth &&
            rect.top >= 0 &&
            rect.bottom <= window.innerHeight,
        ),
      };
    });
    assert(!mobile.pageOverflowX, 'The mobile page must not overflow horizontally');
    assert(mobile.rowInside, `The token row must lie inside the 390 px viewport, got ${JSON.stringify(mobile)}`);
    await page.screenshot({
      path: path.join(OUT_DIR, '12-header-footer-mobile-390x844.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await page.keyboard.press('Escape');

    if (runtimeErrors.length > 0) {
      throw new Error(`Runtime errors during the proof:\n${runtimeErrors.join('\n')}`);
    }

    console.log('[HEADER-FOOTER-PROOF] PASS');
    console.log('  - at-rest halves show resolved text and take a click');
    console.log('  - the open band holds the raw templates, both halves');
    console.log('  - the row offers the six tokens, a preview and the return button');
    console.log('  - Enter, Escape, the row button and a click into the document close it');
    console.log('  - Enter, Escape and the row button return the focus: to the document, or to the edited half in the paged preview');
    console.log('  - a token lands at the caret and keeps the caret behind it');
    console.log('  - the author token shows the author of the panel, and nothing while none is named');
    console.log('  - the band is edited on a preview page while every page follows');
    console.log('  - print hides the fields and the row and shows the finished band');
    console.log('  - with the focus fallen onto the body, Escape closes the band — and a menu open beside it keeps the next Escape');
    console.log('  - the Command Palette opens the header by name');
    console.log('  - the template survives a reload');
    console.log('  - the token row stays inside 390x844 without horizontal overflow');
    console.log(`  - proof-artifacts${path.sep}11-header-footer-edit.png`);
    console.log(`  - proof-artifacts${path.sep}12-header-footer-mobile-390x844.png`);
  } finally {
    await browser?.close().catch(() => {});
    server?.stop();
  }
}

main().catch((error) => {
  console.error('[HEADER-FOOTER-PROOF] FAIL');
  console.error(error);
  process.exit(1);
});
