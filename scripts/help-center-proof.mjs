#!/usr/bin/env node
/**
 * scripts/help-center-proof.mjs — Help Center Proof
 *
 * Proves, in a real browser on the built app, what the help center owes its
 * reader — on the desktop viewport and on a phone, in German and in English.
 * Every screenshot it names is written to proof-artifacts/help-center/.
 *
 *   tabs         Every tab opens without a console error and without a failed
 *                request, and the strip keeps its place while the reader
 *                switches and while a tab scrolls. Screenshot of each tab.
 *   legible      Every text inside the dialog reaches 4.5:1 against what is
 *                behind it, is 11 px or larger, is set in the font of the
 *                interface or of the keys, and no button cuts its label. On
 *                a phone every tab and the close button are targets of 44 px.
 *   in its box   Nothing inside the dialog reaches past it or the viewport,
 *                and the page does not scroll sideways.
 *   no backtick  A label of the interface or a key shows as code or as a key,
 *                never with the backticks the registry writes.
 *   reachable    The link to the offline help is inside the dialog before the
 *                reader scrolls, and a search that matches nothing clears with
 *                one button.
 *   films        Every walkthrough is there as poster, film and two caption
 *                tracks. A film rests on its poster until the reader starts
 *                it, and nothing turns on the poster meanwhile. Started, the
 *                film plays, is H.264 of 1280 x 800, is silent, is as long as
 *                its storyboard says, shows the captions of the page's
 *                language, and the server answers every film file. Screenshot
 *                of the first film playing. A chapter starts a film at its
 *                step, from its poster or out of a step, and leaves the caption
 *                of the step alone on it. Screenshot.
 *   offline      The offline help page opens from the server and from disk, on
 *                both viewports, legible, in the font of the interface, with no
 *                backtick; its first film plays with both caption tracks.
 *                Screenshot of each view.
 *
 * Usage: npm run build && npm run proof:help
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  collectRuntimeErrors,
  launchBrowser,
  seedLocalFlags,
  startPreviewServer,
} from './browser-harness.mjs';
import { auditContrast, auditOverflow, blame } from './help-proof-lib.mjs';
import { HELP_PAGE_FILES } from './build-help-pages.mjs';
import {
  checkChapterJump,
  checkFilm,
  checkFilmFiles,
  checkFilmServed,
  checkRestingFilm,
} from './help-center-films.mjs';
import { showFilm, showsPicture } from './help-proof-picture.mjs';
import {
  checkOfflinePage,
  checkPhoneTargets,
  findOtherFonts,
  measureHelpCenter,
  measureOfflineLink,
  measureStrip,
} from './help-center-checks.mjs';

const OUT_DIR = path.resolve('proof-artifacts/help-center');
const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};
const TABS = ['quickStart', 'features', 'shortcuts', 'videos'];
const HELP_BUTTON = {
  en: '.ow-topbar button[aria-label="Help, workflow tips and keyboard shortcuts"]',
  de: '.ow-topbar button[aria-label="Hilfe, Workflow-Tipps und Tastenkürzel"]',
};

const takeShot = (page, file) =>
  page.screenshot({ path: path.join(OUT_DIR, file), animations: 'disabled', caret: 'hide' });

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:help".');
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const problems = [];
  const report = [];
  const check = (ok, note, detail) => {
    if (!ok) problems.push(detail ? `${note}: ${detail}` : note);
  };

  let server;
  let browser;
  try {
    server = await startPreviewServer();
    browser = await launchBrowser();
    const runtimeErrors = [];
    const failedRequests = [];

    // Every page of the proof reports what the browser had to say about it.
    const openPage = async (viewport) => {
      const page = await browser.newPage({ viewport });
      runtimeErrors.push(collectRuntimeErrors(page));
      page.on('response', (response) => {
        if (response.status() >= 400) failedRequests.push(`${response.status()} ${response.url()}`);
      });
      page.on('requestfailed', (request) =>
        failedRequests.push(
          `failed ${request.url()} (${request.failure()?.errorText ?? 'no detail'})`,
        ),
      );
      return page;
    };
    const openApp = async (locale, viewport) => {
      const page = await openPage(viewport);
      seedLocalFlags(page, { locale });
      await page.goto(`${server.baseUrl}/`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.ow-prose[contenteditable="true"]');
      await page.click(HELP_BUTTON[locale]);
      await page.waitForSelector('.ow-help-center');
      return page;
    };
    const where = (locale, viewportName) =>
      `${locale} ${VIEWPORTS[viewportName].width}x${VIEWPORTS[viewportName].height}`;
    // The shot of a playing film shows its picture: the first film, in view, after the browser drew it.
    const checkPicture = async (page, file, note, selector = '.ow-help-video-card video') => {
      const box = await showFilm(page, selector);
      const shot = await takeShot(page, file);
      check(await showsPicture(browser, shot, box), `${note} film picture`, 'the film shows an empty box');
    };

    for (const locale of ['de', 'en']) {
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const page = await openApp(locale, viewport);
        const place = where(locale, viewportName);
        const tabTops = new Set();
        try {
          for (const tab of TABS) {
            await page.click(`#tab-${tab}`);
            // A label from the registry that is still on its way in would pass every check below.
            await page.waitForTimeout(120);
            const measured = await page.evaluate(measureHelpCenter);
            const contrast = await page.evaluate(auditContrast, '.ow-modal');
            const overflow = await page.evaluate(auditOverflow, { selector: '.ow-modal' });
            const note = `${place} ${tab}`;

            check(contrast.failures.length === 0, `${note} contrast`, JSON.stringify(contrast.failures));
            check(overflow.count === 0, `${note} overflow`, JSON.stringify(overflow.problems));
            check(
              measured.backticks === 0,
              `${note} backticks`,
              `${measured.backticks} backticks reached the page`,
            );
            check(measured.sideways <= 0, `${note} sideways`, `body scrolls ${measured.sideways}px sideways`);
            check(measured.clipped.length === 0, `${note} clipped`, measured.clipped.join(' | '));
            check(measured.smallestText >= 11, `${note} text size`, `${measured.smallestText}px`);
            check(measured.fontFamily.includes('Segoe UI'), `${note} font`, measured.fontFamily);
            // Nothing in the dialog is left to the browser's own font, and nothing is set in the font of the document.
            const fonts = await page.evaluate(findOtherFonts, '.ow-modal');
            check(fonts.length === 0, `${note} fonts`, fonts.join(' | '));
            tabTops.add(measured.tabTops[0]);
            if (viewportName === 'mobile') await checkPhoneTargets(page, check, note, measured);
            if (tab === 'quickStart') {
              const expected = `./${path.basename(HELP_PAGE_FILES[locale])}`;
              check(measured.offline.includes(expected), `${note} offline link`, measured.offline.join(', '));
              const link = await page.evaluate(measureOfflineLink);
              check(
                link !== null && link.above >= 0 && link.below >= 0,
                `${note} offline link in view`,
                JSON.stringify(link),
              );
              check(
                viewportName !== 'mobile' || link.height >= 44,
                `${note} offline link target`,
                `${link.height}px`,
              );
            }
            if (tab === 'videos') await checkRestingFilm(page, check, place);
            await takeShot(page, `${locale}-${viewportName}-${tab}.png`);
          }
          check(tabTops.size === 1, `${place} tab strip`, `moved: ${[...tabTops].join(' -> ')}`);

          // A long tab scrolls under the strip: the strip stays, the footer stays, the page does not.
          await page.click('#tab-features');
          await page.locator('.ow-help-details > summary').first().click();
          await page.locator('.ow-help-details[open]').first().scrollIntoViewIfNeeded();
          const pinned = await page.evaluate(measureStrip);
          check(pinned.top === 0 && pinned.scrolled > 0, `${place} strip pinned`, JSON.stringify(pinned));
          check(pinned.page <= 0, `${place} page sideways`, `${pinned.page}px`);
          await takeShot(page, `${locale}-${viewportName}-features-open.png`);

          // A search that matches nothing says so, and its own button clears it.
          await page.fill('.ow-help-search input', 'zz-no-feature-zz');
          const empty = await page.locator('.ow-help-empty').textContent();
          check(empty.trim().length > 0, `${place} empty search`, 'no answer to a search that matches nothing');
          await page.evaluate(() => {
            document.querySelector('.ow-modal-body').scrollTop = 0;
          });
          await takeShot(page, `${locale}-${viewportName}-features-empty.png`);
          await page.click('.ow-help-search-clear');
          const cleared = await page.evaluate(() => ({
            query: document.querySelector('.ow-help-search input').value,
            answer: document.querySelector('.ow-help-empty') !== null,
            features: document.querySelectorAll('.ow-help-feature-card').length,
          }));
          check(
            cleared.query === '' && !cleared.answer && cleared.features > 0,
            `${place} clear search`,
            JSON.stringify(cleared),
          );

          // The first film plays, and the captions of the page's language are on it.
          await page.click('#tab-videos');
          await checkFilm(page, locale, check, place);
          await checkPicture(page, `${locale}-${viewportName}-videos-playing.png`, place);
          await page.evaluate(() => document.querySelector('.ow-help-video-card video').pause());

          // A chapter starts a film that rests on its poster at that step, then one starts a film that plays.
          const chapter = await checkChapterJump(page, locale, check, place);
          check(
            viewportName !== 'mobile' || chapter >= 44,
            `${place} chapter target`,
            `${chapter}px`,
          );
          await takeShot(page, `${locale}-${viewportName}-videos-chapter.png`);
        } catch (err) {
          problems.push(`${place}: ${blame(err)}`);
        }
        await page.close();
      }
    }

    for (const locale of ['de', 'en']) {
      const file = path.basename(HELP_PAGE_FILES[locale]);
      for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
        const page = await openPage(viewport);
        const note = `${locale} ${file} ${viewportName}`;
        try {
          await checkOfflinePage(page, new URL(file, `${server.baseUrl}/`).href, check, note);
          await takeShot(page, `${locale}-${viewportName}-offline.png`);
        } catch (err) {
          problems.push(`${note}: ${blame(err)}`);
        }
        await page.close();
      }

      // From disk, as from a USB stick: no server between the page and its films.
      const fromDisk = await openPage(VIEWPORTS.desktop);
      const note = `${file} from disk`;
      try {
        const url = pathToFileURL(path.resolve('dist', file)).href;
        await checkOfflinePage(fromDisk, url, check, note);
        await checkFilm(fromDisk, locale, check, note, '.film');
        await checkPicture(fromDisk, `${locale}-desktop-offline-from-disk.png`, note, '.film video');
      } catch (err) {
        problems.push(`${note}: ${blame(err)}`);
      }
      await fromDisk.close();
    }

    // What the server and the build hold, beyond the one film that was played.
    const asker = await openPage(VIEWPORTS.desktop);
    await checkFilmServed(asker, server.baseUrl, check);
    await asker.close();
    checkFilmFiles(check, report);

    const errors = runtimeErrors.flat();
    check(errors.length === 0, 'runtime errors', errors.join(' | '));
    check(failedRequests.length === 0, 'failed requests', failedRequests.join(' | '));

    if (problems.length > 0) {
      throw new Error(`\n  - ${problems.join('\n  - ')}`);
    }
    console.log('[HELP-CENTER-PROOF] PASS');
    console.log(
      '  - 4 tabs x {1440x900, 390x844} x {de, en}: contrast >= 4.5:1, every text in the font of the interface, nothing past the dialog, no backtick, no failed request',
    );
    console.log('  - on the phone every tab and the close button are targets of 44 px');
    console.log('  - the tab strip keeps its place while switching and while a tab scrolls');
    console.log('  - the offline help link is in the dialog before scrolling; a search clears with one button');
    console.log(
      "  - every film plays with the captions of the page's language; the server answers all 16 film files",
    );
    console.log('  - a film rests on its poster; a chapter starts it at its step, with the caption of the step alone on it');
    for (const line of report) console.log(`  - ${line}`);
    console.log(`  - screenshots: ${path.relative(process.cwd(), OUT_DIR)}/`);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[HELP-CENTER-PROOF] FAIL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
