#!/usr/bin/env node
/**
 * scripts/table-width-proof.mjs — Live proof for the width of the columns.
 *
 * Proves, in a real browser, that:
 * - a column of a table can be resized: the handle sits at the edge of the
 *   cell and a drag makes the column narrower
 * - the proportions of the columns survive into the Word file and into the
 *   OpenDocument file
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

/** The word the proof writes into the table, so the table is found again. */
const MARK = 'Width';

const problems = [];

function check(condition, message) {
  if (!condition) {
    problems.push(message);
  }
}

/**
 * The table of the proof — the one that carries the word the proof typed.
 * The helper runs inside the page, so it cannot read the constants of the file.
 */
const FIND_TABLE = `(() => {
  const tables = Array.from(document.querySelectorAll('.ow-prose table'));
  return tables.find((table) => (table.textContent || '').includes('${MARK}')) ?? null;
})()`;

/** The widths the editor shows for the columns of the table. */
async function readColumns(page) {
  return page.evaluate((finder) => {
    const table = eval(finder);
    if (!table) return null;
    const row = table.querySelector('tr');
    if (!row) return null;
    return Array.from(row.children).map((cell) => Math.round(cell.getBoundingClientRect().width));
  }, FIND_TABLE);
}

/** The widths the editor writes into the columns of the table. */
async function readColumnStyles(page) {
  return page.evaluate((finder) => {
    const table = eval(finder);
    if (!table) return null;
    return Array.from(table.querySelectorAll('colgroup col')).map((col) => col.style.width || '');
  }, FIND_TABLE);
}

async function downloadExport(page, menuText, fileName) {
  await page.click('.ow-export-trigger');
  await page.waitForTimeout(200);
  const downloadPromise = page.waitForEvent('download', { timeout: 20000 });
  await page.click(`.ow-export-menu [role="menuitem"]:has-text("${menuText}")`);
  const download = await downloadPromise;
  const target = path.join(os.tmpdir(), fileName);
  await download.saveAs(target);
  return fs.readFileSync(target);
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
    await page.waitForTimeout(250);

    // A table with the caret in its first cell.
    await page.click('.ow-prose p >> nth=0');
    await page.keyboard.press('Home');
    await page.click('#ow-ribbon-tab-insert');
    await page.click('button[title="Insert 3×3 Table"]');
    await page.waitForTimeout(500);
    await page.keyboard.type(MARK);
    await page.waitForTimeout(300);

    const before = await readColumns(page);
    check(before && before.length === 3, `the table has no three columns: ${JSON.stringify(before)}`);
    check(
      before && Math.abs(before[0] - before[1]) <= 2,
      `the columns do not start out even: ${JSON.stringify(before)}`,
    );

    // The handle of a column sits at the edge of its cell.
    const edge = await page.evaluate((finder) => {
      const table = eval(finder);
      const cell = table?.querySelector('td');
      if (!cell) return null;
      const rect = cell.getBoundingClientRect();
      return { x: rect.right - 2, y: rect.top + rect.height / 2 };
    }, FIND_TABLE);
    check(edge !== null, 'the table has no cell to drag');

    // The drag makes the first column narrower.
    await page.mouse.move(edge.x, edge.y);
    await page.waitForTimeout(200);
    const handles = await page.locator('.column-resize-handle').count();
    check(handles >= 1, 'the edge of the cell has no handle to grab');

    await page.mouse.down();
    await page.mouse.move(edge.x - 90, edge.y, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(600);

    const after = await readColumns(page);
    check(
      after && after[0] < (before?.[0] ?? 0) - 40,
      `the drag did not make the column narrower: ${JSON.stringify(after)}`,
    );

    // The editor writes the width of the resized column into the table.
    const styles = await readColumnStyles(page);
    check(
      styles?.some((style) => style.endsWith('px')),
      `the table carries no width for the resized column: ${JSON.stringify(styles)}`,
    );

    // The evidence shows the table the writer resized.
    await page.evaluate((finder) => {
      eval(finder)?.scrollIntoView({ block: 'center' });
    }, FIND_TABLE);
    await page.waitForTimeout(300);
    await page.screenshot({
      path: path.join(OUT_DIR, '19-table-column-width-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // The proportions of the columns travel into the Word file.
    const docxBytes = await downloadExport(page, '.docx', 'table-width.docx');
    const docxZip = await JSZip.loadAsync(docxBytes);
    const documentXml = await docxZip.file('word/document.xml').async('string');
    // The table of the proof stands in front of the table of the template.
    const firstTable = documentXml.split('<w:tbl>')[1] ?? '';
    const grid = [...firstTable.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => Number(m[1]));
    check(grid.length === 3, `the Word file has no grid for the columns: ${JSON.stringify(grid)}`);
    check(
      grid[0] < grid[1] && Math.abs(grid[1] - grid[2]) <= 1,
      `the Word file does not keep the proportions: ${JSON.stringify(grid)}`,
    );
    check(firstTable.includes('<w:tcW '), 'the cells of the Word file carry no width');

    // The proportions travel into the OpenDocument file.
    const odtBytes = await downloadExport(page, '.odt', 'table-width.odt');
    const odtZip = await JSZip.loadAsync(odtBytes);
    const contentXml = await odtZip.file('content.xml').async('string');
    const odtTable = contentXml.split('<table:table ')[1] ?? '';
    const columns = [...odtTable.matchAll(/<table:table-column /g)];
    check(columns.length === 3, `the OpenDocument file has no column per column: ${columns.length}`);
    const widths = [...contentXml.matchAll(/style:column-width="([\d.]+)mm"/g)].map((m) => Number(m[1]));
    check(widths.length === 3, `the OpenDocument file has no width per column: ${JSON.stringify(widths)}`);
    check(
      widths[0] < widths[1] && Math.abs(widths[1] - widths[2]) <= 0.05,
      `the OpenDocument file does not keep the proportions: ${JSON.stringify(widths)}`,
    );

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }

    if (problems.length > 0) {
      throw new Error(`Table width proof failed:\n - ${problems.join('\n - ')}`);
    }

    console.log('[TABLE-WIDTH-PROOF] PASS');
    await context.close();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[TABLE-WIDTH-PROOF] FAIL:', err.message || err);
  process.exit(1);
});
