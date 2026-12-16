/**
 * scripts/help-walkthrough-steps-pro.mjs — the steps of the walkthroughs about
 * the Pro features: the page setup and the formulas of a table
 *
 * The films of the document itself, and how a step works the app, are in
 * help-walkthrough-steps.mjs.
 */
import assert from 'node:assert/strict';
import { loadTemplate, waitForEditorReady } from './browser-harness.mjs';

const cell = (page, row, column) =>
  page.locator(`.ow-prose table tr:nth-child(${row}) td:nth-child(${column})`);

const TABLE = [
  ['Position', 'Betrag', 'Notiz'],
  ['Nord', '30', 'laufend'],
  ['Süd', '10', 'einmalig'],
  ['Ost', '20', 'laufend'],
  ['Summe', '', ''],
];

/** Types `TABLE` from the first cell; the caret ends in the empty cell under the numbers. */
async function typeTable(page) {
  const lastRow = TABLE.length - 1;
  for (const [r, row] of TABLE.entries()) {
    for (const [c, text] of row.entries()) {
      if (r === lastRow && c === 1) return;
      await page.keyboard.type(text);
      // Tab behind the last cell of a row opens the next row by itself.
      await page.keyboard.press('Tab');
    }
  }
}

const selectCell = (locator) => locator.click({ clickCount: 3 });

export const FILMS = {
  'page-setup-pro': {
    posterStep: 4,
    async prepare(page) {
      // A report with running text behind the dialog, without recorded changes.
      await loadTemplate(page, 'Quartals-Projektbericht', '.ow-prose table');
    },
    steps: [
      {
        shows: null,
        async run(page) {
          await page.click('#ow-ribbon-tab-layout');
          await page.click('#ow-ribbon-panel button[title="Seitenlayout, Kopf- und Fußzeilen"]');
          await page.waitForSelector('#ow-page-setup-title');
        },
      },
      {
        shows: '.ow-columns-grid',
        async run(page) {
          const columns = page.locator('.ow-columns-grid select');
          await columns.selectOption('2');
          assert.equal(await columns.inputValue(), '2');
          const divider = page.locator('label.ow-checkbox-row', { hasText: 'Trennlinie' }).locator(
            'input[type="checkbox"]',
          );
          await divider.check();
          assert.ok(await divider.isChecked());
        },
      },
      {
        shows: '.ow-watermark-grid',
        async run(page) {
          await page
            .locator('label.ow-checkbox-row', { hasText: 'Wasserzeichen anzeigen' })
            .locator('input[type="checkbox"]')
            .check();
          const text = page.locator('[aria-label="Wasserzeichentext"]');
          await text.fill('VERTRAULICH');
          assert.equal(await text.inputValue(), 'VERTRAULICH');
        },
      },
      {
        shows: '.ow-border-grid',
        async run(page) {
          await page
            .locator('label.ow-checkbox-row', { hasText: 'Seitenrand anzeigen' })
            .locator('input[type="checkbox"]')
            .check();
          const style = page.locator('select[aria-label="Linienart des Seitenrandes"]');
          await style.selectOption('dashed');
          assert.equal(await style.inputValue(), 'dashed');
          const colour = page.locator('input[type="color"][aria-label="Farbe des Seitenrandes"]');
          await colour.fill('#1f5e4b');
          assert.equal(await colour.inputValue(), '#1f5e4b');
        },
      },
    ],
  },

  'table-formulas': {
    posterStep: 3,
    async prepare(page) {
      await waitForEditorReady(page);
    },
    steps: [
      {
        shows: '.ow-prose table',
        async run(page) {
          await page.click('#ow-ribbon-tab-insert');
          await page.click('#ow-ribbon-panel button[title="3×3-Tabelle einfügen"]');
          await page.waitForSelector('.ow-prose table');
          await typeTable(page);
          assert.equal((await cell(page, 2, 2).textContent()).trim(), '30');
        },
      },
      {
        shows: '.ow-table-bar',
        async run(page) {
          await cell(page, 2, 3).click();
          await page.waitForSelector('.ow-table-bar');
        },
      },
      {
        shows: '.ow-table-bar .ow-tool-dropdown-menu:not([hidden])',
        async run(page) {
          await selectCell(cell(page, TABLE.length, 2));
          await page.waitForSelector('.ow-prose .selectedCell');
          await page.hover('.ow-table-bar button[title="Formel in Zelle einfügen"]');
          await page.waitForSelector('.ow-table-bar .ow-tool-dropdown-item:has-text("SUMME(OBEN)")', {
            state: 'visible',
          });
        },
      },
      {
        shows: '.ow-prose table tr:last-child td:nth-child(2)',
        async run(page) {
          await page.locator('.ow-table-bar .ow-tool-dropdown-item', { hasText: 'SUMME(OBEN)' }).click();
          // The menu opens on hover and would stay open under the resting pointer.
          await page.mouse.move(0, 0);
          assert.equal((await cell(page, TABLE.length, 2).textContent()).trim(), '60');
        },
      },
      {
        shows: '.ow-table-bar button[title="Aufsteigend sortieren (A→Z)"]',
        async run(page) {
          // The sort takes its column from a selected cell; the caret alone sorts the first column.
          await selectCell(cell(page, 2, 2));
          await page.click('.ow-table-bar button[title="Aufsteigend sortieren (A→Z)"]');
          await page.waitForFunction(
            () => document.querySelector('.ow-prose table tr:nth-child(2) td')?.textContent === 'Süd',
          );
          const amounts = await page
            .locator('.ow-prose table tr td:nth-child(2)')
            .allTextContents();
          assert.deepEqual(
            amounts.map((amount) => amount.trim()),
            ['10', '20', '30', '60'],
          );
          assert.equal(
            (await page.locator('.ow-prose table tr:first-child th').first().textContent()).trim(),
            'Position',
          );
        },
      },
    ],
  },
};
