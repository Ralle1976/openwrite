#!/usr/bin/env node
/**
 * scripts/visual-proof-dark.mjs — Dark Mode / prefers-color-scheme visual proof
 *
 * Captures four screenshots of the editor in Dark Mode against the production
 * build (dist/):
 *   - Desktop 1440x900, Light Mode
 *   - Desktop 1440x900, Dark Mode (prefers-color-scheme: dark)
 *   - Smartphone 393x852, Light Mode
 *   - Smartphone 393x852, Dark Mode (prefers-color-scheme: dark)
 *
 * Uses the shared browser harness (vite preview + Chromium). OmniParser V2 is
 * not available on this node; verification is via read_file + rendered PNG.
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
const TAKE = (page, file) =>
  page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });

async function main() {
  const distIndex = path.resolve('dist', 'index.html');
  if (!fs.existsSync(distIndex)) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof".');
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let browser;
  let server;

  try {
    server = await startPreviewServer();
    const BASE_URL = server.baseUrl;
    browser = await launchBrowser();

    const shots = [
      { name: 'qa-dark-mode-desktop-light', viewport: { width: 1440, height: 900 }, scheme: 'light' },
      { name: 'qa-dark-mode-desktop-dark', viewport: { width: 1440, height: 900 }, scheme: 'dark' },
      { name: 'qa-dark-mode-smartphone-light', viewport: { width: 393, height: 852 }, scheme: 'light' },
      { name: 'qa-dark-mode-smartphone-dark', viewport: { width: 393, height: 852 }, scheme: 'dark' },
    ];

    for (const shot of shots) {
      const page = await browser.newPage({ viewport: shot.viewport });
      const runtimeErrors = collectRuntimeErrors(page);
      seedLocalFlags(page, { locale: 'en', skipTour: true });

      // Emulate the OS color scheme BEFORE navigating so the CSS media query
      // applies to the initial paint.
      if (shot.scheme === 'dark') {
        await page.emulateMedia({ colorScheme: 'dark' });
      }

      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await loadTemplate(page, 'Technical Specification');

      const darkIndicator = await page.evaluate(() => {
        const canvas = getComputedStyle(document.documentElement).backgroundColor;
        return { canvas };
      });
      // eslint-disable-next-line no-console
      console.log(
        `[VISUAL-PROOF-DARK] ${shot.name}: scheme=${shot.scheme} canvas=${darkIndicator.canvas}`,
      );

      if (runtimeErrors.length > 0) {
        throw new Error(
          `Runtime errors observed for ${shot.name}:\n${runtimeErrors.join('\n')}`,
        );
      }

      await TAKE(page, path.join(OUT_DIR, `${shot.name}.png`));
      await page.close();
    }

    console.log('[VISUAL-PROOF-DARK] PASS');
    for (const shot of shots) {
      console.log(`  - ${path.relative(process.cwd(), path.join(OUT_DIR, `${shot.name}.png`))}`);
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[VISUAL-PROOF-DARK] FAIL:', err);
  process.exit(1);
});
