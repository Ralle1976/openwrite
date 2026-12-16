/**
 * scripts/help-walkthrough-steps.mjs — what each still of a walkthrough shows
 *
 * A step is what the reader does, and the still is taken once the step is done.
 * `run` works the German app through its own controls and stops the film when
 * the app does not reach the state the caption names. `shows` is the control or
 * the place the caption talks about: it is ringed in the still. The captions
 * stand in src/core/helpWalkthroughs.mjs, in the same order. The films of the
 * Pro features, the page setup and the formulas of a table, stand in
 * help-walkthrough-steps-pro.mjs.
 */
import assert from 'node:assert/strict';
import { loadTemplate } from './browser-harness.mjs';
export const FILMS = {
  'track-changes': {
    posterStep: 4,
    steps: [
      {
        shows: null,
        async run(page) {
          await loadTemplate(page, 'Beratungsvertrag (Review-Modus)', '.ow-prose ins[data-change-id]');
          await page.waitForSelector('.ow-change-card');
        },
      },
      {
        shows: '.ow-prose p:has-text("24.500 EUR")',
        async run(page) {
          await counts(page, '.ow-prose ins[data-change-id]', 3);
          await counts(page, '.ow-prose del[data-change-id]', 2);
        },
      },
      {
        shows: '.ow-prose ins[data-change-id]:has-text("Vertreten durch")',
        async run(page) {
          assert.equal(
            await page.locator('.ow-topbar-track-btn').getAttribute('aria-pressed'),
            'true',
            'the recording has to run before new text is marked',
          );
          await page.locator('.ow-changes-rail input[aria-label="Autor"]').fill('Erika Muster');
          await clickLineEnd(page, '.ow-prose p:has-text("Vertragspartner")');
          await page.keyboard.type(' Vertreten durch die Geschäftsführung.');
          await page.waitForSelector('.ow-prose ins[data-change-id]:has-text("Vertreten durch")');
        },
      },
      {
        shows: 'aside.ow-changes-rail',
        async run(page) {
          await counts(page, '.ow-change-card', 6);
          const authors = new Set(await page.locator('.ow-comment-author').allTextContents());
          assert.equal(authors.size, 3, 'every author of the changes is named in the list');
        },
      },
      {
        shows: '.ow-prose p:has-text("22.900 EUR")',
        async run(page) {
          await cardAction(page, 'Vertreten durch', 'Ablehnen');
          await cardAction(page, '24.500 EUR', 'Annehmen');
          await cardAction(page, '22.900 EUR', 'Annehmen');
          await page.waitForFunction(() => document.querySelectorAll('.ow-change-card').length === 3);
          await counts(page, '.ow-prose p:has-text("Vertragspartner") ins', 0);
          await counts(page, '.ow-prose p:has-text("22.900 EUR") ins, .ow-prose p:has-text("22.900 EUR") del', 0);
        },
      },
    ],
  },

  'mail-merge': {
    posterStep: 4,
    steps: [
      {
        shows: null,
        async run(page) {
          await loadTemplate(page, 'Serienbrief + Muster-CSV', '.ow-merge-bar');
        },
      },
      {
        shows: '.ow-merge-source',
        async run(page) {
          await page.click('.ow-import-trigger');
          await page
            .locator('.ow-import-menu:not([hidden]) button', { hasText: 'Serienbrief-Quelle' })
            .click();
          await page.waitForSelector('.ow-modal.ow-merge-modal');
          await page
            .locator('.ow-merge-controls button', { hasText: 'Beispiel-Liste' })
            .first()
            .click();
          await page.waitForSelector('.ow-merge-summary');
          assert.equal(
            (await page.locator('.ow-merge-summary').textContent()).trim(),
            '4 Datensätze, 8 Felder',
          );
        },
      },
      {
        shows: '.ow-merge-bar',
        async run(page) {
          await page.keyboard.press('Escape');
          await page.waitForSelector('.ow-merge-modal', { state: 'detached' });
          assert.equal(
            (await page.locator('.ow-merge-bar .ow-find-count').textContent()).trim(),
            'Datensatz 1 von 4',
          );
        },
      },
      {
        shows: '.ow-paged-stack .ow-page-card',
        async run(page) {
          // The template switches the live preview on; the paged view is where it shows.
          assert.equal(
            await page.locator('.ow-merge-step button[aria-pressed]').getAttribute('aria-pressed'),
            'true',
            'the live preview has to be on',
          );
          await page.locator('.ow-segmented-btn', { hasText: 'Seitenansicht' }).click();
          await page.waitForSelector('.ow-paged-stack .ow-page-card');
          await page.waitForSelector('.ow-paged-stack .ow-page-card :has-text("Musterbau Nord GmbH")');
        },
      },
      {
        shows: '.ow-merge-bar .ow-find-count',
        async run(page) {
          await page.click('.ow-merge-step button[title="Nächster Datensatz"]');
          await page.waitForFunction(() =>
            document.querySelector('.ow-merge-bar .ow-find-count')?.textContent?.includes('2 von 4'),
          );
          await page.waitForSelector('.ow-paged-stack .ow-page-card :has-text("Alpenblick Logistik AG")');
        },
      },
    ],
  },
};
