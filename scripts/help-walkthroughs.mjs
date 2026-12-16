#!/usr/bin/env node
/**
 * scripts/help-walkthroughs.mjs — films the walkthroughs of the help center
 *
 * A walkthrough is a silent film of stills of the real German app: a title
 * card, then one still per step of the storyboard, each held for as long as the
 * storyboard says. scripts/help-walkthrough-steps.mjs, with
 * help-walkthrough-steps-pro.mjs for the Pro features, works the app through its
 * controls and names what each still shows; the captions come from the
 * registry. What lands in public/help/videos/:
 *
 *   <id>.mp4       H.264, 1280 x 800, 25 frames a second, silent
 *   <id>.png       the poster: the still of the step that says most
 *   <id>.vtt       the German captions
 *   <id>.en.vtt    the English captions
 *
 * Every film is probed the way the proof probes it (help-proof-lib.mjs), so a
 * film that would not play or runs the wrong length never lands. The title
 * card that opens each film is help-title-card.mjs.
 *
 * Needs ffmpeg and ffprobe in the PATH, and a build in dist/.
 *
 * Usage: npm run build && npm run generate:walkthroughs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { launchBrowser, seedLocalFlags, startPreviewServer, waitForEditorReady } from './browser-harness.mjs';
import { captionsVtt, probeWalkthrough } from './help-proof-lib.mjs';
import { HELP_WALKTHROUGHS, WALKTHROUGH_FORMAT } from '../src/core/helpWalkthroughs.mjs';
import { walkthroughDuration, walkthroughFiles } from '../src/core/helpContent.mjs';
import { FILMS as DOCUMENT_FILMS } from './help-walkthrough-steps.mjs';
import { FILMS as PRO_FILMS } from './help-walkthrough-steps-pro.mjs';
import { titleCardHtml } from './help-title-card.mjs';

const OUT_DIR = path.resolve('public/help/videos');
const FRAMES_PER_SECOND = 25;
const VIEWPORT = { width: WALKTHROUGH_FORMAT.width, height: WALKTHROUGH_FORMAT.height };
const LOCALE = 'de';
// The films of the document itself and those of the Pro features, by the id of their walkthrough.
const FILMS = { ...DOCUMENT_FILMS, ...PRO_FILMS };

/**
 * The still of a step. `shows` is ringed in the accent of the design, as a
 * pointer that names the place the caption talks about. The ring is an element
 * of its own laid over the page, so nothing of the app is changed for the film.
 */
async function shoot(page, file, shows) {
  if (shows) {
    await page.locator(shows).first().scrollIntoViewIfNeeded();
    await page.locator(shows).first().evaluate((element) => {
      const box = element.getBoundingClientRect();
      const ring = document.createElement('div');
      ring.id = 'ow-film-ring';
      Object.assign(ring.style, {
        position: 'fixed',
        left: `${box.left - 3}px`,
        top: `${box.top - 3}px`,
        width: `${box.width + 6}px`,
        height: `${box.height + 6}px`,
        border: '2px solid var(--ow-accent)',
        borderRadius: '6px',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        zIndex: '2147483647',
      });
      document.body.append(ring);
    });
  }
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  await page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });
  await page.evaluate(() => document.getElementById('ow-film-ring')?.remove());
}

/** One still after the other, each for its time: the film is as long as its storyboard, to the frame. */
function encode(stills, seconds, out) {
  const inputs = stills.flatMap((still, i) => [
    '-loop',
    '1',
    '-framerate',
    String(FRAMES_PER_SECOND),
    '-t',
    String(seconds[i]),
    '-i',
    still,
  ]);
  const chain = stills.map((_, i) => `[${i}:v]setsar=1[v${i}]`).join(';');
  const concat = stills.map((_, i) => `[v${i}]`).join('');
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      ...inputs,
      '-filter_complex',
      `${chain};${concat}concat=n=${stills.length}:v=1:a=0,format=yuv420p[out]`,
      '-map',
      '[out]',
      '-r',
      String(FRAMES_PER_SECOND),
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '18',
      '-tune',
      'stillimage',
      '-movflags',
      '+faststart',
      '-an',
      out,
    ],
    { stdio: ['ignore', 'inherit', 'inherit'] },
  );
}

async function filmWalkthrough(browser, baseUrl, walkthrough, stillsDir) {
  const film = FILMS[walkthrough.id];
  assert.ok(film, `no steps are written for the walkthrough "${walkthrough.id}"`);
  assert.equal(
    film.steps.length,
    walkthrough.steps.length,
    `"${walkthrough.id}" has ${walkthrough.steps.length} captions and ${film.steps.length} steps`,
  );

  const card = await browser.newPage({ viewport: VIEWPORT });
  const titleCard = path.join(stillsDir, 'title.png');
  await card.setContent(titleCardHtml(walkthrough, { locale: LOCALE, viewport: VIEWPORT }));
  await card.screenshot({ path: titleCard, animations: 'disabled' });
  await card.close();

  const page = await browser.newPage({ viewport: VIEWPORT });
  seedLocalFlags(page, { locale: LOCALE });
  await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
  await waitForEditorReady(page);
  if (film.prepare) await film.prepare(page);

  const stills = [titleCard];
  for (const [i, step] of film.steps.entries()) {
    try {
      await step.run(page);
      const still = path.join(stillsDir, `step-${i + 1}.png`);
      await shoot(page, still, step.shows);
      stills.push(still);
    } catch (err) {
      throw new Error(
        `"${walkthrough.id}", step ${i + 1} (${walkthrough.steps[i][LOCALE]}): ${err.message}`,
        { cause: err },
      );
    }
  }
  await page.close();

  const files = walkthroughFiles(walkthrough.id);
  const video = path.resolve('public', files.video);
  encode(
    stills,
    stills.map((_, i) => (i === 0 ? WALKTHROUGH_FORMAT.titleSeconds : WALKTHROUGH_FORMAT.stepSeconds)),
    video,
  );
  fs.copyFileSync(stills[film.posterStep], path.resolve('public', files.poster));
  fs.writeFileSync(path.resolve('public', files.captions), captionsVtt(walkthrough, 'de'));
  fs.writeFileSync(path.resolve('public', files.captionsEn), captionsVtt(walkthrough, 'en'));

  const probe = probeWalkthrough(video, {
    width: VIEWPORT.width,
    height: VIEWPORT.height,
    duration: walkthroughDuration(walkthrough),
  });
  assert.deepEqual(probe.problems, [], `${files.video}: ${probe.problems.join('; ')}`);
  return `${files.video}: ${Math.round(probe.bytes / 1024)} kB, ${probe.seconds}s, poster from step ${film.posterStep}`;
}

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run generate:walkthroughs".');
  }
  for (const tool of ['ffmpeg', 'ffprobe']) {
    execFileSync(tool, ['-version'], { stdio: 'ignore' });
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const stillsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openwrite-walkthrough-'));

  const server = await startPreviewServer();
  const browser = await launchBrowser();
  try {
    console.log('[walkthroughs] Filming the German app at 1280 x 800 …');
    for (const walkthrough of HELP_WALKTHROUGHS) {
      console.log(`  - ${await filmWalkthrough(browser, server.baseUrl, walkthrough, stillsDir)}`);
    }
    console.log('[walkthroughs] DONE');
  } finally {
    await browser.close().catch(() => {});
    server.stop();
    fs.rmSync(stillsDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[walkthroughs] FAILED:', err instanceof Error ? err.message : err);
  process.exit(1);
});
