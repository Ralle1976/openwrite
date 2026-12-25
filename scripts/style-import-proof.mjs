#!/usr/bin/env node
/**
 * scripts/style-import-proof.mjs — The named styles of a Word file
 *
 * Proves, in a real browser, that:
 * - a heading style the file names in its own language (a German Word file's
 *   "berschrift 1") imports as a heading, its outline level giving mammoth
 *   the structure it would otherwise miss
 * - the typography the styles carry lands in the paragraphs: the heading in
 *   the colour its style says, a quote style centred with its own colour
 * - a character style colours the run that names it, beside a plain run
 * - a paragraph that carries its outline level directly, no style that names
 *   one, comes back a heading too, and a direct level wins over the level of
 *   the style the paragraph follows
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
const DESKTOP = { width: 1440, height: 900 };

const problems = [];

function check(condition, message) {
  if (!condition) problems.push(message);
}

/**
 * A Word file whose look rides on its named styles: a heading style of a
 * German file, a centred quote style and a character style.
 */
async function buildStyledWordFile(docxBytes) {
  const zip = await JSZip.loadAsync(docxBytes);
  const documentFile = zip.file('word/document.xml');
  const documentXml = await documentFile.async('string');
  const sectPr = /<w:sectPr[\s\S]*?<\/w:sectPr>/.exec(documentXml)?.[0] ?? '';

  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:style w:type="paragraph" w:styleId="Normal" w:default="1"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="berschrift1"><w:name w:val="berschrift 1"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:color w:val="C00000"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="ZitatBand"><w:name w:val="ZitatBand"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:color w:val="7030A0"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Accent"><w:name w:val="Accent"/><w:rPr><w:color w:val="008080"/></w:rPr></w:style>
</w:styles>`,
  );

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>
<w:p><w:pPr><w:pStyle w:val="berschrift1"/></w:pPr><w:r><w:t>Styled Heading</w:t></w:r></w:p>
<w:p><w:pPr><w:pStyle w:val="ZitatBand"/></w:pPr><w:r><w:t>Centred quote</w:t></w:r></w:p>
<w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:rPr><w:rStyle w:val="Accent"/></w:rPr><w:t>Accent run</w:t></w:r><w:r><w:t xml:space="preserve"> and a plain tail</w:t></w:r></w:p>
<w:p><w:r><w:t>Plain paragraph</w:t></w:r></w:p>
<w:p><w:pPr><w:outlineLvl w:val="1"/></w:pPr><w:r><w:t>Direct level</w:t></w:r></w:p>
<w:p><w:pPr><w:pStyle w:val="Heading2"/><w:outlineLvl w:val="0"/></w:pPr><w:r><w:t>Direct wins</w:t></w:r></w:p>
${sectPr}
</w:body>
</w:document>`,
  );

  return zip.generateAsync({ type: 'uint8array' });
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

/** The computed look of the paragraph that carries the text. */
async function paragraphLook(page, text) {
  return page.evaluate((text) => {
    const node = [...document.querySelectorAll('.ow-prose p, .ow-prose h1, .ow-prose h2')]
      .find((candidate) => candidate.textContent?.includes(text));
    if (!node) return null;
    const look = getComputedStyle(node);
    const span = node.querySelector('span');
    return {
      tag: node.tagName.toLowerCase(),
      align: look.textAlign,
      color: span ? getComputedStyle(span).color : look.color,
    };
  }, text);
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

    const context = await browser.newContext({ viewport: DESKTOP, acceptDownloads: true });
    const page = await context.newPage();
    const runtimeErrors = collectRuntimeErrors(page);
    seedLocalFlags(page);

    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await loadTemplate(page, 'Technical Specification');

    // --- The Word file with its named styles -------------------------------
    const docxBytes = await downloadExport(page, 'Word (.docx)', 'style-import.docx');
    const styledBytes = await buildStyledWordFile(docxBytes);
    const styledPath = path.join(os.tmpdir(), 'style-import-word.docx');
    fs.writeFileSync(styledPath, styledBytes);

    await page.setInputFiles('.ow-topbar input[type="file"]', styledPath);
    await page.waitForTimeout(1200);

    const heading = await paragraphLook(page, 'Styled Heading');
    check(
      heading?.tag === 'h1',
      `the localized heading style lost its structure: ${JSON.stringify(heading)}`,
    );
    check(
      heading?.color === 'rgb(192, 0, 0)',
      `the heading did not take the colour of its style: ${JSON.stringify(heading)}`,
    );

    const quote = await paragraphLook(page, 'Centred quote');
    check(
      quote?.align === 'center',
      `the quote style did not centre its paragraph: ${JSON.stringify(quote)}`,
    );
    check(
      quote?.color === 'rgb(112, 48, 160)',
      `the quote did not take the colour of its style: ${JSON.stringify(quote)}`,
    );

    const accent = await paragraphLook(page, 'Accent run');
    check(
      accent?.color === 'rgb(0, 128, 128)',
      `the run did not take the colour of its character style: ${JSON.stringify(accent)}`,
    );
    check(
      accent?.align !== 'center',
      `the plain paragraph followed the quote style: ${JSON.stringify(accent)}`,
    );

    const direct = await paragraphLook(page, 'Direct level');
    check(
      direct?.tag === 'h2',
      `the direct outline level did not make its paragraph a heading: ${JSON.stringify(direct)}`,
    );

    // Word lets the direct level win over the level of the style.
    const directWins = await paragraphLook(page, 'Direct wins');
    check(
      directWins?.tag === 'h1',
      `the direct level did not win over the level of its style: ${JSON.stringify(directWins)}`,
    );

    await page.screenshot({
      path: path.join(OUT_DIR, '25-style-import-editor-1440x900.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }

    if (problems.length > 0) {
      throw new Error(`Style import proof failed:\n - ${problems.join('\n - ')}`);
    }

    console.log('[STYLE-IMPORT-PROOF] PASS');
    await context.close();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[STYLE-IMPORT-PROOF] FAIL:', err.message || err);
  process.exit(1);
});
