#!/usr/bin/env node
/**
 * scripts/egm-rescue-proof.mjs — Live proof for the EGM rescue wave.
 *
 * Proves, in a real browser, that:
 * - the desktop top bar (1280x800) keeps the document title clear of the
 *   action buttons and never pushes the page sideways, in English and in
 *   German, the longer language
 * - the sheet fits the canvas when the outline rail and the margin notes rail
 *   are open at the same time (no horizontal overflow)
 * - the margin notes drawer is an overlay below 900px, is closed by default
 *   there and never covers more than 75% of the viewport width
 * - the find & replace bar stays fully inside the viewport on a phone
 * - the export menu offers every format behind one button, the print behind
 *   them, and hands the focus back to its button after the choice
 * - the help dialog opens the keyboard shortcuts, which have no button of
 *   their own in the row
 * - the table context bar opens inside a table
 * - the PDF export writes a real PDF file (header, page tree, EOF marker)
 *
 * `--baseline` prints the measurements instead of asserting them, so the
 * "before" state can be documented honestly.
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

const OUT_DIR = path.resolve('proof-artifacts');
const DESKTOP = { width: 1280, height: 800 };
const MOBILE = { width: 390, height: 844 };
const PHONE_LANDSCAPE = { width: 852, height: 393 };
const BASELINE = process.argv.includes('--baseline');

const problems = [];

function check(condition, message) {
  if (!condition) {
    problems.push(message);
  }
}

/** Read the geometry that decides whether the chrome collides or clips. */
async function measure(page) {
  return page.evaluate(() => {
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      };
    };
    const title = document.querySelector('.ow-title-input');
    const actions = document.querySelector('.ow-topbar-actions');
    const canvas = document.querySelector('.ow-canvas-scroll');
    const sheet = document.querySelector('.ow-sheet');
    const drawer = document.querySelector('.ow-comments-rail');
    const findBar = document.querySelector('.ow-find-bar');
    const drawerBackdrop = document.querySelector('.ow-drawer-backdrop');
    return {
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      title: rect(title),
      actions: rect(actions),
      canvas: rect(canvas),
      sheet: rect(sheet),
      drawer: rect(drawer),
      findBar: rect(findBar),
      hasDrawerBackdrop: Boolean(drawerBackdrop),
      pageOverflowX: document.documentElement.scrollWidth > window.innerWidth,
      canvasOverflowX: canvas ? canvas.scrollWidth > canvas.clientWidth + 1 : false,
      canvasClientWidth: canvas ? canvas.clientWidth : 0,
      canvasScrollWidth: canvas ? canvas.scrollWidth : 0,
      topbarRows: (() => {
        const bar = document.querySelector('.ow-topbar');
        if (!bar) return 0;
        const tops = Array.from(
          bar.querySelectorAll('.ow-topbar-actions .ow-btn, .ow-segmented-btn, .ow-locale-btn'),
        ).map((el) => el.getBoundingClientRect().top);
        const rows = [];
        for (const top of tops) {
          if (!rows.some((row) => Math.abs(row - top) < 4)) rows.push(top);
        }
        return rows.length;
      })(),
      lang: document.documentElement.lang,
      exportButtonCount: document.querySelectorAll('.ow-topbar-actions .ow-btn').length,
      hasExportMenu: Boolean(document.querySelector('.ow-export-menu')),
      // The import menu shares the class of the export menu: it is not counted.
      exportMenuItems: document.querySelectorAll(
        '.ow-export-menu:not(.ow-import-menu) [role="menuitem"]',
      ).length,
      localeButtons: document.querySelectorAll('.ow-locale-btn').length,
      tableBar: document.querySelectorAll('.ow-table-bar').length,
      ribbonCollapsed: !document.querySelector('#ow-ribbon-panel'),
      keepText: document.querySelector('.ow-btn-keep span')?.textContent?.trim() ?? '',
      hasStatusViewSwitch: Boolean(document.querySelector('.ow-status-view-switch')),
      rulerLabels: Array.from(document.querySelectorAll('.ow-ruler-num')).map((n) => n.textContent?.trim()),
      typographyLabels: ['#ow-font-family', '#ow-font-size', '#ow-line-height'].map((sel) => {
        const s = document.querySelector(sel);
        return s ? s.options[s.selectedIndex]?.textContent?.trim() ?? '' : '';
      }),
      touchTargetMinHeight: Math.min(
        ...Array.from(
          document.querySelectorAll(
            '.ow-topbar .ow-btn, .ow-ribbon-tab, .ow-ribbon-collapse-btn, .ow-status-metrics-btn, .ow-status-zoom-btn',
          ),
        )
          .filter((el) => el.getBoundingClientRect().height > 0)
          .map((el) => el.getBoundingClientRect().height),
      ),
      topbarClientWidth: document.querySelector('.ow-topbar')?.clientWidth ?? 0,
      topbarScrollWidth: document.querySelector('.ow-topbar')?.scrollWidth ?? 0,
      topbarLastActionRight: (() => {
        const btns = Array.from(document.querySelectorAll('.ow-topbar-actions .ow-btn')).filter(
          (el) => el.getBoundingClientRect().width > 0,
        );
        return btns.length > 0 ? btns[btns.length - 1].getBoundingClientRect().right : 0;
      })(),
      collapseBtn: (() => {
        const btn = document.querySelector('.ow-ribbon-collapse-btn');
        if (!btn) return null;
        const r = btn.getBoundingClientRect();
        const svg = btn.querySelector('svg');
        const sr = svg ? svg.getBoundingClientRect() : null;
        return {
          width: r.width,
          height: r.height,
          svgWidth: sr ? sr.width : 0,
          svgHeight: sr ? sr.height : 0,
        };
      })(),
      visibleDocLines: (() => {
        const c = document.querySelector('.ow-canvas-scroll');
        if (!c) return 0;
        const cRect = c.getBoundingClientRect();
        return Array.from(document.querySelectorAll('.ow-prose h1, .ow-prose h2, .ow-prose p')).filter((el) => {
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.bottom > cRect.top + 4 && r.top < cRect.bottom - 4;
        }).length;
      })(),
      statusBarHeight: document.querySelector('.ow-statusbar')?.getBoundingClientRect().height ?? 0,
    };
  });
}

/** The top bar of one language on the desktop viewport. */
async function measureTopBarOf(browser, baseUrl, locale) {
  const context = await browser.newContext({ viewport: DESKTOP });
  try {
    const page = await context.newPage();
    seedLocalFlags(page, { locale });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ow-title-input');
    await page.waitForTimeout(250);
    return await measure(page);
  } finally {
    await context.close();
  }
}

/**
 * Read the exported PDF the way a reader would: follow the cross reference
 * table, walk the object graph and collect the text of the page streams.
 * Nothing of the writer is reused, so the file is checked by a second reader.
 */
function verifyPdf(bytes) {
  const latin1 = bytes.toString('latin1');
  const startxrefMatch = /startxref\s+(\d+)/.exec(latin1);
  if (!startxrefMatch) throw new Error('the PDF has no startxref marker');

  const xrefOffset = Number(startxrefMatch[1]);
  if (latin1.slice(xrefOffset, xrefOffset + 4) !== 'xref') {
    throw new Error(`the cross reference table is not at ${xrefOffset}`);
  }

  const xrefBody = latin1.slice(xrefOffset);
  const sizeMatch = /^xref\s+0\s+(\d+)/.exec(xrefBody);
  if (!sizeMatch) throw new Error('the cross reference table has no object count');
  const objectCount = Number(sizeMatch[1]);

  const offsets = [];
  // The table starts with the subsection header and the free entry of object 0.
  const rows = xrefBody.split('\n').slice(3);
  for (let i = 0; i < objectCount - 1; i += 1) {
    const row = rows[i] ?? '';
    offsets.push(Number(row.slice(0, 10)));
  }

  const readObject = (number) => {
    const offset = offsets[number - 1];
    if (!Number.isFinite(offset)) return '';
    const body = latin1.slice(offset);
    const end = body.indexOf('endobj');
    return end === -1 ? body : body.slice(0, end);
  };

  const trailer = latin1.slice(latin1.lastIndexOf('trailer'));
  const rootMatch = /\/Root\s+(\d+)\s+0\s+R/.exec(trailer);
  if (!rootMatch) throw new Error('the trailer has no /Root entry');

  const catalog = readObject(Number(rootMatch[1]));
  const pagesRef = /\/Pages\s+(\d+)\s+0\s+R/.exec(catalog);
  if (!pagesRef) throw new Error('the catalog has no /Pages entry');

  const pagesObject = readObject(Number(pagesRef[1]));
  const kids = [...pagesObject.matchAll(/(\d+)\s+0\s+R/g)].map((match) => Number(match[1]));
  const countMatch = /\/Count\s+(\d+)/.exec(pagesObject);
  const pageCount = countMatch ? Number(countMatch[1]) : kids.length;

  const pages = kids.map((number) => {
    const page = readObject(number);
    const mediaBox = /\/MediaBox\s+\[([^\]]+)\]/.exec(page);
    const contentsRef = /\/Contents\s+(\d+)\s+0\s+R/.exec(page);
    const stream = contentsRef ? readObject(Number(contentsRef[1])) : '';
    const text = [...stream.matchAll(/\(((?:[^()\\]|\\.)*)\)\s*Tj/g)]
      .map((match) => match[1].replace(/\\([()\\])/g, '$1'))
      .join(' ');
    return {
      mediaBox: mediaBox ? mediaBox[1].trim() : null,
      text,
    };
  });

  return {
    objectCount,
    pageCount,
    pages,
    hasEof: latin1.trimEnd().endsWith('%%EOF'),
  };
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
    const report = {};

    // --- Desktop 1280x800 ------------------------------------------------
    const desktopContext = await browser.newContext({
      viewport: DESKTOP,
      acceptDownloads: true,
    });
    const page = await desktopContext.newPage();
    const runtimeErrors = collectRuntimeErrors(page);
    seedLocalFlags(page);
    await page.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await loadTemplate(page, 'Technical Specification');
    await page.waitForTimeout(250);

    report.desktop = await measure(page);

    // Both side rails open: the sheet must still fit the canvas.
    await page.click('#ow-ribbon-tab-review');
    await page.click('button[title="Toggle Margin Notes"]');
    await page.click('#ow-ribbon-tab-home');
    await page.waitForTimeout(300);
    report.desktopBothRails = await measure(page);
    await page.screenshot({
      path: path.join(OUT_DIR, BASELINE ? 'egm-baseline-desktop-1280x800.png' : 'egm-desktop-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // The export menu must open and list every format behind one button.
    await page.click('.ow-export-trigger');
    await page.waitForTimeout(200);
    report.desktopExportMenu = await measure(page);
    // The print stands behind the formats: one menu away, in reach of the page.
    report.printItem = await page.evaluate(() => {
      const menu = document.querySelector('.ow-export-menu:not(.ow-import-menu)');
      const items = [...menu.querySelectorAll('[role="menuitem"]')];
      const print = items.at(-1);
      const rect = print.getBoundingClientRect();
      return {
        label: print.textContent.trim(),
        count: items.length,
        open: !menu.hidden,
        visible: rect.width > 0 && rect.height > 0,
        enabled: !print.disabled,
        insideViewport: rect.bottom <= window.innerHeight && rect.right <= window.innerWidth,
      };
    });
    await page.screenshot({
      path: path.join(OUT_DIR, 'egm-export-menu-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // The PDF export must write a real PDF file.
    const downloadPromise = page.waitForEvent('download', { timeout: 20000 });
    await page.click('.ow-export-menu [role="menuitem"]:has-text(".pdf")');
    const download = await downloadPromise;
    const pdfPath = path.join(OUT_DIR, 'egm-export.pdf');
    await download.saveAs(pdfPath);
    const pdfBytes = fs.readFileSync(pdfPath);
    const verified = verifyPdf(pdfBytes);
    report.pdf = {
      file: path.basename(pdfPath),
      bytes: pdfBytes.length,
      header: pdfBytes.subarray(0, 8).toString('latin1'),
      hasEof: verified.hasEof,
      objectCount: verified.objectCount,
      pageCount: verified.pageCount,
      mediaBox: verified.pages[0]?.mediaBox ?? null,
      text: (verified.pages[0]?.text ?? '').slice(0, 240),
    };
    await page.waitForTimeout(250);

    // The choice must not cost the keyboard its place: the button of the menu
    // has the focus once the format is gone.
    report.focusAfterExport = await page.evaluate(
      () => document.activeElement?.classList.contains('ow-export-trigger') ?? false,
    );

    // The keyboard shortcuts stand behind the help: its dialog opens them.
    await page.click('button[aria-label="Help, workflow tips and keyboard shortcuts"]');
    await page.waitForSelector('#ow-help-title');
    await page.click('.ow-help-actions button:has-text("Show all keyboard shortcuts")');
    // A dialog that stays closed is a failed gate with its own words, not the
    // timeout of a wait.
    const shortcutsOpened = await page
      .waitForSelector('#ow-shortcuts-title', { timeout: 3000 })
      .then(() => true, () => false);
    report.helpToShortcuts = {
      shortcutsOpen: shortcutsOpened,
      helpStillOpen: await page.evaluate(() => Boolean(document.querySelector('#ow-help-title'))),
    };
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#ow-shortcuts-title'));

    // A table needs the floating context bar.
    await page.click('#ow-ribbon-tab-insert');
    await page.click('.ow-prose p >> nth=0');
    await page.keyboard.press('End');
    await page.click('button[title="Insert 3×3 Table"]');
    await page.waitForTimeout(400);
    report.tableBar = await measure(page);
    await page.screenshot({
      path: path.join(OUT_DIR, 'egm-table-bar-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // The link is edited in a panel, not in a browser prompt.
    await page.locator('.ow-prose p').first().dblclick();
    await page.waitForTimeout(150);
    await page.click('button[title="Insert Link"]');
    await page.waitForSelector('.ow-link-panel');
    report.linkPanel = await page.evaluate(() => {
      const panel = document.querySelector('.ow-link-panel');
      const rect = panel?.getBoundingClientRect();
      return {
        visible: Boolean(panel && rect && rect.width > 0),
        insideViewport: Boolean(rect && rect.left >= 0 && rect.right <= window.innerWidth),
        hasInput: Boolean(panel?.querySelector('input')),
      };
    });
    await page.fill('.ow-link-input', 'https://example.org/handbook');
    await page.screenshot({
      path: path.join(OUT_DIR, 'egm-link-panel-1280x800.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await page.click('.ow-link-panel .ow-btn:has-text("Apply")');
    await page.waitForTimeout(250);
    report.linkApplied = await page.evaluate(
      () => document.querySelectorAll('.ow-prose a[href="https://example.org/handbook"]').length,
    );

    // German is the longer language: its row is the tighter one.
    report.desktopDe = await measureTopBarOf(browser, server.baseUrl, 'de');

    // --- Mobile 390x844 ---------------------------------------------------
    const mobileContext = await browser.newContext({ viewport: MOBILE });
    const mobilePage = await mobileContext.newPage();
    const mobileErrors = collectRuntimeErrors(mobilePage);
    seedLocalFlags(mobilePage);
    await mobilePage.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await loadTemplate(mobilePage, 'Technical Specification');
    await mobilePage.waitForTimeout(300);

    report.mobile = await measure(mobilePage);
    await mobilePage.screenshot({
      path: path.join(OUT_DIR, BASELINE ? 'egm-baseline-mobile-portrait-390x844.png' : 'egm-mobile-portrait-390x844.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // Open the drawer and measure how much of the phone it takes.
    await mobilePage.click('#ow-ribbon-tab-review');
    await mobilePage.click('button[title="Toggle Margin Notes"]');
    await mobilePage.waitForTimeout(300);
    report.mobileDrawerOpen = await measure(mobilePage);
    await mobilePage.screenshot({
      path: path.join(OUT_DIR, BASELINE ? 'egm-baseline-mobile-drawer-390x844.png' : 'egm-mobile-drawer-390x844.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // Close the drawer again and open the find bar.
    await mobilePage.click('.ow-comments-rail .ow-mobile-only');
    await mobilePage.waitForTimeout(250);
    await mobilePage.click('#ow-ribbon-tab-home');
    await mobilePage.click('button[title="Find & Replace (Ctrl+F / Ctrl+H)"]');
    await mobilePage.waitForTimeout(300);
    report.mobileFind = await measure(mobilePage);
    await mobilePage.screenshot({
      path: path.join(OUT_DIR, BASELINE ? 'egm-baseline-mobile-find-390x844.png' : 'egm-mobile-find-390x844.png'),
      animations: 'disabled',
      caret: 'hide',
    });

    // --- Phone Landscape 852x393 -----------------------------------------
    const landscapeContext = await browser.newContext({ viewport: PHONE_LANDSCAPE });
    const landscapePage = await landscapeContext.newPage();
    const landscapeErrors = collectRuntimeErrors(landscapePage);
    seedLocalFlags(landscapePage);
    await landscapePage.goto(server.baseUrl, { waitUntil: 'networkidle' });
    await loadTemplate(landscapePage, 'Technical Specification');
    await landscapePage.waitForTimeout(300);
    report.phoneLandscape = await measure(landscapePage);
    await landscapePage.screenshot({
      path: path.join(OUT_DIR, BASELINE ? 'egm-baseline-phone-landscape-852x393.png' : 'egm-phone-landscape-852x393.png'),
      animations: 'disabled',
      caret: 'hide',
    });
    await landscapePage.click('.ow-locale-btn:has-text("DE")');
    await landscapePage.waitForTimeout(150);
    report.phoneLandscapeDe = await measure(landscapePage);

    console.log(JSON.stringify(report, null, 2));

    if (BASELINE) {
      console.log('[EGM-PROOF] BASELINE (measurements only)');
      await browser.close().catch(() => {});
      server.stop();
      return;
    }

    // --- Assertions -------------------------------------------------------
    const d = report.desktop;
    const both = report.desktopBothRails;
    // Nine buttons are the budget of the row at 1280 px: the privacy switch
    // and the Clear count against it as much as the export and the help.
    const oneRow = (bar, name, lang) => {
      // The German labels are the longer ones: the row is only measured for them
      // when the page opened in German.
      check(bar.lang === lang, `${name}top bar was measured in "${bar.lang}", not in "${lang}"`);
      check(bar.title && bar.title.width >= 24, `${name}title input squeezed below 24px`);
      // The title and the actions share one row as long as they fit next to
      // each other; then only the horizontal gap matters.
      const sameRow = bar.actions.top < bar.title.bottom - 1;
      if (sameRow) {
        check(
          bar.title.right <= bar.actions.left + 0.5,
          `${name}title overlaps the action buttons by ${(bar.title.right - bar.actions.left).toFixed(1)}px`,
        );
      } else {
        check(bar.title.bottom <= bar.actions.top + 0.5, `${name}title row overlaps the action row vertically`);
      }
      check(bar.topbarRows <= 1, `${name}top bar wraps into ${bar.topbarRows} rows`);
      check(
        bar.exportButtonCount <= 9,
        `${name}top bar carries ${bar.exportButtonCount} buttons, more than the nine of one row — a further tool goes behind a menu`,
      );
    };
    oneRow(d, '', 'en');
    oneRow(report.desktopDe, 'German ', 'de');
    check(!d.pageOverflowX, 'desktop page overflows horizontally');
    check(d.localeButtons === 2, 'DE/EN language toggle is missing');
    check(!both.canvasOverflowX, 'sheet overflows the canvas when both rails are open');
    check(!both.pageOverflowX, 'page overflows horizontally with both rails open');
    check(d.keepText.length >= 2, 'TopBar Keep button lacks visible text label');
    check(!d.hasStatusViewSwitch, 'StatusBar duplicates TopBar view mode switcher');
    check(
      d.rulerLabels[0] === '1' && d.rulerLabels.filter((l) => l === '1').length === 1,
      `Ruler has duplicate or wrong leading 1 label: ${JSON.stringify(d.rulerLabels)}`,
    );
    check(
      d.typographyLabels.every((label) => label && label !== 'Default' && label !== 'Standard'),
      `Typography dropdown still shows unresolved Default label: ${JSON.stringify(d.typographyLabels)}`,
    );

    const m = report.mobile;
    check(m.drawer === null, 'margin notes drawer is open by default on a phone');
    check(m.ribbonCollapsed, 'mobile portrait ribbon should start collapsed so canvas stays visible');
    check(
      m.touchTargetMinHeight >= 43.5,
      `mobile primary touch target height fell below 44px: ${m.touchTargetMinHeight}px`,
    );
    check(m.visibleDocLines >= 2, `mobile portrait shows only ${m.visibleDocLines} document blocks`);
    const pl = report.phoneLandscape;
    const plDe = report.phoneLandscapeDe;
    check(pl.ribbonCollapsed, 'phone landscape ribbon should auto-collapse at <=500px height');
    check(pl.title && pl.title.width >= 100, `phone landscape squeezed title input to ${pl.title?.width}px`);
    check(!pl.pageOverflowX, 'phone landscape overflows horizontally');
    check(
      pl.topbarScrollWidth <= pl.topbarClientWidth + 1 &&
        pl.topbarLastActionRight <= PHONE_LANDSCAPE.width + 0.5,
      `phone landscape topbar clips/overflows right edge (scroll=${pl.topbarScrollWidth}, client=${pl.topbarClientWidth}, lastRight=${pl.topbarLastActionRight})`,
    );
    check(
      plDe &&
        plDe.topbarScrollWidth <= plDe.topbarClientWidth + 1 &&
        plDe.topbarLastActionRight <= PHONE_LANDSCAPE.width + 0.5,
      `German phone landscape topbar clips/overflows right edge (scroll=${plDe?.topbarScrollWidth}, client=${plDe?.topbarClientWidth}, lastRight=${plDe?.topbarLastActionRight})`,
    );
    check(
      pl.collapseBtn &&
        pl.collapseBtn.width >= 30 &&
        pl.collapseBtn.height >= 26 &&
        pl.collapseBtn.svgWidth >= 12 &&
        pl.collapseBtn.svgHeight >= 12,
      `phone landscape ribbon collapse button chevron squished: ${JSON.stringify(pl.collapseBtn)}`,
    );
    check(
      pl.canvas && pl.canvas.height >= 190 && pl.visibleDocLines >= 2,
      `phone landscape leaves insufficient canvas (${pl.canvas?.height}px, ${pl.visibleDocLines} blocks)`,
    );
    const open = report.mobileDrawerOpen;
    const drawerShare = open.drawer ? open.drawer.width / MOBILE.width : 1;
    check(drawerShare <= 0.75, `margin notes drawer covers ${(drawerShare * 100).toFixed(0)}% of the phone`);
    check(open.hasDrawerBackdrop, 'margin notes drawer has no modal backdrop');
    const find = report.mobileFind;
    check(find.findBar !== null, 'find & replace bar is missing on a phone');
    if (find.findBar) {
      check(find.findBar.left >= -0.5, 'find & replace bar is clipped on the left');
      check(
        find.findBar.right <= MOBILE.width + 0.5,
        `find & replace bar is clipped on the right (${find.findBar.right} > ${MOBILE.width})`,
      );
    }

    const menu = report.desktopExportMenu;
    check(
      menu.exportMenuItems >= 7,
      `the export menu lists ${menu.exportMenuItems} items: six formats and the print`,
    );

    // The row stays short because the print and the shortcuts moved behind a
    // menu and a dialog: both must still be reached from the bar.
    const print = report.printItem;
    check(
      print.open && print.visible && print.enabled && print.insideViewport,
      `the print is not in reach behind the export button: ${JSON.stringify(print)}`,
    );
    check(print.label === 'Print', `the last item of the export menu is "${print.label}" instead of the print`);
    check(report.focusAfterExport, 'choosing a format leaves the keyboard focus on the body of the page');
    const via = report.helpToShortcuts;
    check(via.shortcutsOpen, 'the help dialog does not open the keyboard shortcuts');
    check(!via.helpStillOpen, 'the help dialog stays open above the keyboard shortcuts');

    check(report.pdf.header.startsWith('%PDF-1.4'), 'the exported file is not a PDF');
    check(report.pdf.hasEof, 'the exported PDF has no EOF marker');
    check(report.pdf.pageCount >= 1, 'the exported PDF has no page');
    check(report.pdf.mediaBox === '0 0 595.28 841.89', 'the exported PDF has no A4 page box');
    check(
      report.pdf.text.includes('Specification'),
      `the exported PDF carries no document text: ${report.pdf.text}`,
    );

    check(report.tableBar.tableBar === 1, 'the table context bar does not appear in a table');

    check(report.linkPanel?.visible, 'the link panel does not open');
    check(report.linkPanel?.insideViewport, 'the link panel leaves the viewport');
    check(report.linkApplied >= 1, 'the link panel does not write the link into the document');

    if (runtimeErrors.length > 0) {
      problems.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }
    if (mobileErrors.length > 0) {
      problems.push(`mobile runtime errors: ${mobileErrors.join(' | ')}`);
    }
    if (landscapeErrors.length > 0) {
      problems.push(`phone landscape runtime errors: ${landscapeErrors.join(' | ')}`);
    }

    if (problems.length > 0) {
      throw new Error(`EGM rescue proof failed:\n - ${problems.join('\n - ')}`);
    }

    console.log('[EGM-PROOF] PASS');
    await desktopContext.close();
    await mobileContext.close();
    await landscapeContext.close();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[EGM-PROOF] FAIL:', err.message || err);
  process.exit(1);
});
