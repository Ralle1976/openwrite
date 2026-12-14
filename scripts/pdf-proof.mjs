#!/usr/bin/env node
/**
 * scripts/pdf-proof.mjs — The exported PDF verified in the proof browser
 * (`SPEC_WALL` §5.7, AT-F32/AT-F33)
 *
 * Proves, in a real browser against the production build, that:
 * - a document with a link and headings up to the third level exports as a
 *   real PDF file whose bytes carry the structures a reader navigates: a
 *   `/Link` annotation with a `/URI` action for the link, and an `/Outlines`
 *   tree that mirrors the document's headings in order and nesting, each
 *   entry with a `/Dest` — the heading the export prints above the margin
 *   notes is not one of the document's and has no entry
 * - the A5 paper of the page setup reaches every page of the PDF as a
 *   419.53 x 595.28 pt page box, and the paged preview lays its page cards
 *   out at the same 148 x 210 mm
 * - the export is a download named after the document title
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
  loadTemplate,
  seedLocalFlags,
  startPreviewServer,
} from './browser-harness.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const DESKTOP = { width: 1440, height: 900 };
/** A5 in PDF points — 148 x 210 mm at 72 dpi. */
const A5_WIDTH_PT = 419.53;
const A5_HEIGHT_PT = 595.28;

const problems = [];

function check(condition, message) {
  if (!condition) problems.push(message);
}

/** Waits for a state of the page; one that never comes is a failed check. */
async function settles(wait, message) {
  const arrived = await wait().then(
    () => true,
    () => false,
  );
  check(arrived, message);
}

/**
 * The outline the way a reader follows it: from the tree's /First down every
 * /Next chain, depth first, each entry with its nesting depth.
 */
function readOutline(pdf) {
  const objects = new Map();
  for (const match of pdf.matchAll(/^(\d+) 0 obj\n([\s\S]*?)endobj/gm)) {
    objects.set(Number(match[1]), match[2]);
  }
  const entries = [];
  const reached = new Set();
  const walk = (ref, depth) => {
    // An entry reached twice would be walked for good: a tree that loops is
    // cut here and fails the comparison below by what it is missing.
    if (reached.has(ref)) return;
    reached.add(ref);
    const body = objects.get(ref);
    if (body === undefined) return;
    const title = /\/Title \(([^)]*)\)/.exec(body)?.[1];
    if (title !== undefined) entries.push({ title, depth, body });
    const first = Number(/\/First (\d+) 0 R/.exec(body)?.[1]);
    if (first) walk(first, depth + 1);
    const next = Number(/\/Next (\d+) 0 R/.exec(body)?.[1]);
    if (next) walk(next, depth);
  };
  walk(Number(/\/Outlines (\d+) 0 R/.exec(pdf)?.[1]), 0);
  return entries;
}

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:pdf".');
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let browser;
  let server;
  let exportDir;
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

    // Add a margin note so the PDF export prints the notes appendix too.
    await page.locator('.ow-prose p').nth(1).dblclick();
    await page.keyboard.press('Control+Alt+m');
    await page.waitForSelector('.ow-comment-textarea');
    await page.fill('.ow-comment-textarea', 'Verify PDF outline isolation');
    await page.click('.ow-comment-composer-actions .ow-btn-primary');
    await page.waitForSelector('.ow-prose mark.ow-comment-mark');

    await page.fill('.ow-title-input', 'PDF Proof');

    // --- A link on a word of the first paragraph ---------------------------
    await page.locator('.ow-prose p').first().dblclick();
    await page.click('#ow-ribbon-tab-insert');
    await page.click('button[title="Insert Link"]');
    await page.waitForSelector('.ow-link-panel');
    await page.fill('.ow-link-input', 'https://example.org/handbook');
    await page.click('.ow-link-panel .ow-btn:has-text("Apply")');
    await settles(
      () => page.waitForSelector('.ow-prose a[href="https://example.org/handbook"]'),
      'the link did not reach the document',
    );

    // --- A second heading level for the outline -----------------------------
    // A new paragraph directly under the first-level heading: the outline
    // entry lands nested in document order, beside the document's own H2s.
    await page.locator('.ow-prose h1').click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Second section');
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+End');
    await page.click('#ow-ribbon-tab-home');
    await page.click('button[title="Heading 2"]');
    await settles(
      () => page.locator('.ow-prose h2:has-text("Second section")').waitFor(),
      'the document must hold the added second-level heading',
    );
    // The outline is read back against these, level by level.
    const headings = await page.evaluate(() =>
      [...document.querySelectorAll('.ow-prose h1, .ow-prose h2, .ow-prose h3')].map(
        (heading) => `${heading.tagName[1]} ${heading.textContent.trim()}`,
      ),
    );

    // The document carries a margin note: the export prints the notes as an
    // appendix with a heading of its own, and that heading has to stay out of
    // the outline compared below.
    check(
      (await page.locator('.ow-prose mark.ow-comment-mark').count()) >= 1,
      'the document must hold a margin note for the appendix of the export',
    );

    // --- The A5 paper of the page setup -------------------------------------
    await page.click('#ow-ribbon-tab-layout');
    await page.click('button[title="Page Setup (Paper, Margins, Header & Footer)"]');
    await page.waitForSelector('.ow-modal');
    await page.click('.ow-modal .ow-segmented-btn-paper:has-text("A5")');
    await page.click('.ow-modal .ow-btn-primary:has-text("Done")');
    await page.waitForSelector('.ow-modal', { state: 'detached' });

    // --- The paged preview of the A5 sheet -----------------------------------
    await page.click('.ow-segmented-btn:has-text("Paged Preview")');
    await page.waitForSelector('.ow-paged-stack .ow-page-card');
    // The paged preview shows the same sheets: every page card is laid out at
    // the 148 x 210 mm of the paper. The layout size is read before the zoom of
    // the stack, so it is the paper that is measured, not the pixels on screen.
    // A sheet is never shorter than the paper and grows only with content it
    // cannot break, so the shortest of them is the paper.
    const sheets = await page.evaluate(() =>
      [...document.querySelectorAll('.ow-paged-stack .ow-page-card')].map((card) => ({
        width: card.offsetWidth,
        height: card.offsetHeight,
      })),
    );
    // A4 and Letter are 794 and 816 px wide: neither passes as A5.
    const a5WidthPx = A5_WIDTH_PT * (96 / 72);
    const a5HeightPx = A5_HEIGHT_PT * (96 / 72);
    const shortest = Math.min(...sheets.map((sheet) => sheet.height));
    check(
      sheets.length > 0 &&
        sheets.every((sheet) => Math.abs(sheet.width - a5WidthPx) <= 2 && sheet.height >= Math.floor(a5HeightPx)) &&
        Math.abs(shortest - a5HeightPx) <= 2,
      `the preview page cards are not A5 sheets (got ${JSON.stringify(sheets)}, expected a width of ${a5WidthPx.toFixed(0)} px and a height of ${a5HeightPx.toFixed(0)} px — 148 x 210 mm)`,
    );
    await page.screenshot({
      path: path.join(OUT_DIR, '45-pdf-a5-preview-1440x900.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // --- The export ----------------------------------------------------------
    // The import menu wears the class of the export menu for its styling: the
    // menu of the export is the one without the second class.
    const exportMenu = '.ow-export-menu:not(.ow-import-menu)';
    await page.click('.ow-export-trigger');
    await page.waitForSelector(exportMenu);
    const downloadPromise = page.waitForEvent('download', { timeout: 20000 });
    await page.click(`${exportMenu} [role="menuitem"]:has-text(".pdf")`);
    const download = await downloadPromise;
    // The export is a test result, not gallery evidence: it stays in a
    // directory of its own until its bytes are read.
    exportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openwrite-pdf-proof-'));
    const target = path.join(exportDir, 'pdf-proof.pdf');
    await download.saveAs(target);
    check(
      download.suggestedFilename() === 'pdf-proof.pdf',
      `the export is named "${download.suggestedFilename()}" instead of the document title`,
    );

    const pdf = fs.readFileSync(target).toString('latin1');

    // --- The A5 page box on every page ---------------------------------------
    // The appendix of the margin notes is laid out on a page of its own: one
    // page box in the file says nothing about the pages after it.
    const pages = pdf.match(/\/Type \/Page\b/g) ?? [];
    const pageBoxes = pdf.match(/\/MediaBox \[[^\]]*\]/g) ?? [];
    const a5Box = `/MediaBox [0 0 ${A5_WIDTH_PT} ${A5_HEIGHT_PT}]`;
    check(
      pages.length > 0 && pageBoxes.length === pages.length,
      `every page must carry its own page box, got ${pageBoxes.length} page boxes for ${pages.length} pages`,
    );
    check(
      pageBoxes.every((box) => box === a5Box),
      `every page must carry the A5 page box ${a5Box}, got ${JSON.stringify([...new Set(pageBoxes)])}`,
    );

    // --- The link annotations ------------------------------------------------
    const annotations = pdf.match(/<< \/Type \/Annot \/Subtype \/Link [^>]*>>/g) ?? [];
    check(annotations.length >= 1, 'the PDF carries no link annotation');
    const uriAction = annotations.find((annotation) =>
      annotation.includes('/A << /S /URI /URI (https://example.org/handbook) >>'),
    );
    check(
      Boolean(uriAction),
      `no link annotation carries the /URI action of the document link, got ${JSON.stringify(annotations)}`,
    );
    if (uriAction) {
      // The rectangle of the link sits on the page and covers an area: both x
      // coordinates inside the page width, both y inside the height.
      const rect = /\/Rect \[([\d. ]+)\]/.exec(uriAction)?.[1]?.split(' ').map(Number) ?? [];
      check(
        rect.length === 4 &&
          rect[0] >= 0 && rect[1] >= 0 &&
          rect[2] > rect[0] && rect[3] > rect[1] &&
          rect[2] <= A5_WIDTH_PT && rect[3] <= A5_HEIGHT_PT,
        `the link rectangle ${JSON.stringify(rect)} leaves the A5 page box or covers no area`,
      );
    }

    // --- The outline -----------------------------------------------------------
    const catalog = /<< \/Type \/Catalog \/Pages \d+ 0 R \/Outlines \d+ 0 R >>/.test(pdf);
    check(catalog, 'the catalog does not name an /Outlines tree');
    // An entry sits as deep as its heading's level: a heading of the next
    // level down nests under the one before it, not beside it. The appendix
    // is printed with a second-level heading: compared with the document's
    // headings alone, an entry for it fails.
    check(pdf.includes('(Margin Notes) Tj'), 'the PDF does not print the appendix of the margin notes');
    const outline = readOutline(pdf);
    const entries = outline.map((entry) => `${entry.depth} ${entry.title}`);
    check(
      entries.length > 0 && JSON.stringify(entries) === JSON.stringify(headings),
      `the outline must mirror the document's headings in order and nesting, got ${JSON.stringify(entries)} for ${JSON.stringify(headings)}`,
    );
    check(
      outline.every((entry) => /\/Dest \[\d+ 0 R \/XYZ /.test(entry.body)),
      'an outline entry carries no /Dest into the page tree',
    );

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }

    if (problems.length > 0) {
      throw new Error(`PDF proof failed:\n - ${problems.join('\n - ')}`);
    }

    console.log('[PDF-PROOF] PASS');
    console.log('  - the link of the document exports as a /Link annotation with a /URI action');
    console.log('  - the link rectangle sits inside the page box and covers an area');
    console.log(`  - the outline mirrors the document's ${headings.length} headings in order and nesting, each entry with a /Dest, and the heading of the printed margin-notes appendix has no entry`);
    console.log(`  - the A5 paper lays out every preview card at 148 x 210 mm and reaches every page of the PDF as a ${A5_WIDTH_PT} x ${A5_HEIGHT_PT} pt page box`);
    console.log('  - the export downloads under the document title');
    console.log(`  - proof-artifacts${path.sep}45-pdf-a5-preview-1440x900.png`);
    await context.close();
  } finally {
    if (exportDir) fs.rmSync(exportDir, { recursive: true, force: true });
    await browser?.close().catch(() => {});
    server?.stop();
  }
}

main().catch((error) => {
  console.error('[PDF-PROOF] FAIL:', error.message || error);
  process.exit(1);
});
