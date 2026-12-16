#!/usr/bin/env node
/**
 * scripts/help-walkthroughs.mjs — Generate Orus DE walkthrough videos
 *
 * Films the steps of each HELP_WALKTHROUGH against the real app using
 * Playwright + ffmpeg. Produces:
 *   public/help/videos/<id>.mp4   (H.264, 1280x800, silent)
 *   public/help/videos/<id>.png   (poster frame = first frame)
 *   public/help/videos/<id>.vtt   (WebVTT captions in DE and EN)
 *
 * Requires: ffmpeg in PATH, Playwright Chromium.
 *
 *   npm run generate:walkthroughs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import {
  HELP_WALKTHROUGHS,
  WALKTHROUGH_FORMAT,
} from '../src/core/helpWalkthroughs.mjs';
import { captionsVtt } from './help-proof-lib.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(root, 'public/help/videos');
const BUILD_DIR = path.join(root, 'dist');

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Ensure output directory exists.
 */
function ensureOutDir() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

/**
 * Start vite preview server for the production build.
 */
async function startPreviewServer() {
  const viteBin = path.resolve(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const port = 4179;
  const baseUrl = `http://127.0.0.1:${port}`;

  const server = spawn(process.execPath, [
    viteBin,
    'preview',
    '--outDir',
    BUILD_DIR,
    '--port',
    String(port),
    '--strictPort',
    '--host',
    '127.0.0.1',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  return new Promise((resolve, reject) => {
    const output = [];
    const capture = (chunk) => output.push(chunk.toString());

    server.stdout.on('data', capture);
    server.stderr.on('data', capture);

    const waitForServer = async () => {
      const start = Date.now();
      while (Date.now() - start < 15000) {
        try {
          const res = await fetch(baseUrl);
          if (res.ok) {
            console.log(`[walkthroughs] Preview server ready at ${baseUrl}`);
            resolve({ baseUrl, stop: () => server.kill('SIGTERM') });
            return;
          }
        } catch {
          // not ready yet
        }
        await delay(200);
      }
      server.kill('SIGTERM');
      reject(new Error(`Preview server timed out: ${output.join('')}`));
    };

    waitForServer();
  });
}

/**
 * Seed localStorage flags so the app starts without tour/modals.
 */
async function seedLocalFlags(page, locale) {
  await page.addInitScript((flags) => {
    for (const [key, value] of Object.entries(flags)) {
      window.localStorage.setItem(key, value);
    }
  }, {
    'openwrite:locale': locale,
    'openwrite:tourSeen': '1',
  });
}

/**
 * Load a specific template through the UI.
 */
async function loadTemplate(page, templateName) {
  // Click New button
  await page.click('button[title="New Document from Template"], button[title="Neues Dokument aus Vorlage"]');
  await page.waitForSelector('.ow-modal-templates', { timeout: 10000 });

  // Click the template card
  await page.click(`.ow-template-card:has-text("${templateName}")`);
  await delay(200);

  // Click Use Template
  await page.click('.ow-modal-templates button:has-text("Use Template"), .ow-modal-templates button:has-text("Vorlage verwenden")');
  await page.waitForSelector('.ow-modal-templates', { state: 'detached', timeout: 10000 });
}

/**
 * Execute a step by interacting with the app.
 * Returns a frame buffer when done.
 */
async function executeStep(page, step, walkthrough, locale) {
  const feature = walkthrough.steps.find(s => s.feature === step.feature)?.feature;

  switch (feature) {
    case 'track-changes':
      if (step.de.includes('Vorlage') || step.en.includes('template')) {
        await loadTemplate(page, 'Beratungsvertrag');
      } else if (step.de.includes('Liste') || step.en.includes('list')) {
        await page.click('button[title="Toggle Changes Rail"], button[title="Änderungen ein-/ausblenden"]');
        await delay(500);
      } else if (step.de.includes('Annehmen') || step.en.includes('Accept')) {
        await page.click('button[title="Accept"], button[title="Annehmen"]').catch(() => {});
        await delay(300);
      } else if (step.de.includes('ablehnen') || step.en.includes('reject')) {
        await page.click('button[title="Reject"], button[title="Ablehnen"]').catch(() => {});
        await delay(300);
      }
      break;

    case 'mail-merge':
      if (step.de.includes('Vorlage') || step.en.includes('template')) {
        await loadTemplate(page, 'Serienbrief + Muster-CSV');
      } else if (step.de.includes('Quelle') || step.en.includes('source')) {
        await page.click('button[title="Open Mail Merge Source"], button[title="Serienbrief-Quelle öffnen"]');
        await delay(500);
        await page.click('button:has-text("Load Sample"), button:has-text("Beispiel laden")');
        await delay(500);
      } else if (step.de.includes('Datensatz-Leiste') || step.en.includes('record bar')) {
        await delay(500);
      } else if (step.de.includes('Live-Vorschau') || step.en.includes('Live preview')) {
        await delay(500);
      } else if (step.de.includes('nächsten Datensatz') || step.en.includes('next record')) {
        await page.click('button[title="Next Record"], button[title="Nächster Datensatz"]');
        await delay(500);
      }
      break;

    case 'page-setup-pro':
      if (step.de.includes('Seitenlayout') || step.en.includes('page setup')) {
        await page.click('#ow-ribbon-tab-layout');
        await delay(200);
        await page.click('button[title="Page Setup (Paper, Margins, Header & Footer)"], button[title="Seite einrichten (Papier, Ränder, Kopf- & Fußzeile)"]');
        await page.waitForSelector('#ow-page-setup-title');
        await delay(500);
      } else if (step.de.includes('Spalten') || step.en.includes('Columns')) {
        await page.selectOption('#ow-page-setup-columns', '2');
        await page.check('#ow-page-setup-column-divider');
        await delay(300);
      } else if (step.de.includes('Wasserzeichen') || step.en.includes('Watermark')) {
        await page.check('#ow-page-setup-watermark');
        await page.fill('#ow-page-setup-watermark-text', 'VERTRAULICH');
        await delay(300);
      } else if (step.de.includes('Seitenrand') || step.en.includes('Page Border')) {
        await page.check('#ow-page-setup-border');
        await page.selectOption('#ow-page-setup-border-style', 'solid');
        await delay(300);
      }
      break;

    case 'tables':
      if (step.de.includes('Tabelle') || step.en.includes('table')) {
        await page.click('#ow-ribbon-tab-insert');
        await delay(200);
        await page.click('button[title="Insert Table"], button[title="Tabelle einfügen"]');
        await delay(500);
      }
      break;

    case 'table-sort-formulas':
      if (step.de.includes('Zelle unter') || step.en.includes('cell under')) {
        await page.click('.ow-prose td:last-child');
        await delay(200);
        await page.click('button[title="Formula"], button[title="Formel"]');
        await delay(200);
        await page.click('text=SUMME(OBEN), text=SUM(ABOVE)');
        await delay(300);
      } else if (step.de.includes('Sortieren') || step.en.includes('Sort')) {
        await page.click('button[title="Sort Ascending"], button[title="Aufsteigend sortieren"]');
        await delay(300);
      }
      break;
  }

  await delay(WALKTHROUGH_FORMAT.stepSeconds * 500);
}

/**
 * Record a walkthrough using Playwright video capture.
 */
async function recordWalkthrough(browser, walkthrough, locale) {
  const page = await browser.newPage({
    viewport: { width: WALKTHROUGH_FORMAT.width, height: WALKTHROUGH_FORMAT.height },
    recordVideo: { dir: OUT_DIR, size: { width: WALKTHROUGH_FORMAT.width, height: WALKTHROUGH_FORMAT.height } },
  });

  await seedLocalFlags(page, locale);
  const { baseUrl, stop } = await startPreviewServer();

  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    // Execute each step
    for (const step of walkthrough.steps) {
      await executeStep(page, step, walkthrough, locale);
    }

    // Wait for video to be written
    await page.close();

    // Find the generated video
    const videoPath = await page.video()?.path();
    if (videoPath) {
      const finalPath = path.join(OUT_DIR, `${walkthrough.id}.mp4`);
      fs.copyFileSync(videoPath, finalPath);
      console.log(`[walkthroughs] Recorded ${walkthrough.id} (${locale}) -> ${finalPath}`);
    }
  } finally {
    stop();
  }
}

/**
 * Extract poster frame from video.
 */
async function extractPoster(videoPath, posterPath) {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', [
      '-y', '-i', videoPath,
      '-vframes', '1',
      '-vf', 'scale=1280:800:force_original_aspect_ratio=decrease,pad=1280:800:(ow-iw)/2:(oh-ih)/2',
      posterPath
    ]);
    ffmpeg.on('close', (code) => code === 0 ? resolve() : reject(new Error(`ffmpeg exit ${code}`)));
    ffmpeg.on('error', reject);
  });
}

/**
 * Generate VTT captions.
 */
function generateCaptions(walkthrough) {
  const vtt = captionsVtt(walkthrough);
  const vttPath = path.join(OUT_DIR, `${walkthrough.id}.vtt`);
  fs.writeFileSync(vttPath, vtt);
  console.log(`[walkthroughs] Generated captions ${vttPath}`);
}

/**
 * Main entry point.
 */
async function main() {
  ensureOutDir();

  console.log('[walkthroughs] Starting walkthrough generation...');

  if (!fs.existsSync(BUILD_DIR)) {
    console.error('[walkthroughs] dist/ not found. Run "npm run build" first.');
    process.exit(1);
  }

  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--mute-audio', '--disable-gpu', '--no-sandbox'],
    });

    for (const walkthrough of HELP_WALKTHROUGHS) {
      console.log(`\n[walkthroughs] Recording ${walkthrough.id}...`);

      // Record German version (primary)
      await recordWalkthrough(browser, walkthrough, 'de');
      await delay(1000);

      // Extract poster frame
      const videoPath = path.join(OUT_DIR, `${walkthrough.id}.mp4`);
      const posterPath = path.join(OUT_DIR, `${walkthrough.id}.png`);
      if (fs.existsSync(videoPath)) {
        await extractPoster(videoPath, posterPath);
        console.log(`[walkthroughs] Poster -> ${posterPath}`);
      }

      // Generate captions (bilingual: DE + EN)
      generateCaptions(walkthrough);
    }

    console.log('\n[walkthroughs] All walkthroughs recorded!');
  } catch (err) {
    console.error('[walkthroughs] FAILED:', err);
    process.exit(1);
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

main();