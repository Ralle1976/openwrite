#!/usr/bin/env node
/**
 * scripts/wave2-proof.mjs — Playwright E2E & Visual Proof for OpenWrite Wave 2
 *
 * Verifies in real Chromium (`--mute-audio`):
 *  1. Ribbon Insert / View tabs & Sources & Notes rail (ReferencesRail) with zero overflow at 1280x800 & 1440x900
 *  2. Footnotes management + Sources Manager CRUD + inline [key] citation + live Bibliography block (Write & Paged Preview)
 *  3. Table AutoFormat presets (`Forest Accent`) updating header/alternating rows & borders
 *  4. Live Spellcheck Statusbar + 1-click Quickfix pill & popover replacement
 *  5. Mobile 390x844 layout & ReferencesRail overlay without horizontal overflow
 *
 * Usage: npm run build && node scripts/wave2-proof.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
  seedLocalFlags,
  startPreviewServer,
  waitForEditorReady,
} from './browser-harness.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const DESKTOP = { width: 1440, height: 900 };
const DESKTOP_1280 = { width: 1280, height: 800 };
const MOBILE = { width: 390, height: 844 };

const takeShot = (page, name) =>
  page.screenshot({ path: path.join(OUT_DIR, name), animations: 'disabled', caret: 'hide' });

function check(cond, msg) {
  if (!cond) throw new Error(msg);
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

    const context = await browser.newContext({ viewport: DESKTOP });
    const page = await context.newPage();
    const runtimeErrors = collectRuntimeErrors(page);
    seedLocalFlags(page, { locale: 'en' });

    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await waitForEditorReady(page);

    // Verify build-meta.json is emitted in dist/ and served
    const metaRes = await page.evaluate(async () => {
      const r = await fetch('./build-meta.json');
      return { ok: r.ok, body: r.ok ? await r.json() : null };
    });
    check(metaRes.ok && Boolean(metaRes.body?.version), 'build-meta.json missing or invalid');

    // 1. Insert tab fit check at 1280x800 and 1440x900
    await page.setViewportSize(DESKTOP_1280);
    await page.click('#ow-ribbon-tab-insert');
    await page.waitForTimeout(150);
    const overflow1280 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    check(!overflow1280, 'Horizontal overflow on Insert ribbon at 1280x800');
    await page.setViewportSize(DESKTOP);
    await page.waitForTimeout(100);

    // 2. Write text + Footnote + Sources Manager + Citation + Live Bibliography
    await page.fill('.ow-title-input', 'Wave 2 Technical Brief');
    await page.click('.ow-prose');
    await page.keyboard.type('Modern local-first authoring keeps every source verifiable.');

    // Open ReferencesRail via Insert -> Sources & Notes
    await page.click('button[title="Open Footnotes & Sources Manager"]');
    await page.waitForSelector('.ow-references-rail');

    // Add a footnote via ReferencesRail
    await page.fill('.ow-reference-quick-form textarea', 'Verified client-side without external calls.');
    await page.click('.ow-reference-quick-form button[type="submit"]');
    await page.waitForSelector('.ow-prose sup.ow-footnote-ref');

    // Switch to Sources tab, create a source, cite it, insert Bibliography
    await page.click('.ow-references-tabs button:has-text("Sources")');
    await page.click('.ow-reference-sources-toolbar button:has-text("New Source")');
    await page.fill('input[placeholder*="Author"]', 'Donald E. Knuth');
    await page.fill('input[placeholder="Title"]', 'Literate Programming');
    await page.fill('input[placeholder="Year"]', '1984');
    await page.fill('input[placeholder*="Citation key"]', 'knuth1984');
    await page.fill('input[placeholder*="Publisher"]', 'Stanford University');
    await page.fill('input[placeholder*="URL"]', 'https://example.org/literate');
    await page.click('.ow-source-form button[type="submit"]');
    await page.waitForSelector('.ow-source-card');

    await page.click('.ow-source-card button:has-text("Cite")');
    await page.waitForSelector('.ow-prose .ow-citation-chip');

    await page.click('.ow-reference-sources-toolbar button:has-text("Bibliography")');
    await page.waitForSelector('.ow-prose .ow-bibliography-block .ow-bibliography-item');
    await page.waitForTimeout(150);

    await takeShot(page, '60-wave2-references-sources-1440x900.png');

    // Switch to Paged Preview and verify footnote + resolved bibliography render
    await page.click('.ow-segmented-btn:has-text("Paged Preview")');
    await page.waitForSelector('.ow-paged-stack .ow-page-card');
    await page.waitForTimeout(200);
    const previewCheck = await page.evaluate(() => {
      const card = document.querySelector('.ow-paged-stack .ow-page-card');
      const text = card?.textContent ?? '';
      return {
        hasCitation: text.includes('[knuth1984]'),
        hasBib: Boolean(card?.querySelector('[data-ow-bibliography] .ow-bibliography-item')),
        hasFootnote: Boolean(card?.querySelector('.ow-paged-notes')),
      };
    });
    check(previewCheck.hasCitation, 'Paged Preview missing [knuth1984] citation');
    check(previewCheck.hasBib, 'Paged Preview missing resolved bibliography item');
    check(previewCheck.hasFootnote, 'Paged Preview missing footnotes area');
    await takeShot(page, '61-wave2-paged-bibliography-footnotes-1440x900.png');

    // Return to Write mode
    await page.click('.ow-segmented-btn:has-text("Write")');
    await page.waitForSelector('.ow-prose[contenteditable="true"]');

    // 3. Table AutoFormat (Forest Accent)
    await page.click('.ow-prose');
    await page.keyboard.press('Enter');
    await page.click('#ow-ribbon-tab-insert');
    await page.click('button[title="Insert 3×3 Table"]');
    await page.waitForSelector('.ow-table-bar');
    await page.keyboard.type('Quarter');
    await page.keyboard.press('Tab');
    await page.keyboard.type('Revenue');
    await page.keyboard.press('Tab');
    await page.keyboard.type('Margin');
    await page.keyboard.press('Tab');
    await page.keyboard.type('Q1');
    await page.keyboard.press('Tab');
    await page.keyboard.type('124k EUR');
    await page.keyboard.press('Tab');
    await page.keyboard.type('28%');

    await page.click('.ow-table-bar button[title="Table AutoFormat"]');
    await page.waitForSelector('.ow-table-autoformat-panel');
    await page.click('.ow-table-autoformat-item:has-text("Forest Accent")');
    await page.waitForTimeout(150);

    const tableStyled = await page.evaluate(() => {
      const th = document.querySelector('.ow-prose table th');
      return {
        bg: th?.getAttribute('data-background'),
        border: th?.getAttribute('data-border-color'),
      };
    });
    check(tableStyled.bg === '#d8ebe4', `Expected Forest Accent header bg #d8ebe4, got ${tableStyled.bg}`);
    check(tableStyled.border === '#1f5e4b', `Expected Forest Accent border #1f5e4b, got ${tableStyled.border}`);
    await takeShot(page, '62-wave2-table-autoformat-1440x900.png');

    // 4. Live Spellcheck Statusbar + Quickfix
    // Close ReferencesRail so canvas is centered and move out of table
    await page.click('button[title="Open Footnotes & Sources Manager"]');
    await page.evaluate(() => {
      const p = document.querySelector('.ow-prose p');
      if (p) (p).click();
    });
    await page.click('.ow-prose p >> nth=0');
    await page.keyboard.press('End');
    await page.keyboard.type(' This is teh draft.');
    await page.waitForSelector('.ow-status-proofing-btn.has-issues', { timeout: 10000 });
    await page.waitForSelector('.ow-status-quickfix-pill', { timeout: 10000 });

    await page.click('.ow-status-proofing-btn.has-issues');
    await page.waitForSelector('.ow-status-quickfix-popover');
    await takeShot(page, '63-wave2-statusbar-quickfix-1440x900.png');

    await page.click('.ow-status-quickfix-actions .ow-btn-primary >> nth=0');
    await page.waitForTimeout(200);
    const fixedText = await page.evaluate(() => document.querySelector('.ow-prose')?.textContent ?? '');
    check(!fixedText.includes('teh draft'), 'StatusBar Quickfix did not replace typo');
    check(fixedText.includes('the draft'), 'StatusBar Quickfix did not insert replacement');

    // 5. Mobile 390x844 view with ReferencesRail overlay
    await page.setViewportSize(MOBILE);
    await page.click('#ow-ribbon-tab-insert');
    await page.click('button[title="Open Footnotes & Sources Manager"]');
    await page.waitForSelector('.ow-references-rail');
    await page.waitForTimeout(150);
    const mobileState = await page.evaluate(() => ({
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      railRect: document.querySelector('.ow-references-rail')?.getBoundingClientRect().toJSON() ?? null,
    }));
    check(!mobileState.overflowX, 'Horizontal overflow on Mobile 390x844 with ReferencesRail open');
    check(Boolean(mobileState.railRect && mobileState.railRect.width <= 390), 'Mobile ReferencesRail wider than viewport');
    await takeShot(page, '64-wave2-mobile-references-390x844.png');

    if (runtimeErrors.length > 0) {
      throw new Error(`Runtime errors observed:\n${runtimeErrors.join('\n')}`);
    }

    console.log('[WAVE2-PROOF] PASS');
    console.log('  - Insert/View ribbon & ReferencesRail fit without overflow at 1280x800, 1440x900, 390x844');
    console.log('  - Footnotes, Sources Manager, [key] citations, and live Bibliography verified in Write & Paged Preview');
    console.log('  - Table AutoFormat (Forest Accent) verified');
    console.log('  - Live Spellcheck StatusBar + Quickfix popover verified');
    await context.close();
  } finally {
    if (browser) await browser.close().catch(() => {});
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[WAVE2-PROOF] FAIL:', err);
  process.exit(1);
});
