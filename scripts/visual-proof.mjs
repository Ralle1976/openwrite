#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
  loadTemplate,
  seedLocalFlags,
  startPreviewServer,
} from './browser-harness.mjs';
import { proveTypographySelection } from './typography-proof-helpers.mjs';
import { proveTypographyControls } from './typography-proof-controls.mjs';
import { clippedSelects } from './select-fit.mjs';

const OUT_DIR = path.resolve('proof-artifacts');

/**
 * Capture one gallery screenshot with every CSS transition at its end state.
 * A transition caught in its last frame shifts colours by 1/255, which made the
 * same proof produce different bytes in roughly one run out of ten.
 */
const takeShot = (page, file) => page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });

async function main() {
  const distIndex = path.resolve('dist', 'index.html');
  if (!fs.existsSync(distIndex)) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof".');
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  let browser;
  let server;

  try {
    server = await startPreviewServer();
    const BASE_URL = server.baseUrl;
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    const runtimeErrors = collectRuntimeErrors(page);
    seedLocalFlags(page);

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await loadTemplate(page, 'Technical Specification');
    const blockingTourOnStart = await page.evaluate(() => Boolean(document.querySelector('#ow-tour-title')));
    if (blockingTourOnStart) {
      throw new Error('Tour modal blocked the document on initial startup');
    }

    // 1. Editor + Outline + Ruler + Find/Replace
    await page.click('button[title="Find & Replace (Ctrl+F / Ctrl+H)"]');
    await page.waitForSelector('.ow-find-bar');
    await page.fill('.ow-find-bar input[aria-label="Find text"]', 'client-side');
    await page.waitForTimeout(150);

    const layoutCheck = await page.evaluate(() => {
      const overflowX = document.documentElement.scrollWidth > window.innerWidth;
      const outlineRect = document.querySelector('.ow-outline-rail')?.getBoundingClientRect();
      const rulerRect = document.querySelector('.ow-ruler')?.getBoundingClientRect();
      const findRect = document.querySelector('.ow-find-bar')?.getBoundingClientRect();
      const sheetRect = document.querySelector('.ow-sheet')?.getBoundingClientRect();
      const matchCount = document.querySelectorAll('.ow-search-match').length;
      const activeMatchCount = document.querySelectorAll('.ow-search-match.is-active').length;
      const hasLiveHeader = Boolean(document.querySelector('.ow-live-header'));
      const hasLiveFooter = Boolean(document.querySelector('.ow-live-footer'));
      const hasHtmlExportBtn = Boolean(document.querySelector('button[title="Export Standalone HTML (.html)"]'));
      const hasOdtExportBtn = Boolean(document.querySelector('button[title="Export OpenDocument Text (.odt)"]'));
      return {
        overflowX,
        hasOutline: Boolean(outlineRect && outlineRect.width > 100 && outlineRect.height > 100),
        hasRuler: Boolean(rulerRect && rulerRect.width > 400 && rulerRect.height >= 18),
        hasFindBar: Boolean(findRect && findRect.width > 200 && findRect.height > 30),
        hasSheet: Boolean(sheetRect && sheetRect.width > 400 && sheetRect.height > 300),
        matchCount,
        activeMatchCount,
        hasLiveHeader,
        hasLiveFooter,
        hasHtmlExportBtn,
        hasOdtExportBtn,
      };
    });

    if (
      layoutCheck.overflowX ||
      !layoutCheck.hasOutline ||
      !layoutCheck.hasRuler ||
      !layoutCheck.hasFindBar ||
      !layoutCheck.hasSheet ||
      layoutCheck.matchCount < 1 ||
      layoutCheck.activeMatchCount !== 1 ||
      !layoutCheck.hasLiveHeader ||
      !layoutCheck.hasLiveFooter ||
      !layoutCheck.hasHtmlExportBtn ||
      !layoutCheck.hasOdtExportBtn
    ) {
      throw new Error(`Layout check failed: ${JSON.stringify(layoutCheck)}`);
    }

    const shot1 = path.join(OUT_DIR, '01-editor-outline-find.png');
    await takeShot(page, shot1);

    // 2. Template Picker Modal -> apply Technical Specification
    await page.keyboard.press('Escape');
    await page.click('button[title="New Document from Template"]');
    await page.waitForSelector('.ow-modal-templates');
    await page.click('.ow-template-card:has-text("Technical Specification")');
    await page.waitForTimeout(100);

    const shot2 = path.join(OUT_DIR, '02-template-picker-modal.png');
    await takeShot(page, shot2);

    await page.click('.ow-modal-templates button:has-text("Use Template")');
    await page.waitForSelector('.ow-prose h1:has-text("Technical Specification")');

    // 3. Page Setup Modal (from Layout Ribbon Tab) + SuiteModal Focus-Trap & Focus-Restoration
    await page.click('#ow-ribbon-tab-layout');
    const pageSetupTrigger = page.locator('button[title="Page Setup (Paper, Margins, Header & Footer)"]');
    await pageSetupTrigger.focus();
    await pageSetupTrigger.click();
    await page.waitForSelector('#ow-page-setup-title');
    await page.waitForTimeout(100);

    const focusTrapInside = await page.evaluate(() => {
      const modal = document.querySelector('.ow-modal');
      return Boolean(modal && modal.contains(document.activeElement));
    });
    if (!focusTrapInside) {
      throw new Error('SuiteModal initial focus is not inside .ow-modal');
    }

    await page.keyboard.press('Shift+Tab');
    const wrappedToLast = await page.evaluate(() => {
      const modal = document.querySelector('.ow-modal');
      return Boolean(modal && modal.contains(document.activeElement) && document.activeElement?.textContent?.trim() === 'Done');
    });
    if (!wrappedToLast) {
      throw new Error('SuiteModal Shift+Tab focus-trap did not wrap to last focusable element (Done)');
    }

    await page.keyboard.press('Tab');
    const wrappedToFirst = await page.evaluate(() => {
      const modal = document.querySelector('.ow-modal');
      return Boolean(modal && modal.contains(document.activeElement) && document.activeElement?.getAttribute('aria-label') === 'Close Page Setup');
    });
    if (!wrappedToFirst) {
      throw new Error('SuiteModal Tab focus-trap did not wrap to first focusable element');
    }

    const shot3 = path.join(OUT_DIR, '03-page-setup-modal.png');
    await takeShot(page, shot3);

    await page.keyboard.press('Escape');
    await page.waitForSelector('#ow-page-setup-title', { state: 'detached' });
    const focusRestored = await page.evaluate(
      () => document.activeElement?.getAttribute('title') === 'Page Setup (Paper, Margins, Header & Footer)',
    );
    if (!focusRestored) {
      throw new Error('SuiteModal did not restore focus to trigger element on Escape');
    }

    // 4. Sync outline to top, and switch to Paged Preview
    await page.click('.ow-outline-item >> nth=0');
    await page.click('.ow-segmented-btn:has-text("Paged Preview")');
    await page.waitForSelector('.ow-paged-stack');

    // The app scrolls the active section into view with a smooth animation. The screenshot
    // has to wait for it, otherwise it catches the page between two positions.
    const scrollSettled = () =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            const scroller = document.querySelector('.ow-canvas-scroll');
            let last = scroller.scrollTop;
            let stillFrames = 0;
            const tick = () => {
              stillFrames = scroller.scrollTop === last ? stillFrames + 1 : 0;
              last = scroller.scrollTop;
              if (stillFrames >= 6) resolve(true);
              else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }),
      );
    await scrollSettled();

    // Scroll to the page boundary so the screenshot shows page 1's footer and
    // page 2's running header together — a magic scrollTop would prove nothing.
    await page.evaluate(() => {
      const scroller = document.querySelector('.ow-canvas-scroll');
      const secondCard = document.querySelectorAll('.ow-page-card')[1];
      if (!scroller || !secondCard) return;
      const cardRect = secondCard.getBoundingClientRect();
      const scrollerRect = scroller.getBoundingClientRect();
      scroller.scrollTop += cardRect.top - scrollerRect.top - 180;
    });
    await scrollSettled();
    await page.waitForTimeout(150);

    const pagedCheck = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.ow-page-card'));
      const inViewport = (el) => {
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= window.innerHeight;
      };
      return {
        cardCount: cards.length,
        distinctTops: new Set(cards.map((c) => Math.round(c.getBoundingClientRect().top))).size,
        firstFooterVisible: inViewport(cards[0]?.querySelector('.ow-page-footer')),
        secondHeaderVisible: inViewport(cards[1]?.querySelector('.ow-page-header')),
      };
    });

    if (
      pagedCheck.cardCount < 2 ||
      pagedCheck.distinctTops < 2 ||
      !pagedCheck.firstFooterVisible ||
      !pagedCheck.secondHeaderVisible
    ) {
      throw new Error(`Paged preview check failed: ${JSON.stringify(pagedCheck)}`);
    }

    const shot4 = path.join(OUT_DIR, '04-paged-preview.png');
    await takeShot(page, shot4);

    // 5. Command Palette (Ctrl+K) keyboard filter + execution proof
    await page.click('.ow-segmented-btn:has-text("Write")');
    await page.keyboard.press('Control+k');
    await page.waitForSelector('.ow-command-palette');
    await page.fill('.ow-palette-input', 'export');
    await page.waitForTimeout(100);

    const paletteCount = await page.locator('.ow-palette-item').count();
    if (paletteCount < 5) {
      throw new Error(`Expected at least 5 export commands in Command Palette, got ${paletteCount}`);
    }

    const shot5Palette = path.join(OUT_DIR, '06-command-palette.png');
    await takeShot(page, shot5Palette);

    // Execute Page Setup via Command Palette keyboard navigation (filter -> ArrowDown -> Enter)
    await page.fill('.ow-palette-input', 'page setup');
    await page.waitForTimeout(80);
    await page.keyboard.press('Enter');
    await page.waitForSelector('#ow-page-setup-title');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#ow-page-setup-title', { state: 'detached' });

    // 6. Typography bar (Home Ribbon Tab): font, size, colours, alignment and line spacing
    await page.click('#ow-ribbon-tab-home');
    await page.click('.ow-prose p >> nth=1', { clickCount: 2 });
    await page.selectOption('#ow-font-family', 'Georgia');
    await page.selectOption('#ow-font-size', '24');
    await page.fill('#ow-text-color', '#c0392b');
    await page.fill('#ow-highlight-color', '#ffd166');
    await page.click('button[title="Align centre"]');
    await page.selectOption('#ow-line-height', '1.5');
    await page.waitForTimeout(150);

    const typographyCheck = await page.evaluate(() => {
      const bar = document.querySelector('.ow-typography-bar');
      const styled = document.querySelector('.ow-prose span[style*="font-size"]');
      const paragraph = styled?.closest('p');
      // The browser rewrites the inline style ('Georgia' -> Georgia, hex -> rgb),
      // so the rendered result is checked instead of the attribute text.
      const run = styled ? getComputedStyle(styled) : null;
      const block = paragraph ? getComputedStyle(paragraph) : null;
      const lineRatio = block
        ? Number.parseFloat(block.lineHeight) / Number.parseFloat(block.fontSize)
        : 0;
      return {
        hasBar: Boolean(bar),
        fontFamily: Boolean(run?.fontFamily.includes('Georgia')),
        fontSize: run?.fontSize === '32px',
        color: run?.color === 'rgb(192, 57, 43)',
        highlight: run?.backgroundColor === 'rgb(255, 209, 102)',
        align: block?.textAlign === 'center',
        lineHeight: Math.abs(lineRatio - 1.5) < 0.01,
      };
    });

    if (
      !typographyCheck.hasBar ||
      !typographyCheck.fontFamily ||
      !typographyCheck.fontSize ||
      !typographyCheck.color ||
      !typographyCheck.highlight ||
      !typographyCheck.align ||
      !typographyCheck.lineHeight
    ) {
      throw new Error(`Typography check failed: ${JSON.stringify(typographyCheck)}`);
    }

    const shotTypography = path.join(OUT_DIR, '09-typography-bar.png');
    await takeShot(page, shotTypography);

    // The bar reads and changes the whole selection and leaves untouched what
    // was not picked: mixed selections, per-property reset, caret, foreign values.
    const styledWord = await page.evaluate(
      () => document.querySelector('.ow-prose span[style*="font-size"]')?.textContent ?? '',
    );
    await proveTypographySelection(page, styledWord);

    // 7. Mobile viewport check (390x844)
    await page.click('#ow-ribbon-tab-review');
    await page.click('button[title="Toggle Margin Notes"]');
    await page.click('#ow-ribbon-tab-home');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForSelector('.ow-prose h1');
    await page.evaluate(() => {
      const scroller = document.querySelector('.ow-canvas-scroll');
      if (scroller) scroller.scrollTop = 0;
    });
    await page.waitForTimeout(150);

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    if (mobileOverflow) {
      throw new Error('Mobile layout check failed: horizontal overflow detected at 390x844');
    }

    // The typography bar wraps on narrow screens, so no control may sit outside the viewport.
    const clippedControls = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll('.ow-typography-bar select, .ow-typography-bar button, .ow-typography-bar input'),
      )
        .filter((control) => {
          const rect = control.getBoundingClientRect();
          return rect.width > 0 && (rect.right > window.innerWidth || rect.left < 0);
        })
        .map((control) => control.id || control.title),
    );
    if (clippedControls.length > 0) {
      throw new Error(`Mobile typography bar check failed, controls outside the viewport: ${clippedControls.join(', ')}`);
    }
    // A select narrower than its widest option cuts its value ("Standard" in
    // the size list); the overflow check cannot see that on a native select.
    const cutSelects = await clippedSelects(page, '.ow-typography-select', 3);
    if (cutSelects.length > 0) {
      throw new Error(`Mobile typography bar check failed, select values cut off: ${JSON.stringify(cutSelects)}`);
    }

    const shot5 = path.join(OUT_DIR, '05-mobile-editor.png');
    await takeShot(page, shot5);

    // Wider than the phone breakpoint (768 px) but narrower than the one-row
    // bar (about 845 px in German): the bar must wrap here too instead of
    // scrolling sideways, so no control hides beyond the viewport.
    await page.setViewportSize({ width: 800, height: 800 });
    await page.click('.ow-locale-btn:has-text("DE")');
    await page.waitForFunction(() => document.documentElement.lang === 'de');
    const tabletBar = await page.evaluate(() => {
      const bar = document.querySelector('.ow-typography-bar');
      const outside = Array.from(bar.querySelectorAll('select, button, input'))
        .filter((control) => {
          const rect = control.getBoundingClientRect();
          return rect.width > 0 && (rect.right > window.innerWidth || rect.left < 0);
        })
        .map((control) => control.id || control.title);
      return { outside, rows: Math.round(bar.getBoundingClientRect().height) };
    });
    if (tabletBar.outside.length > 0) {
      throw new Error(`Tablet typography bar check failed, controls outside the viewport: ${tabletBar.outside.join(', ')}`);
    }

    // What the bar does runs last, on a wide English page like the one a buyer sees first.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.click('.ow-locale-btn:has-text("EN")');
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    await proveTypographyControls(page);

    if (runtimeErrors.length > 0) {
      throw new Error(`Runtime errors observed:\n${runtimeErrors.join('\n')}`);
    }

    console.log('[VISUAL-PROOF] PASS');
    console.log('  - typography selection proof: mixed selection, per-property reset, caret, foreign values');
    console.log('  - typography controls proof: focus, live colour, mixed colour, headings, refusal in code, print');
    console.log(`  - ${path.relative(process.cwd(), shot1)}`);
    console.log(`  - ${path.relative(process.cwd(), shot2)}`);
    console.log(`  - ${path.relative(process.cwd(), shot3)}`);
    console.log(`  - ${path.relative(process.cwd(), shot4)}`);
    console.log(`  - ${path.relative(process.cwd(), shot5)}`);
    console.log(`  - ${path.relative(process.cwd(), shot5Palette)}`);
    console.log(`  - ${path.relative(process.cwd(), shotTypography)}`);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[VISUAL-PROOF] FAIL:', err);
  process.exit(1);
});
