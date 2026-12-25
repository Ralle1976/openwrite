#!/usr/bin/env node
/**
 * scripts/i18n-proof.mjs — DE/EN + TopBar-Clipping Proof
 *
 * For every locale (de, en) and every viewport (1327x900, 1280x800, 390x844)
 * it proves that:
 * - the editable document title is never overlapped by the action buttons
 *   ("New"/"Import") and never clipped out of the top bar
 * - the compact DE|EN switch really switches the interface language
 * - the legal footer shows the local-first notice plus the injected links
 *   and hides the links when the build injects no URL
 * - the status bar grows with the injected legal links instead of clipping
 *   the wrapped "OpenWrite Suite" link off at the bottom
 *
 * The build is produced twice: once with legal URLs injected, once without.
 * All URLs are relative paths, so no domain or IP is ever hardcoded.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import {
  collectRuntimeErrors,
  launchBrowser,
  seedLocalFlags,
  startPreviewServer,
} from './browser-harness.mjs';
import { clippedSelects } from './select-fit.mjs';

const OUT_DIR = path.resolve('proof-artifacts');
const LOCALE_STORAGE_KEY = 'openwrite:locale';
const TOUR_STORAGE_KEY = 'openwrite:tourSeen';

const VIEWPORTS = [
  { name: '1327x900', width: 1327, height: 900 },
  { name: '1280x800', width: 1280, height: 800 },
  { name: '390x844', width: 390, height: 844 },
];

const LEGAL_ENV = {
  VITE_LEGAL_IMPRINT_URL: '/imprint.html',
  VITE_LEGAL_PRIVACY_URL: '/datenschutz.html',
  VITE_HUB_URL: '/suite.html',
};

const LEGAL_LABELS = {
  de: { notice: 'Lokal im Browser', imprint: 'Impressum', privacy: 'Datenschutz', hub: 'OpenWrite Suite' },
  en: { notice: 'Local in browser', imprint: 'Imprint', privacy: 'Privacy Policy', hub: 'OpenWrite Suite' },
};

/** Run `vite build` with the given environment. */
function build(env) {
  return new Promise((resolve, reject) => {
    const viteBin = path.resolve('node_modules', 'vite', 'bin', 'vite.js');
    const child = spawn(process.execPath, [viteBin, 'build'], {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const output = [];
    child.stdout.on('data', (chunk) => output.push(chunk.toString()));
    child.stderr.on('data', (chunk) => output.push(chunk.toString()));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve(output.join(''));
      } else {
        reject(new Error(`vite build failed (${code}):\n${output.join('')}`));
      }
    });
  });
}

/** Measure the top bar geometry that matters for the clipping regression. */
async function measureTopbar(page) {
  return page.evaluate(() => {
    const input = document.querySelector('.ow-title-input');
    const actions = document.querySelector('.ow-topbar-actions');
    const left = document.querySelector('.ow-topbar-left');
    const buttons = Array.from(document.querySelectorAll('.ow-topbar-actions .ow-btn'));
    const newButton = buttons.find((btn) =>
      ['New', 'Neu'].includes(btn.textContent.trim()),
    );
    const importButton = buttons.find((btn) =>
      ['Import', 'Import'].includes(btn.textContent.trim()),
    );
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width, top: r.top, bottom: r.bottom };
    };
    return {
      title: rect(input),
      actions: rect(actions),
      left: rect(left),
      newButton: rect(newButton),
      importButton: rect(importButton),
      viewportWidth: window.innerWidth,
      pageOverflow: document.documentElement.scrollWidth > window.innerWidth,
      lang: document.documentElement.lang,
      localeButtons: Array.from(
        document.querySelectorAll('.ow-locale-btn'),
      ).map((btn) => ({
        label: btn.textContent.trim(),
        pressed: btn.getAttribute('aria-pressed'),
      })),
    };
  });
}

/** Assert that the title field is clear of the buttons and fully visible. */
function assertNoClipping(measure, viewportName, locale) {
  const problems = [];
  // On narrow viewports the top bar wraps: the action row then sits below the
  // title row, so only the viewport edge matters, not the horizontal gap.
  const sameRow =
    Boolean(measure.actions) &&
    Boolean(measure.title) &&
    measure.actions.top < measure.title.bottom - 1;

  if (!measure.title) {
    problems.push('title input not found');
  } else {
    if (measure.title.width < 24) {
      problems.push(`title input squeezed to ${measure.title.width.toFixed(1)}px`);
    }
    if (sameRow) {
      if (measure.title.right > measure.actions.left + 0.5) {
        problems.push(
          `title overlaps the action buttons by ${(measure.title.right - measure.actions.left).toFixed(1)}px`,
        );
      }
      if (measure.newButton && measure.title.right > measure.newButton.left + 0.5) {
        problems.push('title overlaps the "New" button');
      }
      if (measure.importButton && measure.title.right > measure.importButton.left + 0.5) {
        problems.push('title overlaps the "Import" button');
      }
    } else if (measure.title.bottom > measure.actions.top + 0.5) {
      problems.push('title row and action row overlap vertically');
    }
    if (measure.title.right > measure.viewportWidth + 0.5) {
      problems.push('title input is cut off at the viewport edge');
    }
  }
  if (measure.actions && measure.actions.right > measure.viewportWidth + 0.5) {
    problems.push('action buttons are cut off at the viewport edge');
  }
  if (measure.pageOverflow) {
    problems.push('horizontal page overflow');
  }
  if (problems.length > 0) {
    throw new Error(
      `TopBar clipping [${locale} @ ${viewportName}]: ${problems.join('; ')}\n` +
        JSON.stringify(measure, null, 2),
    );
  }
}

/** Assert that the status bar shows every child without clipping it. */
async function assertStatusBarNotClipping(page, viewportName, locale) {
  const problems = await page.evaluate(() => {
    const bar = document.querySelector('.ow-statusbar');
    if (!bar) return ['status bar not found'];
    const found = [];
    if (bar.scrollHeight > bar.clientHeight) {
      found.push(
        `vertical overflow of ${bar.scrollHeight - bar.clientHeight}px` +
          ` (scrollHeight ${bar.scrollHeight} > clientHeight ${bar.clientHeight})`,
      );
    }
    if (bar.scrollWidth > bar.clientWidth) {
      found.push(
        `horizontal overflow of ${bar.scrollWidth - bar.clientWidth}px` +
          ` (scrollWidth ${bar.scrollWidth} > clientWidth ${bar.clientWidth})`,
      );
    }
    const barRect = bar.getBoundingClientRect();
    for (const child of bar.children) {
      const rect = child.getBoundingClientRect();
      if (rect.top < barRect.top - 0.5 || rect.bottom > barRect.bottom + 0.5) {
        found.push(
          `${child.className || child.tagName} sticks ${rect.top < barRect.top ? 'above' : 'below'} the bar`,
        );
      }
    }
    return found;
  });
  if (problems.length > 0) {
    throw new Error(`StatusBar clipping [${locale} @ ${viewportName}]: ${problems.join('; ')}`);
  }
}

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" first.');
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let browser;
  try {
    await build(LEGAL_ENV);
    browser = await launchBrowser();
    const server = await startPreviewServer();
    const baseUrl = server.baseUrl;

    try {
      for (const locale of ['de', 'en']) {
        for (const viewport of VIEWPORTS) {
          const context = await browser.newContext({
            viewport: { width: viewport.width, height: viewport.height },
            locale: locale === 'de' ? 'de-DE' : 'en-US',
          });
          const page = await context.newPage();
          const runtimeErrors = collectRuntimeErrors(page);
          seedLocalFlags(page, { locale });

          await page.goto(baseUrl, { waitUntil: 'networkidle' });
          await page.waitForSelector('.ow-title-input');

          const measure = await measureTopbar(page);
          assertNoClipping(measure, viewport.name, locale);
          await assertStatusBarNotClipping(page, viewport.name, locale);

          // Expand the ribbon on mobile temporarily so every typography select
          // (Font, Font size, Line spacing) is measured alongside the zoom select.
          if (viewport.width <= 768) {
            await page.click('#ow-ribbon-tab-home');
          }
          const cutSelects = await clippedSelects(page, '.ow-select, .ow-typography-select', 4);
          if (cutSelects.length > 0) {
            throw new Error(
              `Select value cut off [${locale} @ ${viewport.name}]: ${JSON.stringify(cutSelects)}`,
            );
          }
          if (viewport.width <= 768) {
            await page.click('.ow-ribbon-collapse-btn');
          }

          if (measure.lang !== locale) {
            throw new Error(
              `Expected <html lang="${locale}">, got "${measure.lang}" (${viewport.name})`,
            );
          }

          // The legal footer must carry the local-first notice and the links.
          const legal = await page.evaluate(() => {
            const legalRegion = document.querySelector('.ow-status-legal');
            return {
              text: legalRegion ? legalRegion.textContent : '',
              links: Array.from(document.querySelectorAll('.ow-status-link')).map((a) => ({
                label: a.textContent.trim(),
                href: a.getAttribute('href'),
              })),
            };
          });
          const labels = LEGAL_LABELS[locale];
          if (!legal.text.includes(labels.notice)) {
            throw new Error(
              `Legal footer misses "${labels.notice}" [${locale} @ ${viewport.name}]: ${legal.text}`,
            );
          }
          for (const key of ['imprint', 'privacy']) {
            const link = legal.links.find((l) => l.label === labels[key]);
            if (!link) {
              throw new Error(
                `Legal footer misses the "${labels[key]}" link [${locale} @ ${viewport.name}]`,
              );
            }
          }

          // The language switch must really switch the interface.
          const other = locale === 'de' ? 'en' : 'de';
          await page.click(`.ow-locale-btn:has-text("${other.toUpperCase()}")`);
          await page.waitForFunction((expected) => document.documentElement.lang === expected, other);
          await page.click(`.ow-locale-btn:has-text("${locale.toUpperCase()}")`);
          await page.waitForFunction((expected) => document.documentElement.lang === expected, locale);
          // The language buttons animate their colour for 150ms; let the
          // transition finish so the screenshot stays byte-reproducible.
          await page.waitForTimeout(350);

          const shot = path.join(OUT_DIR, `i18n-${locale}-${viewport.name}.png`);
          await page.screenshot({ path: shot, caret: 'hide' });
          console.log(`  - ${path.relative(process.cwd(), shot)}`);

          if (runtimeErrors.length > 0) {
            throw new Error(`Runtime errors observed:\n${runtimeErrors.join('\n')}`);
          }
          await context.close();
        }
      }

      // The tour never blocks the document on initial startup and can be opened
      // via Help (?) -> "Tour neu starten" and skipped cleanly.
      const tourContext = await browser.newContext({ viewport: { width: 1327, height: 900 } });
      const tourPage = await tourContext.newPage();
      const tourErrors = collectRuntimeErrors(tourPage);
      seedLocalFlags(tourPage, { locale: 'de', skipTour: false });
      await tourPage.goto(baseUrl, { waitUntil: 'networkidle' });
      await tourPage.waitForSelector('.ow-prose[contenteditable="true"]');
      if (await tourPage.locator('#ow-tour-title').count()) {
        throw new Error('Tour modal blocked the document on initial startup');
      }
      await tourPage.click('button[aria-label="Hilfe, Workflow-Tipps und Tastenkürzel"]');
      await tourPage.waitForSelector('#ow-help-title');
      await tourPage.click('.ow-help-footer button:has-text("Tour neu starten")');
      await tourPage.waitForSelector('#ow-tour-title');

      const tourShot = path.join(OUT_DIR, 'i18n-de-tour.png');
      await tourPage.screenshot({ path: tourShot, caret: 'hide' });
      console.log(`  - ${path.relative(process.cwd(), tourShot)}`);

      const stepLabels = await tourPage.locator('.ow-tour-step-label').textContent();
      if (!stepLabels || !stepLabels.includes('1')) {
        throw new Error(`Tour does not report its step: "${stepLabels}"`);
      }
      await tourPage.click('.ow-modal-footer .ow-btn-primary');
      await tourPage.waitForTimeout(350);
      const secondStep = await tourPage.locator('.ow-tour-step-label').textContent();
      if (!secondStep || secondStep === stepLabels) {
        throw new Error('Tour does not advance to the next step');
      }
      await tourPage.click('.ow-modal-footer .ow-btn:has-text("Tour überspringen")');
      await tourPage.waitForSelector('#ow-tour-title', { state: 'detached' });
      const seen = await tourPage.evaluate((key) => window.localStorage.getItem(key), TOUR_STORAGE_KEY);
      if (seen !== '1') {
        throw new Error('Skipping the tour does not persist the "tour seen" flag');
      }
      if (tourErrors.length > 0) {
        throw new Error(`Runtime errors observed:\n${tourErrors.join('\n')}`);
      }
      await tourContext.close();

      // Without injected URLs the legal links must disappear entirely.
      await build({});
      const plainServer = await startPreviewServer();
      try {
        const plainContext = await browser.newContext({ viewport: { width: 1327, height: 900 } });
        const plainPage = await plainContext.newPage();
        seedLocalFlags(plainPage, { locale: 'de' });
        await plainPage.goto(plainServer.baseUrl, { waitUntil: 'networkidle' });
        await plainPage.waitForSelector('.ow-title-input');
        // The links to the project are always there; the legal ones come from
        // the build environment and must be gone without it.
        const legalLabels = [
          LEGAL_LABELS.de.imprint,
          LEGAL_LABELS.de.privacy,
          LEGAL_LABELS.de.hub,
        ];
        const links = await plainPage.evaluate(
          (labels) =>
            Array.from(document.querySelectorAll('.ow-status-link')).filter((a) =>
              labels.includes(a.textContent.trim()),
            ).length,
          legalLabels,
        );
        if (links !== 0) {
          throw new Error(
            `Legal links must stay hidden without VITE_LEGAL_* — found ${links} link(s)`,
          );
        }
        const notice = await plainPage.locator('.ow-status-local').textContent();
        if (!notice || !notice.includes('Lokal im Browser')) {
          throw new Error(`Local-first notice missing: "${notice}"`);
        }
        await plainContext.close();
      } finally {
        plainServer.stop();
      }
    } finally {
      server.stop();
    }

    console.log('[I18N-PROOF] PASS');
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

main().catch((err) => {
  console.error('[I18N-PROOF] FAIL:', err.message || err);
  process.exit(1);
});
