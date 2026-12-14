#!/usr/bin/env node
/**
 * scripts/page-setup-import-proof.mjs — The page setup of an imported file
 *
 * Proves, in a real browser, that:
 * - an exported .odt comes back with its paper, its margins and its running
 *   header and footer; the page number of the footer is still a live field
 * - a Word file with its own header comes back with that header on the page
 * - what a file carries that OpenWrite cannot show is named in a notice
 *   instead of being dropped in silence
 * - the status bar says that the page setup was taken over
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
  if (!condition) problems.push(message);
}

/** Download one export of the document and return the bytes. */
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
  return fs.readFileSync(target);
}

/** The header and the footer as the page shows them. */
async function readBands(page) {
  return page.evaluate(() => {
    const read = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      return {
        left: node.querySelector('.ow-band-half.is-left')?.textContent?.trim() ?? '',
        right: node.querySelector('.ow-band-half.is-right')?.textContent?.trim() ?? '',
      };
    };
    return {
      header: read('.ow-live-header'),
      footer: read('.ow-live-footer'),
    };
  });
}

/**
 * A Word file that carries its own header, a paper size that OpenWrite does
 * not know and a band for the first page.
 */
async function buildWordFile(docxBytes) {
  const zip = await JSZip.loadAsync(docxBytes);

  zip.file(
    'word/header1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t xml:space="preserve">Muster GmbH</w:t></w:r><w:r><w:tab/></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve">PAGE</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:hdr>`,
  );

  // The band of the first page is a band of its own: the title page of the file.
  zip.file(
    'word/header2.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t xml:space="preserve">Titelseite GmbH</w:t></w:r></w:p></w:hdr>`,
  );

  const documentFile = zip.file('word/document.xml');
  const documentXml = await documentFile.async('string');
  const sectPr = `<w:sectPr><w:headerReference w:type="default" r:id="rId6" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><w:headerReference w:type="first" r:id="rId7" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><w:titlePg/><w:pgSz w:w="12240" w:h="20160" w:orient="portrait"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>`;
  zip.file('word/document.xml', documentXml.replace(/<w:sectPr[\s\S]*?<\/w:sectPr>/, sectPr));

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header2.xml"/></Relationships>`,
  );

  const out = await zip.generateAsync({ type: 'uint8array' });
  return out;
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
    await loadTemplate(page, 'Technical Specification');

    // A title of its own, so the header that comes back is not the default one.
    await page.fill('.ow-title-input', 'Import Proof');
    await page.waitForTimeout(300);

    // --- The OpenDocument file comes back with its page --------------------
    const odtBytes = await downloadExport(page, '.odt', 'page-setup.odt');
    const odtPath = path.join(os.tmpdir(), 'page-setup.odt');
    fs.writeFileSync(odtPath, odtBytes);

    await page.setInputFiles('.ow-topbar input[type="file"]', odtPath);
    await page.waitForTimeout(900);

    let bands = await readBands(page);
    check(
      bands.header?.left === 'Import Proof',
      `the OpenDocument import lost the header: ${JSON.stringify(bands.header)}`,
    );
    check(
      /^Page \d+ of \d+$/.test(bands.footer?.right ?? ''),
      `the OpenDocument import froze the page number: ${JSON.stringify(bands.footer)}`,
    );

    const status = (await page.textContent('.ow-status-note'))?.trim() ?? '';
    check(
      status.includes('page setup'),
      `the status bar does not mention the page setup: ${JSON.stringify(status)}`,
    );

    const noticeAfterOdt = await page.locator('.ow-import-notice').count();
    check(
      noticeAfterOdt === 0,
      'the OpenDocument import shows a notice although nothing was left out',
    );

    // --- A Word file with its own header ----------------------------------
    const docxBytes = await downloadExport(page, 'Export .docx', 'page-setup.docx');
    const wordBytes = await buildWordFile(docxBytes);
    const wordPath = path.join(os.tmpdir(), 'page-setup-word.docx');
    fs.writeFileSync(wordPath, wordBytes);

    await page.setInputFiles('.ow-topbar input[type="file"]', wordPath);
    await page.waitForTimeout(900);

    bands = await readBands(page);
    // The sheet shows the first page, so it shows the band of the first page.
    check(
      bands.header?.left === 'Titelseite GmbH',
      `the Word import lost the band of the first page: ${JSON.stringify(bands.header)}`,
    );


    const notice = page.locator('.ow-import-notice');
    await notice.waitFor({ state: 'visible', timeout: 3000 });
    const noticeText = (await notice.textContent())?.trim() ?? '';
    check(
      noticeText.includes('Left out:'),
      `the notice does not name what was left out: ${JSON.stringify(noticeText)}`,
    );
    check(
      noticeText.includes('the paper size'),
      `the notice does not name the paper size: ${JSON.stringify(noticeText)}`,
    );
    check(
      !noticeText.includes('the separate header/footer of the first page'),
      `the notice names the band of the first page although it was taken over: ${JSON.stringify(noticeText)}`,
    );

    const partialStatus = (await page.textContent('.ow-status-note'))?.trim() ?? '';
    check(
      partialStatus.includes('left out'),
      `the status bar does not say that parts were left out: ${JSON.stringify(partialStatus)}`,
    );

    // The paged preview shows the band of the first page on the first page and
    // the running band on the pages after it.
    await page.locator('.ow-prose p').nth(2).click();
    await page.keyboard.press('Control+Enter');
    await page.waitForTimeout(150);
    await page.click('.ow-segmented-btn:has-text("Paged Preview")');
    await page.waitForSelector('.ow-paged-stack .ow-page-card');
    const firstPageHead = (
      (await page
        .locator('.ow-paged-stack .ow-page-card')
        .nth(0)
        .locator('.ow-page-header .ow-band-half.is-left')
        .textContent()) ?? ''
    ).trim();
    const secondPageHead = (
      (await page
        .locator('.ow-paged-stack .ow-page-card')
        .nth(1)
        .locator('.ow-page-header .ow-band-half.is-left')
        .textContent()) ?? ''
    ).trim();
    check(
      firstPageHead === 'Titelseite GmbH',
      `the first page does not show the band of the first page: ${firstPageHead}`,
    );
    check(
      secondPageHead.startsWith('Muster GmbH'),
      `the second page does not show the running band: ${secondPageHead}`,
    );
    await page.click('.ow-segmented-btn:has-text("Write")');
    await page.waitForTimeout(200);

    await page.screenshot({
      path: path.join(OUT_DIR, '15-import-page-setup-notice-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // --- The notice opens the page setup and goes away ---------------------
    await page.click('.ow-import-open');
    await page.waitForSelector('.ow-modal', { timeout: 3000 });
    check(
      (await page.locator('.ow-import-notice').count()) === 0,
      'the notice stays on the page after the page setup was opened',
    );
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }

    if (problems.length > 0) {
      throw new Error(`Page setup import proof failed:\n - ${problems.join('\n - ')}`);
    }

    console.log('[PAGE-SETUP-IMPORT-PROOF] PASS');
    await context.close();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[PAGE-SETUP-IMPORT-PROOF] FAIL:', err.message || err);
  process.exit(1);
});
