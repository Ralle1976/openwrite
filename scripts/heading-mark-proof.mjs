#!/usr/bin/env node
/**
 * scripts/heading-mark-proof.mjs — a heading carries the break as a change.
 *
 * Proves, in a real browser, that a heading mark survives the Word import
 * with the style it names: the reviewed file keeps its heading, the panel
 * lists the break like any other change, and accepting the change folds the
 * paragraph behind the heading into it — the heading keeps what it is.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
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
  if (!condition) problems.push(message);
}

/**
 * A minimal Word file the way Word writes a reviewed heading: the break
 * behind the heading is a tracked deletion in the run properties of the
 * paragraph mark, and the heading keeps its style beside it.
 */
function headingMarkDocx() {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '</Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>',
  );
  zip.file(
    'word/document.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:body>' +
      '<w:p>' +
      '<w:pPr>' +
      '<w:pStyle w:val="Heading1"/>' +
      '<w:rPr><w:del w:id="1" w:author="Ada" w:date="2026-12-07T10:00:00.000Z"/></w:rPr>' +
      '</w:pPr>' +
      '<w:r><w:t>Title</w:t></w:r>' +
      '</w:p>' +
      '<w:p><w:r><w:t>Body</w:t></w:r></w:p>' +
      '</w:body>' +
      '</w:document>',
  );
  return zip.generateAsync({ type: 'nodebuffer' });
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
    seedLocalFlags(page);
    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ow-title-input');
    await page.waitForTimeout(400);

    // The reviewed file comes in: a heading whose break is a tracked
    // deletion, and the paragraph behind it.
    const docxPath = path.join(os.tmpdir(), 'openwrite-heading-mark.docx');
    fs.writeFileSync(docxPath, await headingMarkDocx());
    await page.setInputFiles('input[type="file"]', docxPath);
    await page.waitForSelector('.ow-prose h1', { timeout: 15000 });
    await page.waitForTimeout(400);

    // The heading stays the heading its style names, and the mark rides on
    // it — the style did not take the mark over, the mark did not take the
    // style over.
    const imported = await page.evaluate(() => ({
      markedHeadings: document.querySelectorAll('.ow-prose h1[data-mark-kind="deletion"]').length,
      headings: document.querySelectorAll('.ow-prose h1').length,
      headingText: document.querySelector('.ow-prose h1')?.textContent ?? '',
      paragraphs: document.querySelectorAll('.ow-prose p').length,
      paragraphText: document.querySelector('.ow-prose p')?.textContent ?? '',
    }));
    check(imported.markedHeadings === 1, 'the imported heading lost the mark of its break');
    check(imported.headingText === 'Title', 'the imported heading lost its text');
    check(imported.paragraphText === 'Body', 'the paragraph behind the heading is gone or changed');

    // The panel lists the break of the heading like any other change.
    await page.click('#ow-ribbon-tab-review');
    await page.click('.ow-changes-open');
    await page.waitForSelector('.ow-changes-panel');
    const breakRow = page.locator('.ow-change', { hasText: 'Paragraph break' });
    check((await breakRow.count()) === 1, 'the panel does not list the break of the heading');
    await page.screenshot({
      path: path.join(OUT_DIR, '30-heading-mark-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // Accepting the change folds the paragraph into the heading, which keeps
    // what it is; the mark dies with the resolution.
    await breakRow.locator('.ow-change-actions button >> nth=0').click();
    await page.waitForTimeout(400);
    const resolved = await page.evaluate(() => ({
      marks: document.querySelectorAll('.ow-prose [data-mark-kind]').length,
      headingText: document.querySelector('.ow-prose h1')?.textContent ?? '',
      paragraphs: document.querySelectorAll('.ow-prose p').length,
    }));
    check(resolved.marks === 0, 'the accepted heading mark is still marked');
    check(resolved.headingText === 'TitleBody', 'the paragraph did not fold into the heading');
    check(resolved.paragraphs === 0, 'the folded paragraph is still there');

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }
    if (problems.length > 0) {
      throw new Error(`Heading mark proof failed:\n - ${problems.join('\n - ')}`);
    }
    console.log('[HEADING-MARK-PROOF] PASS');
    await context.close();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((error) => {
  console.error('[HEADING-MARK-PROOF] FAIL:', error.message || error);
  process.exit(1);
});
