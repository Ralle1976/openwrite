#!/usr/bin/env node
/**
 * scripts/security-headers-proof.mjs — the app under its delivery headers
 *
 * The unit test reads the header configuration; this proof sends it. The built
 * app is served with the headers of `deploy/nginx/` and with the rules of
 * `dist/_headers`, and a browser walks the workflow under each: type, export a
 * PDF, open the help center, play a film, take it full screen, read the offline
 * help pages. A header that takes a feature away turns the proof red (#94).
 *
 *   npm run build && npm run proof:headers
 *   node scripts/security-headers-proof.mjs --base http://127.0.0.1:8080
 *       runs the same walk against a server that sets the headers itself
 *   node scripts/security-headers-proof.mjs --live https://example.org
 *       compares the headers a deployment answers with to deploy/nginx/;
 *       no browser, exit 1 on any difference
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
  seedLocalFlags,
  waitForEditorReady,
} from './browser-harness.mjs';
import { blame } from './help-proof-lib.mjs';
import { HELP_WALKTHROUGHS } from '../src/core/helpWalkthroughs.mjs';
import { walkthroughFiles } from '../src/core/helpContent.mjs';
import {
  DOCUMENT_PATHS,
  headersFileHeadersFor,
  nginxHeadersFor,
  readDeliveryConfig,
} from './security-headers.mjs';

const OUT_DIR = path.resolve('proof-artifacts/security-headers');
const DIST = path.resolve('dist');
const HELP_BUTTON = {
  en: '.ow-topbar button[aria-label="Help, workflow tips and keyboard shortcuts"]',
  de: '.ow-topbar button[aria-label="Hilfe, Workflow-Tipps und Tastenkürzel"]',
};
const OFFLINE_HELP = { en: '/help.html', de: '/hilfe.html' };
const RUNS = [
  { name: 'desktop-1440x900', locale: 'en', viewport: { width: 1440, height: 900 }, exportPdf: true },
  {
    name: 'phone-393x852',
    locale: 'de',
    viewport: { width: 393, height: 852 },
    hasTouch: true,
    isMobile: true,
  },
];
// `true`: the app needs the feature. `false`: the delivery switches it off.
const FEATURES = {
  fullscreen: true,
  'clipboard-read': true,
  'clipboard-write': true,
  camera: false,
  microphone: false,
  geolocation: false,
  payment: false,
  'local-fonts': false,
};
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.vtt': 'text/vtt',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const config = readDeliveryConfig();
const expected = (pathname) => nginxHeadersFor(pathname, config.nginxHeaders, config.nginxMap);
const problems = [];
let checks = 0;
const check = (ok, note, detail = '') => {
  checks += 1;
  if (!ok) problems.push(`${note}${detail ? `: ${detail}` : ''}`);
};

/** The headers of `expected(pathname)` that `response` lacks or carries differently. */
function differences(pathname, header) {
  return Object.entries(expected(pathname))
    .filter(([name, value]) => header(name.toLowerCase()) !== value)
    .map(([name, value]) => `${name} is "${header(name.toLowerCase()) ?? 'missing'}", want "${value}"`);
}

/** A static server for `dist/` on a free loopback port that sends what `headersFor` names. */
async function serveDist(headersFor) {
  const server = http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    let file = path.join(DIST, pathname);
    if (!file.startsWith(DIST + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(DIST, 'index.html');
    }
    const body = fs.readFileSync(file);
    const headers = {
      ...headersFor(pathname),
      'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream',
      'Accept-Ranges': 'bytes',
    };
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
    const from = range ? Number(range[1]) : 0;
    const to = range?.[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
    if (range) headers['Content-Range'] = `bytes ${from}-${to}/${body.length}`;
    headers['Content-Length'] = to - from + 1;
    response.writeHead(range ? 206 : 200, headers);
    response.end(body.subarray(from, to + 1));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

/**
 * The first film of `cards` plays and has its captions: what the media source
 * of a policy can take away. How the captions are drawn is `proof:help`'s job.
 */
async function checkPlayback(page, cards, place) {
  const selector = `${cards} video`;
  await page.locator(selector).first().scrollIntoViewIfNeeded();
  // The app starts a film from the button on its poster; an offline page has no script.
  const poster = page.locator(`${cards} .ow-help-play`).first();
  if (await poster.count()) await poster.click();
  else await page.evaluate((s) => document.querySelector(s).play(), selector);
  const playing = await page
    .waitForFunction(
      (s) => {
        const video = document.querySelector(s);
        const track = [...video.textTracks].find((t) => t.mode === 'showing');
        return video.currentTime > 0.5 && video.readyState >= 2 && track?.cues?.length > 0;
      },
      selector,
      { timeout: 15000 },
    )
    .then(() => true, () => false);
  check(playing, `${place} film plays with captions`);
}

/** The first film of `cards` goes full screen and comes back. */
async function checkFullscreen(page, cards, place) {
  const outcome = await page.evaluate(async (selector) => {
    const video = document.querySelector(selector);
    try {
      await video.requestFullscreen();
      const entered = document.fullscreenElement === video;
      await document.exitFullscreen();
      return entered ? 'ok' : 'the film did not take the screen';
    } catch (error) {
      return String(error);
    }
  }, `${cards} video`);
  check(outcome === 'ok', `${place} full screen`, outcome);
}

async function walk(browser, baseUrl, mode, run) {
  const place = `[${mode} ${run.name}]`;
  const context = await browser.newContext({
    viewport: run.viewport,
    hasTouch: run.hasTouch,
    isMobile: run.isMobile,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = collectRuntimeErrors(page);
  const policyNotes = [];
  page.on('console', (message) => {
    if (/Permissions[- ]Policy|Unrecognized feature|Content Security Policy/i.test(message.text())) {
      policyNotes.push(message.text());
    }
  });
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (!response.url().startsWith(baseUrl) || !DOCUMENT_PATHS.includes(pathname)) return;
    const diff = differences(pathname, (name) => response.headers()[name]);
    check(diff.length === 0, `${place} headers of ${pathname}`, diff.join('; '));
  });
  const shot = (name) => page.screenshot({ path: path.join(OUT_DIR, `${name}-${run.name}.png`) });

  try {
    seedLocalFlags(page, { locale: run.locale });
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await waitForEditorReady(page);
    await page.click('.ow-prose');
    await page.keyboard.type('Header proof. ');

    const allowed = await page.evaluate(
      (names) => Object.fromEntries(names.map((n) => [n, document.featurePolicy.allowsFeature(n)])),
      Object.keys(FEATURES),
    );
    for (const [feature, wanted] of Object.entries(FEATURES)) {
      check(allowed[feature] === wanted, `${place} ${feature}`, `allowed is ${allowed[feature]}`);
    }

    if (run.exportPdf) {
      await page.click('.ow-export-trigger');
      const download = page.waitForEvent('download', { timeout: 20000 });
      await page.click('.ow-export-menu [role="menuitem"]:has-text(".pdf")');
      const size = fs.statSync(await (await download).path()).size;
      check(size > 1000, `${place} PDF export`, `${size} bytes`);
    }

    await page.click(HELP_BUTTON[run.locale]);
    await page.waitForSelector('.ow-help-center');
    await page.click('#tab-videos');
    await checkPlayback(page, '.ow-help-video-card', `${place} app`);
    await checkFullscreen(page, '.ow-help-video-card', `${place} app`);
    await page.evaluate(() => document.querySelector('.ow-help-video-card video').pause());
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 0, `${place} no horizontal overflow`, `${overflow}px`);
    if (mode !== 'headers-file') await shot(`${mode}-help-videos`);

    await page.goto(`${baseUrl}${OFFLINE_HELP[run.locale]}`, { waitUntil: 'networkidle' });
    await checkPlayback(page, '.film', `${place} offline help`);
    await checkFullscreen(page, '.film', `${place} offline help`);

    check(errors.length === 0, `${place} no runtime errors`, errors.join(' | '));
    check(policyNotes.length === 0, `${place} no policy violations`, policyNotes.join(' | '));

    // Negative boundary: nobody may put the app into a frame.
    const framer = await context.newPage();
    await framer.setContent(`<iframe src="${baseUrl}/"></iframe>`, { waitUntil: 'load' });
    const framed = await Promise.all(
      framer.frames().slice(1).map((frame) => frame.locator('.ow-prose').count().catch(() => 0)),
    );
    check(framed.every((count) => count === 0), `${place} the app refuses to be framed`);
  } catch (error) {
    check(false, `${place} walk`, blame(error));
  } finally {
    await context.close();
  }
}

/**
 * The headers a deployment answers with, against the source of truth: the
 * pages, plus a hashed asset and a film. A server often has a `location` of
 * its own for those, and such a block drops or doubles the inherited headers.
 */
async function compareLive(origin) {
  const index = await (await fetch(new URL('/', origin))).text();
  const asset = /assets\/[^"']+\.js/.exec(index)?.[0];
  check(Boolean(asset), 'the index names a script asset');
  const files = [asset, walkthroughFiles(HELP_WALKTHROUGHS[0].id).video].filter(Boolean);
  for (const pathname of [...DOCUMENT_PATHS, ...files.map((file) => `/${file}`)]) {
    const response = await fetch(new URL(pathname, origin), { method: 'HEAD', redirect: 'manual' });
    const diff = differences(pathname, (name) => response.headers.get(name) ?? undefined);
    check(response.status === 200, `${pathname} status`, String(response.status));
    check(diff.length === 0, `${pathname} headers`, diff.join('; '));
  }
}

async function walkAll() {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:headers".');
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const external = argument('--base');
  const built = external ? '' : fs.readFileSync(path.join(DIST, '_headers'), 'utf8');
  const modes = external
    ? [['server', null]]
    : [
        ['nginx', expected],
        ['headers-file', (pathname) => headersFileHeadersFor(pathname, built)],
      ];
  const browser = await launchBrowser();
  try {
    for (const [mode, headersFor] of modes) {
      const server = external ? { baseUrl: external, stop: () => {} } : await serveDist(headersFor);
      try {
        for (const run of RUNS) await walk(browser, server.baseUrl, mode, run);
      } finally {
        server.stop();
      }
    }
  } finally {
    await browser.close();
  }
}

/**
 * The URL behind `flag`. A flag without one must not fall back to the local
 * walk: its PASS would read as a verified deployment.
 */
function argument(flag) {
  const at = process.argv.indexOf(flag);
  if (at === -1) return undefined;
  const value = process.argv[at + 1];
  if (!/^https?:\/\//.test(value ?? '')) throw new Error(`${flag} needs a URL, as in: ${flag} https://example.org`);
  return value.replace(/\/$/, '');
}

const unknown = process.argv.slice(2).filter((a) => a.startsWith('--') && a !== '--live' && a !== '--base');
if (unknown.length > 0) throw new Error(`Unknown argument: ${unknown.join(' ')}`);

const live = argument('--live');
await (live ? compareLive(live) : walkAll());
if (problems.length > 0) {
  console.error(`[FAIL] security header proof: ${problems.length} of ${checks} checks\n- ${problems.join('\n- ')}`);
  // Not `process.exit`: with sockets of `fetch` still closing, Node on Windows aborts there.
  process.exitCode = 1;
} else {
  console.log(`[PASS] security header proof: ${checks} checks`);
}
