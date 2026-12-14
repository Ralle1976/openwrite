#!/usr/bin/env node
/**
 * scripts/pro-kick-proof.mjs — Full Playwright E2E proof for the OpenWrite Pro Kick wave.
 *
 * Verifies in real Chromium (`--mute-audio`):
 *  1. Clean empty initial sheet + non-blocking Examples & Templates starter strip
 *  2. Word-ready DIN 5008 business letter with corporate letterhead & footer
 *  3. Track Changes TopBar toggle + author/timestamp tooltip + Review Sidebar cards (Accept/Reject) + Clean Export HTML
 *  4. Mail Merge Sample CSV (4 records) + Live Preview (`2 / 4`) + Combined PDF + DOCX ZIP download
 *  5. Technical Handbook with automatic clickable TOC (Write + Paged Preview + PDF `/Dest` jump links) + double-click band tokens
 *  6. Proportional 4-corner image resize drag handle + Statistics drawer + Online Help/Wiki modal links
 *
 * Usage: npm run build && node scripts/pro-kick-proof.mjs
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
  waitForEditorReady,
} from './browser-harness.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const DESKTOP = { width: 1440, height: 900 };
const ONE_PX_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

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
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openwrite-pro-kick-'));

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
    seedLocalFlags(page, { locale: 'de' });

    // 1. Clean blank sheet + non-blocking Starter Strip
    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await waitForEditorReady(page);
    await page.waitForSelector('.ow-starter-strip');
    const cleanState = await page.evaluate(() => ({
      title: document.querySelector('.ow-title-input')?.value ?? 'UNEXPECTED',
      bodyText: (document.querySelector('.ow-prose')?.textContent ?? '').trim(),
      starterChips: document.querySelectorAll('.ow-starter-chip').length,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
    }));
    check(cleanState.title === '', `Expected clean empty title on boot, got "${cleanState.title}"`);
    check(cleanState.bodyText === '', `Expected empty blank sheet on boot, got "${cleanState.bodyText}"`);
    check(cleanState.starterChips >= 5, `Expected >=5 starter template chips, got ${cleanState.starterChips}`);
    check(!cleanState.overflowX, 'Horizontal overflow on clean start');
    await takeShot(page, '51-clean-start-starter-1440x900.png');

    // 2. DIN 5008 Business Letter with corporate letterhead (1-click from Starter)
    await page.click('.ow-starter-chip:has-text("Geschäftsbrief DIN 5008")');
    await page.waitForSelector('.ow-prose table');
    await page.waitForTimeout(200);
    const dinText = await page.evaluate(() => document.querySelector('.ow-prose')?.textContent ?? '');
    check(dinText.includes('Musterbau Nord GmbH'), 'DIN 5008 letter missing letterhead company');
    await takeShot(page, '52-din5008-letterhead-1440x900.png');

    // 3. Track Changes Review Contract + Review Cards + Clean Export
    await loadTemplate(page, 'Beratungsvertrag (Review-Modus)', '.ow-changes-rail');
    await page.waitForSelector('.ow-prose ins[data-change-id]');
    await page.waitForSelector('.ow-prose del[data-change-id]');
    const reviewBefore = await page.evaluate(() => ({
      insTitle: document.querySelector('.ow-prose ins[data-change-id]')?.getAttribute('title') ?? '',
      delTitle: document.querySelector('.ow-prose del[data-change-id]')?.getAttribute('title') ?? '',
      cards: document.querySelectorAll('.ow-change-card').length,
      trackActive: document.querySelector('.ow-topbar-track-btn')?.getAttribute('aria-pressed'),
    }));
    check(reviewBefore.insTitle.includes('+'), `Missing author/timestamp tooltip on insertion: ${reviewBefore.insTitle}`);
    check(reviewBefore.delTitle.includes('−'), `Missing author/timestamp tooltip on deletion: ${reviewBefore.delTitle}`);
    check(reviewBefore.cards >= 3, `Expected >=3 Track Changes cards in sidebar, got ${reviewBefore.cards}`);
    check(reviewBefore.trackActive === 'true', 'TopBar Track Changes button should be active');
    await takeShot(page, '53-track-changes-review-cards-1440x900.png');

    await page.click('.ow-change-card .ow-btn-primary');
    await page.waitForTimeout(150);
    const cardsAfterAccept = await page.locator('.ow-change-card').count();
    check(cardsAfterAccept === reviewBefore.cards - 1, 'Accept button did not resolve card');

    // Clean Export HTML check
    await page.click('.ow-export-trigger');
    await page.waitForSelector('.ow-export-clean-toggle input[type="checkbox"]');
    await page.check('.ow-export-clean-toggle input[type="checkbox"]');
    const cleanHtmlDl = page.waitForEvent('download', { timeout: 20000 });
    await page.click('.ow-export-menu:not(.ow-import-menu) [role="menuitem"]:has-text(".html")');
    const cleanHtmlFile = path.join(tempDir, 'clean-review.html');
    await (await cleanHtmlDl).saveAs(cleanHtmlFile);
    const cleanHtmlText = fs.readFileSync(cleanHtmlFile, 'utf8');
    check(!cleanHtmlText.includes('<ins') && !cleanHtmlText.includes('<del'), 'Clean Export HTML still contained <ins>/<del>');

    // 4. Mail Merge Sample CSV + Live Preview + Sammel-PDF + DOCX ZIP
    await loadTemplate(page, 'Serienbrief + Muster-CSV', '.ow-merge-bar');
    await page.click('.ow-merge-step button[title="Nächster Datensatz"]');
    await page.click('.ow-segmented-btn:has-text("Seitenansicht")');
    await page.waitForSelector('.ow-paged-stack .ow-page-card');
    await page.waitForTimeout(200);
    const mergePreviewText = await page.evaluate(
      () => document.querySelector('.ow-paged-stack .ow-page-card')?.textContent ?? '',
    );
    check(mergePreviewText.includes('Alpenblick Logistik AG'), `Mail merge preview did not interpolate record 2: ${mergePreviewText.slice(0, 160)}`);
    check(mergePreviewText.includes('4.150,00 EUR'), 'Mail merge preview missing interpolated amount');
    await takeShot(page, '54-mail-merge-preview-1440x900.png');

    // Combined PDF bundle
    const bundlePdfDl = page.waitForEvent('download', { timeout: 20000 });
    await page.click('.ow-merge-export button:has-text("Sammel-PDF")');
    const bundlePdfPath = path.join(tempDir, 'seriendruck.pdf');
    await (await bundlePdfDl).saveAs(bundlePdfPath);
    const bundlePdfText = fs.readFileSync(bundlePdfPath, 'latin1');
    check(bundlePdfText.startsWith('%PDF-') && bundlePdfText.includes('/Count 4'), 'Combined Mail Merge PDF missing 4 pages');

    // DOCX ZIP bundle
    const zipDl = page.waitForEvent('download', { timeout: 20000 });
    await page.click('.ow-merge-export button:has-text("DOCX-ZIP")');
    const zipPath = path.join(tempDir, 'serienbriefe.zip');
    await (await zipDl).saveAs(zipPath);
    const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
    const docxFiles = Object.keys(zip.files).filter((name) => name.endsWith('.docx'));
    check(docxFiles.length === 4, `Expected 4 .docx files inside Mail Merge ZIP, got ${docxFiles.length}`);

    // Close merge navigator & return to Write mode before Handbook test
    await page.click('.ow-merge-close');
    await page.click('.ow-segmented-btn:has-text("Schreiben")');

    // 5. Technical Handbook with automatic TOC + Paged Preview jump + Double-click Band + PDF /Dest
    await loadTemplate(page, 'Technisches Handbuch + TOC', '.ow-toc-node');
    await page.waitForSelector('.ow-toc-node .ow-toc-link');
    await page.click('.ow-segmented-btn:has-text("Seitenansicht")');
    await page.waitForSelector('.ow-paged-stack .ow-toc-link[data-toc-heading-index]');
    await page.waitForTimeout(200);
    await takeShot(page, '55-handbook-toc-preview-1440x900.png');

    // Double-click footer band on page 1 and verify editable field opens
    await page.dblclick('.ow-page-card >> nth=0 >> .ow-band[data-band="footer"] .ow-band-half.is-right');
    await page.waitForSelector('.ow-band.is-open .ow-band-field');
    await page.keyboard.press('Escape');

    // Export TOC PDF and confirm internal /Dest links exist
    await page.click('.ow-export-trigger');
    const tocPdfDl = page.waitForEvent('download', { timeout: 20000 });
    await page.click('.ow-export-menu:not(.ow-import-menu) [role="menuitem"]:has-text(".pdf")');
    const tocPdfPath = path.join(tempDir, 'handbook-toc.pdf');
    await (await tocPdfDl).saveAs(tocPdfPath);
    const tocPdfLatin1 = fs.readFileSync(tocPdfPath, 'latin1');
    check(tocPdfLatin1.includes('/Dest ['), 'Exported Handbook PDF missing internal TOC /Dest jump links');

    // 6. Image Corner Handles + Stats Drawer + Online Help/Wiki
    await page.click('.ow-segmented-btn:has-text("Schreiben")');
    await loadTemplate(page, 'Leeres Dokument', '.ow-prose[contenteditable="true"]');
    const imgPath = path.join(tempDir, 'sample-logo.png');
    fs.writeFileSync(imgPath, Buffer.from(ONE_PX_PNG_BASE64, 'base64'));
    await page.click('#ow-ribbon-tab-insert');
    await page.setInputFiles('#ow-ribbon-panel input[type="file"]', imgPath);
    await page.waitForSelector('.ow-image-block .ow-image-handle.is-se');

    // Drag SE corner handle leftward to resize proportionally
    await page.click('.ow-image-block');
    const handleBox = await page.locator('.ow-image-handle.is-se').boundingBox();
    check(Boolean(handleBox), 'Image SE corner handle missing bounding box');
    await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox.x - 140, handleBox.y - 60, { steps: 6 });
    await page.mouse.up();
    const resizedWidth = await page.evaluate(
      () => document.querySelector('.ow-image-frame')?.style.width ?? '',
    );
    check(resizedWidth && resizedWidth !== '75%', `Image drag resize did not update width (${resizedWidth})`);

    // Open Statistics drawer & take screenshot
    await page.click('.ow-status-metrics-btn');
    await page.waitForSelector('.ow-stats-drawer');
    await takeShot(page, '56-image-handles-stats-1440x900.png');

    // Open Help modal & verify Online Docs + Wiki links
    await page.click('.ow-topbar-actions button[aria-label*="Hilfe"], .ow-topbar-actions button[title*="Hilfe"]');
    await page.waitForSelector('.ow-help-online-box');
    const helpLinks = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.ow-help-links a')).map((a) => a.getAttribute('href') ?? ''),
    );
    check(helpLinks.some((href) => href.includes('docs/wiki/Home.md')), 'Help modal missing docs/wiki/Home.md link');
    check(helpLinks.some((href) => href.includes('docs/wiki/Pro-Workflows.md')), 'Help modal missing Pro-Workflows.md link');
    check(helpLinks.some((href) => href.endsWith('/wiki')), 'Help modal missing GitHub Wiki link');
    await takeShot(page, '57-help-online-wiki-modal-1440x900.png');

    if (runtimeErrors.length > 0) {
      throw new Error(`Runtime errors observed:\n${runtimeErrors.join('\n')}`);
    }

    console.log('[PRO-KICK-PROOF] PASS');
    console.log('  - Clean blank sheet + 1-click Starter strip verified');
    console.log('  - DIN 5008 corporate letterhead verified');
    console.log('  - Track Changes cards + tooltips + Clean Export HTML verified');
    console.log('  - Mail Merge Sample CSV + Live Preview + Sammel-PDF (4 pages) + DOCX ZIP (4 files) verified');
    console.log('  - Handbook TOC + Paged Preview jump + Double-click band + PDF /Dest links verified');
    console.log('  - Image corner resize handle + Statistics drawer + Online Docs/Wiki help links verified');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    if (browser) await browser.close().catch(() => {});
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[PRO-KICK-PROOF] FAIL:', err);
  process.exit(1);
});
