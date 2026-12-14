#!/usr/bin/env node
/**
 * scripts/version-badge-proof.mjs — proves the status-bar version badge.
 *
 * - The production bundle contains the statically injected build identity
 *   (no unreplaced __APP_VERSION__ token, real version/sha/date literals).
 * - The badge renders `v<version> · <short sha>` with a build-date tooltip.
 * - At 1327x900 and 390x844 the badge stays inside the status bar and does
 *   not overlap any sibling element (it wraps cleanly on narrow screens).
 *
 * Run "npm run build" first; needs a locally installed Chrome or Edge.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import {
  collectRuntimeErrors,
  launchBrowser,
  seedLocalFlags,
  startPreviewServer,
  waitForEditorReady,
} from './browser-harness.mjs';

const OUT_DIR = path.resolve('proof-artifacts');

function expectedBuild() {
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  let sha = 'dev';
  try {
    const out = execSync('git rev-parse --short=7 HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    })
      .toString()
      .trim();
    if (/^[0-9a-f]{7}$/.test(out)) sha = out;
  } catch {
    // fall through with 'dev'
  }
  return { version: pkg.version, sha };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// Capture at the end state of every CSS transition, like the shared visual proof does:
// the notes rail is still closing when the mobile shot is taken.
const takeShot = (page, file) => page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });

async function checkViewport(page, size, label) {
  await page.setViewportSize(size);
  await page.waitForSelector('.ow-version-badge');

  const result = await page.evaluate(() => {
    const badge = document.querySelector('.ow-version-badge');
    const statusbar = document.querySelector('.ow-statusbar');
    const badgeRect = badge?.getBoundingClientRect();
    const barRect = statusbar?.getBoundingClientRect();
    const siblings = ['.ow-status-note', '.ow-status-mode', '.ow-select', '.ow-stats-anchor'].map(
      (selector) => {
        const el = document.querySelector(selector);
        return el ? { selector, rect: el.getBoundingClientRect() } : null;
      },
    );
    const overlaps = siblings
      .filter(
        (s) =>
          s &&
          s.rect.width > 0 &&
          s.rect.height > 0 &&
          badgeRect &&
          badgeRect.left < s.rect.right &&
          s.rect.left < badgeRect.right &&
          badgeRect.top < s.rect.bottom &&
          s.rect.top < badgeRect.bottom,
      )
      .map((s) => s.selector);
    return {
      text: badge?.textContent ?? '',
      tooltip: badge?.getAttribute('title') ?? '',
      aria: badge?.getAttribute('aria-label') ?? '',
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      insideBar:
        Boolean(badgeRect && barRect) &&
        badgeRect.left >= barRect.left &&
        badgeRect.right <= barRect.right &&
        badgeRect.top >= barRect.top &&
        badgeRect.bottom <= barRect.bottom,
      overlaps,
    };
  });

  assert(result.text.length > 0, `${label}: version badge is empty`);
  assert(!result.overflowX, `${label}: horizontal overflow detected`);
  assert(result.insideBar, `${label}: badge is not fully inside the status bar`);
  assert(
    result.overlaps.length === 0,
    `${label}: badge overlaps ${result.overlaps.join(', ')}`,
  );
  return result;
}

async function main() {
  const distIndex = path.resolve('dist', 'index.html');
  if (!fs.existsSync(distIndex)) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:version".');
  }

  const build = expectedBuild();
  const expectedLabel = `v${build.version} · ${build.sha}`;

  // Static injection proof: the bundle must carry the real literals and must
  // not contain an unreplaced define token.
  const assetDir = path.resolve('dist', 'assets');
  const jsFiles = fs.existsSync(assetDir)
    ? fs.readdirSync(assetDir).filter((f) => f.endsWith('.js'))
    : [];
  assert(jsFiles.length > 0, 'no dist/assets/*.js found — run "npm run build"');
  let bundle = '';
  for (const file of jsFiles) bundle += fs.readFileSync(path.join(assetDir, file), 'utf8');
  assert(!/__APP_VERSION__|__BUILD_SHA__|__BUILD_DATE__/.test(bundle),
    'unreplaced define token found in dist bundle');
  assert(bundle.includes(JSON.stringify(build.version)),
    `expected version literal ${JSON.stringify(build.version)} not found in bundle`);
  assert(bundle.includes(JSON.stringify(build.sha)),
    `expected sha literal ${JSON.stringify(build.sha)} not found in bundle`);
  assert(/"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(bundle),
    'expected build date literal not found in bundle');

  fs.mkdirSync(OUT_DIR, { recursive: true });

  let browser;
  let server;

  try {
    server = await startPreviewServer();
    const BASE_URL = server.baseUrl;
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1327, height: 900 } });
    const runtimeErrors = collectRuntimeErrors(page);
    // Pin the UI locale to `en` so the selectors match on any machine
    // (same precondition every other proof uses).
    await seedLocalFlags(page);

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await waitForEditorReady(page);

    const desktop = await checkViewport(page, { width: 1327, height: 900 }, 'desktop 1327x900');
    assert(desktop.text === expectedLabel,
      `desktop: badge text "${desktop.text}" != expected "${expectedLabel}"`);
    assert(/built \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC/.test(desktop.tooltip),
      `desktop: tooltip "${desktop.tooltip}" does not contain the build date`);
    const shotDesktop = path.join(OUT_DIR, '07-version-badge-desktop.png');
    await takeShot(page, shotDesktop);

    // Close the margin-notes rail first: with a note present it opens on load
    // and becomes a fixed overlay covering the status bar on mobile (same
    // precondition the shared visual proof uses for its mobile shot).
    await page.click('#ow-ribbon-tab-review');
    await page.click('button[title="Toggle Margin Notes"]');

    const mobile = await checkViewport(page, { width: 390, height: 844 }, 'mobile 390x844');
    assert(mobile.text === expectedLabel,
      `mobile: badge text "${mobile.text}" != expected "${expectedLabel}"`);
    const shotMobile = path.join(OUT_DIR, '08-version-badge-mobile.png');
    await takeShot(page, shotMobile);

    assert(runtimeErrors.length === 0,
      `Runtime errors observed:\n${runtimeErrors.join('\n')}`);

    console.log('[VERSION-BADGE-PROOF] PASS');
    console.log(`  - bundle injection: ${expectedLabel} + build date (0 unreplaced tokens)`);
    console.log(`  - ${path.relative(process.cwd(), shotDesktop)} (${desktop.text}, tooltip ok)`);
    console.log(`  - ${path.relative(process.cwd(), shotMobile)} (${mobile.text}, wraps clean)`);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[VERSION-BADGE-PROOF] FAIL:', err);
  process.exit(1);
});
