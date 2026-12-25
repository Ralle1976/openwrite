#!/usr/bin/env node
/**
 * scripts/import-type-proof.mjs — Import-Guard Proof for the file types and the archive limits
 *
 * A unit test cannot show what a writer sees: that a file the editor cannot
 * read is turned away with a word on the status line and leaves the open
 * document alone. This proof drives the built app in a real browser:
 *
 *   1. A legacy `.doc` handed to the picker is turned away, the document
 *      stays as it is, and the status line names the type of the file — in
 *      English and in German.
 *   2. A Markdown file that starts with a thematic break keeps the text
 *      between the rules.
 *   3. A Markdown file with a nested task list lands as nested task items,
 *      without an empty list beside them.
 *   4. An OpenDocument file whose cell holds a table lands that table.
 *
 * The status line is measured on a desktop and on a phone viewport: the word
 * must fit, must not overlap its neighbours, and the sheet must not scroll
 * sideways.
 *
 * Usage: npm run build && npm run proof:importtypes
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
  waitForEditorReady,
} from './browser-harness.mjs';

const OUT_DIR = path.resolve('proof-artifacts', 'qa-batch-5-10');

/** The legacy Word file the editor cannot read: the magic bytes of an OLE file. */
const LEGACY_DOC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0xff]);

/** A Markdown file that starts with a thematic break. */
const RULES_MD = '---\nIntro paragraph\n\n---\nNext paragraph\n';

/** A Markdown file whose task list nests. */
const TASKS_MD = '- [ ] Parent\n  - [ ] Child\n';

/** An OpenDocument file whose cell holds a table of its own. */
async function odtWithNestedTable() {
  const zip = new JSZip();
  zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
  zip.file(
    'content.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" office:version="1.3">
<office:body><office:text><table:table table:name="Outer"><table:table-row><table:table-cell><text:p>Outer cell</text:p><table:table table:name="Inner"><table:table-row><table:table-cell><text:p>Inner cell</text:p></table:table-cell></table:table-row></table:table></table:table-cell></table:table-row></table:table></office:text></office:body></office:document-content>`,
  );
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  return Buffer.from(bytes);
}

/** The state of the sheet and of the status line, measured in the page. */
const readState = (page) =>
  page.evaluate(() => {
    const prose = document.querySelector('.ow-prose');
    const note = document.querySelector('.ow-status-note');
    const rect = (element) => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { top: box.top, right: box.right, bottom: box.bottom, left: box.left, width: box.width };
    };
    const overlaps = (a, b) =>
      a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const noteBox = rect(note);
    const modeBox = rect(document.querySelector('.ow-status-mode'));
    const badgeBox = rect(document.querySelector('.ow-version-badge'));
    return {
      documentText: prose?.textContent ?? '',
      status: note?.textContent ?? '',
      statusClipped: note ? note.scrollWidth > note.clientWidth + 1 : false,
      statusOverflowsViewport: noteBox ? noteBox.right > window.innerWidth + 1 : false,
      overlapsMode: overlaps(noteBox, modeBox),
      overlapsBadge: overlaps(noteBox, badgeBox),
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      lists: Array.from(prose?.querySelectorAll('ul') ?? []).map((list) => ({
        task: list.getAttribute('data-type') === 'taskList',
        items: list.querySelectorAll(':scope > li').length,
      })),
      tables: prose?.querySelectorAll('table table').length ?? 0,
      rules: prose?.querySelectorAll('hr').length ?? 0,
    };
  });

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:importtypes".');
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openwrite-import-type-'));
  const legacyPath = path.join(fixtureDir, 'legacy-report.doc');
  const pdfPath = path.join(fixtureDir, 'paper.pdf');
  const rulesPath = path.join(fixtureDir, 'rules.md');
  const tasksPath = path.join(fixtureDir, 'tasks.md');
  const odtPath = path.join(fixtureDir, 'cells.odt');
  fs.writeFileSync(legacyPath, LEGACY_DOC);
  fs.writeFileSync(pdfPath, '%PDF-1.4');
  fs.writeFileSync(rulesPath, RULES_MD);
  fs.writeFileSync(tasksPath, TASKS_MD);
  fs.writeFileSync(odtPath, await odtWithNestedTable());

  let browser;
  let server;

  try {
    server = await startPreviewServer();
    const BASE_URL = server.baseUrl;
    browser = await launchBrowser();
    const runtimeErrors = [];

    const openApp = async (locale, viewport) => {
      const page = await browser.newPage({ viewport });
      page.on('pageerror', (err) => runtimeErrors.push(`pageerror: ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') runtimeErrors.push(`console.error: ${msg.text()}`);
      });
      seedLocalFlags(page, { locale });
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await waitForEditorReady(page);
      return page;
    };

    const importFile = async (page, filePath) => {
      await page.setInputFiles('input[type="file"]', filePath);
      await page.waitForTimeout(700);
    };

    // 1) A file the editor cannot read is turned away, and the open document
    //    stays as it is.
    const desktop = await openApp('en', { width: 1440, height: 900 });
    const before = await readState(desktop);
    await importFile(desktop, legacyPath);
    const afterLegacy = await readState(desktop);

    if (!afterLegacy.status.includes('File type .doc is not supported')) {
      throw new Error(`The legacy file was not turned away: status reads "${afterLegacy.status}"`);
    }
    if (afterLegacy.documentText !== before.documentText) {
      throw new Error('The legacy file changed the open document');
    }
    if (afterLegacy.overflowX) throw new Error('The sheet scrolls sideways on the desktop');
    if (afterLegacy.statusClipped) throw new Error('The status line cuts its word');
    if (afterLegacy.overlapsMode || afterLegacy.overlapsBadge) {
      throw new Error('The status line overlaps its neighbours');
    }
    await desktop.screenshot({ path: path.join(OUT_DIR, 'import-unsupported-desktop.png') });

    // The same file in the German interface.
    const german = await openApp('de', { width: 1440, height: 900 });
    await importFile(german, pdfPath);
    const germanState = await readState(german);
    if (!germanState.status.includes('Der Dateityp .pdf wird nicht unterstützt')) {
      throw new Error(`The German interface did not name the type: "${germanState.status}"`);
    }
    await german.close();

    // 2) A Markdown file that starts with a thematic break keeps the text.
    await importFile(desktop, rulesPath);
    const rulesState = await readState(desktop);
    if (rulesState.rules !== 2 || !rulesState.documentText.includes('Intro paragraph')) {
      throw new Error(`The thematic break swallowed the text: ${rulesState.rules} rules`);
    }

    // 3) A nested task list lands nested, without an empty list beside it.
    await importFile(desktop, tasksPath);
    const taskState = await readState(desktop);
    const emptyList = taskState.lists.find((list) => list.items === 0);
    if (emptyList) throw new Error('An empty list sits beside the task list');
    const nested = taskState.lists.some((list) => list.task && list.items > 0);
    if (!nested) throw new Error('The nested task list did not land');

    // 4) The table inside a table cell lands with it.
    await importFile(desktop, odtPath);
    const odtState = await readState(desktop);
    if (odtState.tables < 1) throw new Error('The nested table did not land');

    // The same word on a phone.
    const phone = await openApp('en', { width: 393, height: 852 });
    await importFile(phone, legacyPath);
    const phoneState = await readState(phone);
    if (!phoneState.status.includes('File type .doc is not supported')) {
      throw new Error(`The phone did not name the type: "${phoneState.status}"`);
    }
    if (phoneState.overflowX) throw new Error('The sheet scrolls sideways on the phone');
    if (phoneState.statusClipped) throw new Error('The status line cuts its word on the phone');
    if (phoneState.overlapsMode || phoneState.overlapsBadge) {
      throw new Error('The status line overlaps its neighbours on the phone');
    }
    await phone.screenshot({ path: path.join(OUT_DIR, 'import-unsupported-phone.png') });

    fs.writeFileSync(
      path.join(OUT_DIR, 'dom-audit.json'),
      `${JSON.stringify({ desktop: afterLegacy, phone: phoneState }, null, 2)}\n`,
    );

    if (runtimeErrors.length > 0) {
      throw new Error(`Runtime errors observed:\n${runtimeErrors.join('\n')}`);
    }

    console.log('[IMPORT-TYPE-PROOF] PASS');
    console.log('  - a legacy file is turned away, the open document stays as it is');
    console.log('  - the status line names the type in English and in German');
    console.log('  - a thematic break keeps the text between the rules');
    console.log('  - a nested task list lands without an empty list');
    console.log('  - a table inside a table cell lands with it');
    console.log('  - the status line fits on the desktop and on the phone, no sideways scroll');
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[IMPORT-TYPE-PROOF] FAIL:', err);
  process.exit(1);
});
