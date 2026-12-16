#!/usr/bin/env node
/**
 * scripts/browser-harness.mjs — Shared Playwright/Preview-Server Harness
 *
 * Single responsibility: bring up a local `vite preview` server on a free
 * loopback port and provide a Chromium instance for the proof scripts.
 *
 * All four proof scripts need exactly this setup; keeping one copy avoids
 * four drifting copies of the browser-fallback chain.
 */
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const HOST = '127.0.0.1';
const FALLBACK_PORT = 4179;
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const PERMANENT_LAUNCH_ERROR = /Executable doesn't exist|is not installed|Cannot find the browser/i;

export async function getFreePort(attempts = 5) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await new Promise((resolve, reject) => {
        const srv = net.createServer();
        srv.unref();
        srv.on('error', reject);
        srv.listen(0, HOST, () => {
          const addr = srv.address();
          const port = typeof addr === 'object' && addr ? addr.port : FALLBACK_PORT;
          srv.close(() => resolve(port));
        });
      });
    } catch (err) {
      lastError = err;
      await delay(250);
    }
  }
  throw lastError;
}

export async function waitForServer(url, output = [], timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not ready yet
    }
    await delay(200);
  }
  const detail = output.join('').trim();
  throw new Error(
    `Timed out waiting for preview server at ${url}` +
      (detail ? `\n--- preview server output ---\n${detail}` : ''),
  );
}

export async function launchBrowser(rounds = 3) {
  // Rasterization flags keep the rendered output reproducible: without them the
  // compositor occasionally emits ±1/255 single-channel antialiasing jitter,
  // which makes two runs of the same proof differ byte-wise.
  const args = [
    '--mute-audio',
    '--disable-lcd-text',
    '--font-render-hinting=none',
    '--force-color-profile=srgb',
    '--disable-partial-raster',
    '--hide-scrollbars',
  ];
  const attempts = [
    { headless: true, args },
    { headless: true, channel: 'chrome', args },
    { headless: true, channel: 'msedge', args },
  ];
  let lastError;
  for (let round = 0; round < rounds; round++) {
    for (const opts of attempts) {
      try {
        return await chromium.launch(opts);
      } catch (err) {
        lastError = err;
      }
    }
    if (PERMANENT_LAUNCH_ERROR.test(String(lastError?.message ?? lastError))) break;
    await delay(500 * (round + 1));
  }
  throw lastError;
}

/**
 * Start `vite preview` against the production build and wait until it serves.
 * Retries on port-bind races and surfaces server stdout/stderr on failure.
 * `outDir` points the server at another build folder, for a proof that must
 * not disturb `dist/`.
 */
export async function startPreviewServer({
  timeoutMs = 15000,
  attempts = 3,
  outDir = 'dist',
} = {}) {
  const viteBin = path.resolve('node_modules', 'vite', 'bin', 'vite.js');
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const port = await getFreePort();
    const baseUrl = `http://${HOST}:${port}`;
    const server = spawn(
      process.execPath,
      [viteBin, 'preview', '--outDir', outDir, '--port', String(port), '--strictPort', '--host', HOST],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const output = [];
    const capture = (chunk) => {
      output.push(chunk.toString());
      if (output.length > 20) output.shift();
    };
    server.stdout.on('data', capture);
    server.stderr.on('data', capture);
    try {
      await waitForServer(baseUrl, output, timeoutMs);
      return {
        baseUrl,
        stop: () => server.kill('SIGTERM'),
      };
    } catch (err) {
      server.kill('SIGTERM');
      lastError = err;
      await delay(500);
    }
  }
  throw lastError;
}

/**
 * Seed the localStorage flags the app reads on boot:
 * - `openwrite:tourSeen` skips the first-run tour, so the proofs drive the
 *   editor and not a modal
 * - `openwrite:locale` pins the interface language, so a proof never depends
 *   on the browser language of the machine that runs it
 */
export function seedLocalFlags(page, { locale = 'en', skipTour = true } = {}) {
  const flags = { 'openwrite:locale': locale };
  if (skipTour) flags['openwrite:tourSeen'] = '1';
  page.addInitScript((entries) => {
    for (const [key, value] of Object.entries(entries)) {
      window.localStorage.setItem(key, value);
    }
  }, flags);
}

/**
 * Collect page errors and console errors from a page for the whole run.
 * Proof scripts fail the run when the collected list is non-empty.
 */
export function collectRuntimeErrors(page) {
  const runtimeErrors = [];
  page.on('pageerror', (err) => runtimeErrors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      runtimeErrors.push(`console.error: ${msg.text()}`);
    }
  });
  return runtimeErrors;
}

/**
 * Wait until the editor finished async session hydration (ready for typing/commands).
 */
export async function waitForEditorReady(page, timeout = 15000) {
  await page.waitForSelector('.ow-prose', { timeout });
  await page.waitForFunction(
    () => document.querySelector('.ow-prose')?.getAttribute('contenteditable') === 'true',
    { timeout },
  );
}

/**
 * Load a named Word-grade template through the Examples & Templates modal
 * so proofs start from a structured document without hacking IndexedDB.
 */
export async function loadTemplate(
  page,
  templateName = 'Technical Specification',
  expectedSelector = '.ow-prose h1',
) {
  await waitForEditorReady(page);
  const newBtn = page.locator(
    'button[title="New Document from Template"], button[title="Neues Dokument aus Vorlage"]',
  );
  await newBtn.first().click();
  await page.waitForSelector('.ow-modal-templates', { timeout: 10000 });
  await page.click(`.ow-template-card:has-text("${templateName}")`);
  await page.click('.ow-modal-templates .ow-btn-primary');
  await page.waitForSelector('.ow-modal-templates', { state: 'detached', timeout: 10000 });
  if (expectedSelector) {
    await page.waitForSelector(expectedSelector, { timeout: 15000 });
  }
}
