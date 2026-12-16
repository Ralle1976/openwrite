#!/usr/bin/env node
/**
 * scripts/table-style-proof.mjs — Live proof for the table cell style wave.
 *
 * Proves, in a real browser, that:
 * - the table bar opens the shading gallery and the border panel
 * - a colour from the gallery reaches the cell, and the gallery shows which
 *   colour the cell carries
 * - the border panel writes the line, the thickness, the colour and the
 *   padding into the cell
 * - the shading, the border and the padding survive the export into Word and
 *   into OpenDocument, and come back from both files
 * - a column can be given a width in millimetres, which travels into the Word
 *   grid and the HTML export, and a drag of a resize handle converts the
 *   table back to the proportional model
 * - on a phone (390 × 844) the bar wraps inside the viewport, every command
 *   has a name and is keyboard-reachable, and every panel stays inside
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
const PHONE = { width: 390, height: 844 };

/** 4 mm in the units of the formats: twips for Word, CSS pixels for the page. */
const PADDING_MM = 4;
const PADDING_TWIPS = Math.round(PADDING_MM * 56.6929);
const PADDING_CSS_PX = (PADDING_MM * 96) / 25.4;

const problems = [];

function check(condition, message) {
  if (!condition) {
    problems.push(message);
  }
}

/** Read what the cell under the caret carries. */
async function readCell(page) {
  return page.evaluate(() => {
    const cell = document.querySelector('.ow-prose table td');
    if (!cell) return null;
    const style = getComputedStyle(cell);
    return {
      background: style.backgroundColor,
      borderColor: style.borderTopColor,
      borderStyle: style.borderTopStyle,
      borderWidth: style.borderTopWidth,
      paddingTop: style.paddingTop,
      dataBackground: cell.getAttribute('data-background'),
      dataBorderColor: cell.getAttribute('data-border-color'),
      dataPaddingMm: cell.getAttribute('data-padding-mm'),
    };
  });
}

/** Read the menu that is open. */
async function readPanel(page) {
  return page.evaluate(() => {
    const panel = document.querySelector('.ow-table-menu-panel');
    if (!panel) return null;
    const rect = panel.getBoundingClientRect();
    return {
      swatches: panel.querySelectorAll('.ow-table-swatch').length,
      hasNone: Boolean(panel.querySelector('.ow-table-swatch-none')),
      selects: panel.querySelectorAll('select').length,
      numberFields: panel.querySelectorAll('input[type="number"]').length,
      insideViewport:
        rect.left >= 0 &&
        rect.right <= window.innerWidth &&
        rect.top >= 0 &&
        rect.bottom <= window.innerHeight,
      controlsInsideViewport: Array.from(panel.querySelectorAll('button, input, select')).every(
        (control) => {
          const rect = control.getBoundingClientRect();
          return (
            rect.left >= 0 &&
            rect.right <= window.innerWidth &&
            rect.top >= 0 &&
            rect.bottom <= window.innerHeight
          );
        },
      ),
    };
  });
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
    await page.keyboard.press('End');
    await page.click('#ow-ribbon-tab-insert');
    await page.click('button[title="Insert 3×3 Table"]');
    await page.waitForTimeout(400);
    await page.click('.ow-prose table td >> nth=0');
    await page.waitForTimeout(200);

    check(
      (await page.locator('.ow-table-bar').count()) === 1,
      'the table context bar does not appear in a table',
    );

    // The shading gallery opens and shows the colours.
    await page.click('button[title="Cell shading"]');
    await page.waitForSelector('.ow-table-menu-panel');
    const gallery = await readPanel(page);
    check(gallery?.swatches >= 12, 'the shading gallery shows no colours');
    check(gallery?.hasNone, 'the shading gallery has no way back to no background');
    check(gallery?.insideViewport, 'the shading gallery leaves the viewport');
    await page.screenshot({
      path: path.join(OUT_DIR, '13-table-shading-gallery-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // A colour of the gallery reaches the cell.
    await page.click('.ow-table-menu-panel .ow-table-swatch[title="Green"]');
    await page.waitForTimeout(300);
    const shaded = await readCell(page);
    check(
      shaded?.dataBackground === '#1f5e4b',
      `the shading did not reach the cell: ${JSON.stringify(shaded)}`,
    );
    check(
      shaded?.background === 'rgb(31, 94, 75)',
      `the cell is not shaded in the page: ${JSON.stringify(shaded)}`,
    );

    // The gallery shows the colour the cell carries.
    await page.click('button[title="Cell shading"]');
    await page.waitForSelector('.ow-table-menu-panel');
    const active = await page.locator('.ow-table-menu-panel .ow-table-swatch.is-active').count();
    check(active === 1, 'the gallery does not mark the colour of the cell');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    // The menu that captured the focus hands it back to its trigger (`AT-U29`).
    const shadingFocus = await page.evaluate(() => document.activeElement?.getAttribute('title') ?? '');
    check(
      shadingFocus === 'Cell shading',
      `closing the shading gallery left the focus on "${shadingFocus}" instead of its trigger`,
    );

    // The border panel writes the line and the colour into the cell.
    await page.click('button[title="Cell border"]');
    await page.waitForSelector('.ow-table-menu-panel');
    const borderPanel = await readPanel(page);
    check(borderPanel?.selects === 2, 'the border panel has no line and no thickness');
    await page.selectOption('.ow-table-menu-panel select >> nth=0', 'dashed');
    await page.waitForTimeout(250);
    await page.click('.ow-table-menu-panel .ow-table-swatch[title="Orange"]');
    await page.waitForTimeout(250);
    const framed = await readCell(page);
    check(
      framed?.dataBorderColor === '#f4b183',
      `the border colour did not reach the cell: ${JSON.stringify(framed)}`,
    );
    check(
      framed?.borderStyle === 'dashed',
      `the cell has no dashed border: ${JSON.stringify(framed)}`,
    );
    await page.screenshot({
      path: path.join(OUT_DIR, '14-table-border-panel-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    // The border panel returns the focus the same way (`AT-U29`).
    const borderFocus = await page.evaluate(() => document.activeElement?.getAttribute('title') ?? '');
    check(
      borderFocus === 'Cell border',
      `closing the border panel left the focus on "${borderFocus}" instead of its trigger`,
    );

    // The padding field of the border panel reaches the cell.
    await page.click('button[title="Cell border"]');
    await page.waitForSelector('.ow-table-menu-panel');
    const paddingPanel = await readPanel(page);
    check(paddingPanel?.numberFields === 1, 'the border panel has no padding field');
    await page.fill('.ow-table-menu-panel input[type="number"]', String(PADDING_MM));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const padded = await readCell(page);
    check(
      padded?.dataPaddingMm === String(PADDING_MM),
      `the padding did not reach the cell: ${JSON.stringify(padded)}`,
    );
    const paddedTop = Number.parseFloat(padded?.paddingTop ?? '');
    check(
      Number.isFinite(paddedTop) && Math.abs(paddedTop - PADDING_CSS_PX) <= 0.5,
      `the cell is not padded by ${PADDING_MM} mm in the page: ${JSON.stringify(padded)}`,
    );
    await page.screenshot({
      path: path.join(OUT_DIR, '38-table-padding-width-panel-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    // The shading, the border and the padding survive the export.
    const odtBytes = await downloadExport(page, '.odt', 'table-style.odt');
    const odtZip = await JSZip.loadAsync(odtBytes);
    const contentXml = await odtZip.file('content.xml').async('string');
    check(
      contentXml.includes('fo:background-color="#1f5e4b"'),
      'the OpenDocument export carries no shading',
    );
    check(
      contentXml.includes('fo:border="'),
      'the OpenDocument export carries no border',
    );
    check(
      contentXml.includes(`fo:padding="${PADDING_MM}mm"`),
      'the OpenDocument export carries no cell padding',
    );

    const docxBytes = await downloadExport(page, '.docx', 'table-style.docx');
    const docxZip = await JSZip.loadAsync(docxBytes);
    const documentXml = await docxZip.file('word/document.xml').async('string');
    check(
      documentXml.includes('w:fill="1F5E4B"'),
      'the Word export carries no shading',
    );
    check(
      documentXml.includes('w:val="dashed"'),
      'the Word export carries no dashed border',
    );
    check(
      documentXml.includes(`<w:tcMar><w:top w:type="dxa" w:w="${PADDING_TWIPS}"/>`),
      `the Word export carries no cell margins of ${PADDING_MM} mm`,
    );

    // The files come back into the editor with the look they had there.
    const docxPath = path.join(os.tmpdir(), 'table-style.docx');
    await page.setInputFiles('.ow-topbar input[type="file"]', docxPath);
    await page.waitForTimeout(700);
    const importedDocx = await readCell(page);
    check(
      importedDocx?.dataBackground === '#1f5e4b',
      `the Word import lost the shading: ${JSON.stringify(importedDocx)}`,
    );
    check(
      importedDocx?.dataBorderColor === '#f4b183',
      `the Word import lost the border: ${JSON.stringify(importedDocx)}`,
    );
    check(
      importedDocx?.dataPaddingMm === String(PADDING_MM),
      `the Word import lost the padding: ${JSON.stringify(importedDocx)}`,
    );

    const odtPath = path.join(os.tmpdir(), 'table-style.odt');
    await page.setInputFiles('.ow-topbar input[type="file"]', odtPath);
    await page.waitForTimeout(700);
    const importedOdt = await readCell(page);
    check(
      importedOdt?.dataBackground === '#1f5e4b',
      `the OpenDocument import lost the shading: ${JSON.stringify(importedOdt)}`,
    );
    check(
      importedOdt?.dataBorderColor === '#f4b183',
      `the OpenDocument import lost the border: ${JSON.stringify(importedOdt)}`,
    );
    check(
      importedOdt?.dataPaddingMm === String(PADDING_MM),
      `the OpenDocument import lost the padding: ${JSON.stringify(importedOdt)}`,
    );

    // A column takes an absolute width in millimetres.
    await page.click('.ow-prose table td >> nth=0');
    await page.waitForTimeout(200);
    await page.click('button[title="Column width"]');
    await page.waitForSelector('.ow-table-menu-panel');
    const widthPanel = await readPanel(page);
    check(widthPanel?.numberFields === 1, 'the width panel has no number field');
    await page.fill('.ow-table-menu-panel input[type="number"]', '40');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);

    // Forty millimetres are 151 pixels on a page of 96 dpi. The page is scaled
    // to fit the window; the width must not be scaled once more.
    const MM_40_PX = Math.round((40 * 96) / 25.4);
    const mmColumns = await page.evaluate(() =>
      Array.from(document.querySelector('.ow-prose table colgroup').querySelectorAll('col')).map(
        (col) => col.style.width || '',
      ),
    );
    check(
      Math.abs(parseFloat(mmColumns[0]) - MM_40_PX) <= 1,
      `40 mm is not ${MM_40_PX} px wide on the page: ${JSON.stringify(mmColumns)}`,
    );

    const mmDocxBytes = await downloadExport(page, '.docx', 'table-style-mm.docx');
    const mmDocxZip = await JSZip.loadAsync(mmDocxBytes);
    const mmDocumentXml = await mmDocxZip.file('word/document.xml').async('string');
    const mmTable = mmDocumentXml.split('<w:tbl>')[1] ?? '';
    check(
      mmTable.includes(`<w:gridCol w:w="${Math.round(40 * 56.6929)}"/>`),
      'the Word export carries no 40 mm grid column',
    );

    const htmlBytes = await downloadExport(page, '.html', 'table-style.html');
    const html = htmlBytes.toString('utf8');
    check(
      html.includes('<col style="width:40mm">'),
      'the HTML export carries no 40 mm column',
    );

    // A drag of a resize handle converts the table back to the proportional
    // model: the Word file keeps a grid, but not the millimetre one.
    const edge = await page.evaluate(() => {
      const cell = document.querySelector('.ow-prose table td');
      if (!cell) return null;
      const rect = cell.getBoundingClientRect();
      return { x: rect.right - 2, y: rect.top + rect.height / 2 };
    });
    check(edge !== null, 'the table has no cell to drag');
    await page.mouse.move(edge.x, edge.y);
    await page.waitForTimeout(200);
    const handles = await page.locator('.column-resize-handle').count();
    check(handles >= 1, 'the edge of the cell has no handle to grab');
    await page.mouse.down();
    await page.mouse.move(edge.x - 90, edge.y, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(600);

    const draggedBytes = await downloadExport(page, '.docx', 'table-style-dragged.docx');
    const draggedZip = await JSZip.loadAsync(draggedBytes);
    const draggedXml = await draggedZip.file('word/document.xml').async('string');
    const draggedTable = draggedXml.split('<w:tbl>')[1] ?? '';
    const draggedGrid = [...draggedTable.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => Number(m[1]));
    check(draggedGrid.length === 3, `the converted table lost its grid: ${JSON.stringify(draggedGrid)}`);
    check(
      !draggedTable.includes(`<w:gridCol w:w="${Math.round(40 * 56.6929)}"/>`),
      `a drag did not convert the table back to the proportional model: ${JSON.stringify(draggedGrid)}`,
    );

    // The phone: the bar and its panels are a mobile surface (AT-U27).
    const phoneContext = await browser.newContext({ viewport: PHONE });
    const phone = await phoneContext.newPage();
    const phoneErrors = collectRuntimeErrors(phone);
    seedLocalFlags(phone);
    await phone.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await phone.waitForSelector('.ow-title-input');
    await phone.waitForTimeout(250);

    await phone.click('.ow-prose p >> nth=0');
    await phone.keyboard.press('End');
    await phone.click('#ow-ribbon-tab-insert');
    await phone.click('button[title="Insert 3×3 Table"]');
    await phone.waitForTimeout(400);
    const phoneCell = phone.locator('.ow-prose table td').first();
    // On a phone the bar wraps and covers the first rows of a table at the top
    // of a page, so the page scrolls the cell free before the tap, as a finger
    // would.
    await phone.evaluate(() => {
      document.querySelector('.ow-prose table td')?.scrollIntoView({ block: 'center' });
    });
    await phone.waitForTimeout(300);
    await phoneCell.click();
    await phone.waitForTimeout(200);

    // Nothing of the document runs past the phone.
    const overflow = await phone.evaluate(() => ({
      root: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      inner: window.innerWidth,
    }));
    check(
      overflow.root <= overflow.inner + 1 && overflow.body <= overflow.inner + 1,
      `the document overflows the phone horizontally: ${JSON.stringify(overflow)}`,
    );

    // The bar lies inside the viewport, wrapped onto as many rows as it needs,
    // and stands clear of the status bar, which wraps on the phone as well.
    const barRect = await phone.evaluate(() => {
      const bar = document.querySelector('.ow-table-bar');
      if (!bar) return null;
      const rect = bar.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        statusTop: document.querySelector('.ow-statusbar')?.getBoundingClientRect().top ?? 0,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
      };
    });
    check(
      barRect && barRect.left >= 0 && barRect.right <= barRect.innerWidth,
      'the table bar leaves the viewport of the phone',
    );
    check(
      barRect && barRect.bottom <= barRect.statusTop,
      `the table bar lies over the status bar: ${JSON.stringify(
        barRect && { bottom: barRect.bottom, statusTop: barRect.statusTop },
      )}`,
    );

    // Every control of the bar has a name and lies inside. Merge and split act
    // on a selection of cells, so they are the only controls that may wait.
    const barControls = await phone.evaluate(() => {
      const bar = document.querySelector('.ow-table-bar');
      return Array.from(bar.querySelectorAll('button, input')).map((control) => {
        const rect = control.getBoundingClientRect();
        return {
          name:
            control.getAttribute('aria-label') ||
            control.getAttribute('title') ||
            (control.textContent || '').trim(),
          disabled: control.disabled === true,
          inside:
            rect.left >= 0 &&
            rect.right <= window.innerWidth &&
            rect.top >= 0 &&
            rect.bottom <= window.innerHeight,
        };
      });
    });
    check(barControls.length > 0, 'the table bar has no controls');
    check(
      barControls.every((control) => control.inside),
      'a control of the table bar leaves the viewport of the phone',
    );
    check(
      barControls.every((control) => control.name && control.name.length > 0),
      'a control of the table bar has no accessible name',
    );
    const waitingForCells = new Set(['Merge cells', 'Split cell']);
    check(
      barControls.every((control) => !control.disabled || waitingForCells.has(control.name)),
      `a control of the table bar is disabled with a single cell selected: ${JSON.stringify(
        barControls.filter((control) => control.disabled).map((control) => control.name),
      )}`,
    );

    // A selection of two cells is what merge waits for.
    await phone.locator('.ow-prose table td').nth(1).click({ modifiers: ['Shift'] });
    await phone.waitForTimeout(200);
    const mergeEnabled = await phone.evaluate(() => {
      const button = Array.from(document.querySelectorAll('.ow-table-bar button')).find(
        (control) => control.getAttribute('title') === 'Merge cells',
      );
      return button ? !button.disabled : null;
    });
    check(mergeEnabled === true, 'merging stays disabled with two cells selected');
    await phoneCell.click();
    await phone.waitForTimeout(200);

    // The bar follows the caret without covering its cell.
    const cover = await phone.evaluate(() => {
      const rectOf = (element) => {
        const rect = element.getBoundingClientRect();
        return {
          top: Math.round(rect.top),
          bottom: Math.round(rect.bottom),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        };
      };
      const bar = rectOf(document.querySelector('.ow-table-bar'));
      const cell = rectOf(document.querySelector('.ow-prose table td'));
      return {
        bar,
        cell,
        covers: !(
          bar.right < cell.left ||
          bar.left > cell.right ||
          bar.bottom < cell.top ||
          bar.top > cell.bottom
        ),
      };
    });
    check(!cover.covers, `the table bar covers the cell the caret is in: ${JSON.stringify(cover)}`);

    // Tab walks the bar from its first control to its last without leaving it.
    // A control that waits for cells (merge, split) is no stop on the way.
    await phone.evaluate(() => {
      document.querySelector('.ow-table-bar button:not([disabled])')?.focus();
    });
    const stops = barControls.filter((control) => !control.disabled).length;
    check(stops > 1, 'the table bar has fewer than two controls to walk');
    for (let step = 0; step < stops - 1; step += 1) {
      await phone.keyboard.press('Tab');
      const at = await phone.evaluate(() => {
        const bar = document.querySelector('.ow-table-bar');
        const walk = Array.from(bar.querySelectorAll('button, input')).filter(
          (control) => !control.disabled,
        );
        return {
          inside: bar.contains(document.activeElement),
          onLast: document.activeElement === walk[walk.length - 1],
        };
      });
      check(
        at.inside,
        `Tab left the table bar before its last control (step ${step + 1} of ${stops - 1})`,
      );
      if (step === stops - 2) {
        check(at.onLast, 'Tab stopped short of the last control of the table bar');
      }
    }

    // The shading gallery stays inside and gives the focus back.
    await phone.click('button[title="Cell shading"]');
    await phone.waitForSelector('.ow-table-menu-panel');
    const phoneGallery = await readPanel(phone);
    check(phoneGallery?.insideViewport, 'the shading gallery leaves the viewport of the phone');
    check(phoneGallery?.controlsInsideViewport, 'a control of the shading gallery leaves the phone');
    await phone.keyboard.press('Escape');
    await phone.waitForTimeout(150);
    const phoneShadingFocus = await phone.evaluate(() => document.activeElement?.getAttribute('title') ?? '');
    check(
      phoneShadingFocus === 'Cell shading',
      `closing the shading gallery on the phone left the focus on "${phoneShadingFocus}"`,
    );

    // The border panel fills the padding of the cell from the keyboard.
    await phone.click('button[title="Cell border"]');
    await phone.waitForSelector('.ow-table-menu-panel');
    const phoneBorder = await readPanel(phone);
    check(phoneBorder?.insideViewport, 'the border panel leaves the viewport of the phone');
    check(phoneBorder?.controlsInsideViewport, 'a control of the border panel leaves the phone');
    await phone.fill('.ow-table-menu-panel input[type="number"]', String(PADDING_MM));
    await phone.keyboard.press('Enter');
    await phone.waitForTimeout(300);
    const phonePadded = await readCell(phone);
    check(
      phonePadded?.dataPaddingMm === String(PADDING_MM),
      `the padding field of the phone did not reach the cell: ${JSON.stringify(phonePadded)}`,
    );
    await phone.keyboard.press('Escape');
    await phone.waitForTimeout(150);
    const phoneBorderFocus = await phone.evaluate(() => document.activeElement?.getAttribute('title') ?? '');
    check(
      phoneBorderFocus === 'Cell border',
      `closing the border panel on the phone left the focus on "${phoneBorderFocus}"`,
    );

    // The width panel sets a millimetre width from the keyboard.
    await phone.click('button[title="Column width"]');
    await phone.waitForSelector('.ow-table-menu-panel');
    const phoneWidth = await readPanel(phone);
    check(phoneWidth?.insideViewport, 'the width panel leaves the viewport of the phone');
    check(phoneWidth?.controlsInsideViewport, 'a control of the width panel leaves the phone');
    await phone.fill('.ow-table-menu-panel input[type="number"]', '40');
    await phone.keyboard.press('Enter');
    await phone.waitForTimeout(300);
    // The first column takes 40 of the 56.7 mm the other two keep. The start
    // document carries a sample table below; the new one is the first.
    const phoneColumns = await phone.evaluate(
      () =>
        Array.from(document.querySelector('.ow-prose table colgroup').querySelectorAll('col')).map(
          (col) => col.style.width || '',
        ),
    );
    check(
      phoneColumns.length === 3 &&
        phoneColumns.every((width) => width.endsWith('px')) &&
        Math.abs(parseFloat(phoneColumns[0]) / parseFloat(phoneColumns[2]) - 40 / (170 / 3)) < 0.02,
      `the width field of the phone did not reach the table: ${JSON.stringify(phoneColumns)}`,
    );
    await phone.keyboard.press('Escape');
    await phone.waitForTimeout(150);
    const phoneWidthFocus = await phone.evaluate(() => document.activeElement?.getAttribute('title') ?? '');
    check(
      phoneWidthFocus === 'Column width',
      `closing the width panel on the phone left the focus on "${phoneWidthFocus}"`,
    );

    // The evidence shows the phone at the end state of its transitions, the
    // border panel open with its padding field.
    await phone.click('button[title="Cell border"]');
    await phone.waitForSelector('.ow-table-menu-panel');
    await phone.waitForTimeout(300);
    await phone.screenshot({
      path: path.join(OUT_DIR, '37-table-bar-mobile-390x844.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await phoneContext.close();

    if (phoneErrors.length > 0) {
      problems.push(`phone runtime errors: ${phoneErrors.join(' | ')}`);
    }
    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }

    if (problems.length > 0) {
      throw new Error(`Table style proof failed:\n - ${problems.join('\n - ')}`);
    }

    console.log('[TABLE-STYLE-PROOF] PASS');
    await context.close();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[TABLE-STYLE-PROOF] FAIL:', err.message || err);
  process.exit(1);
});
