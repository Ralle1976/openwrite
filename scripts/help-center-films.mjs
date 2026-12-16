/**
 * scripts/help-center-films.mjs — the checks of the help center proof that are about the films
 *
 * Each one answers a single question about the built app and hands what is
 * wrong to `check(ok, note, detail)`, the collector of the proof. A film is in
 * the Videos tab of the app (`.ow-help-video-card`) or on an offline help page
 * (`.film`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { HELP_WALKTHROUGHS, WALKTHROUGH_FORMAT } from '../src/core/helpWalkthroughs.mjs';
import {
  walkthroughDuration,
  walkthroughFiles,
  walkthroughStepStart,
} from '../src/core/helpContent.mjs';
import { checkWalkthroughFiles } from './help-proof-lib.mjs';

// A film card of the Videos tab of the app; an offline page names its cards `.film`.
const FILM_CARD = '.ow-help-video-card';
// Inside the first step of every film: the title card is over, a caption is on.
const FIRST_STEP_SECOND = WALKTHROUGH_FORMAT.titleSeconds + 1.5;
// The chapter the proof clicks: the third step of the second film.
const CHAPTER_FILM = 1;
const CHAPTER_STEP = 2;

/**
 * A film that rests on its poster shows the poster, and nothing that moves.
 * The browser turns its own ring for a second over a video it was given a
 * source for and told not to load yet; that is why a film of the app gets its
 * source only when the reader starts it. The proof looks at the first film
 * through the second after the tab opens and wants every look to be the same.
 */
export async function checkRestingFilm(page, check, place, cards = FILM_CARD) {
  const film = page.locator(`${cards} video`).first();
  const looks = [];
  const start = Date.now();
  do {
    looks.push(await film.screenshot());
    await page.waitForTimeout(120);
  } while (Date.now() - start < 1400);
  const moving = looks.filter((look) => !look.equals(looks.at(-1))).length;
  check(moving === 0, `${place} resting film still`, `${moving} of ${looks.length} looks differ`);
}

/**
 * The films in the cards `cards`: every poster is there, the first film
 * plays, and the captions of the page's language are on it. The film is left
 * playing for the screenshot; the caller pauses it.
 */
export async function checkFilm(page, locale, check, place, cards = FILM_CARD) {
  const selector = `${cards} video`;
  // Where a reader starts a film: in view. A film outside the view is not given frames by the browser.
  await page.locator(selector).first().scrollIntoViewIfNeeded();
  const posters = await page.evaluate(
    (videos) =>
      Promise.all(
        [...document.querySelectorAll(videos)].map(
          (video) =>
            new Promise((resolve) => {
              const image = new Image();
              image.onload = () => resolve({ poster: video.poster, width: image.naturalWidth });
              image.onerror = () => resolve({ poster: video.poster, width: 0 });
              image.src = video.poster;
            }),
        ),
      ),
    selector,
  );
  check(
    posters.length === HELP_WALKTHROUGHS.length && posters.every((poster) => poster.width > 0),
    `${place} posters`,
    JSON.stringify(posters.filter((poster) => poster.width === 0)),
  );

  // Started the way a reader starts it: in the app through the button on the
  // poster; on the offline page, which carries no script, through the play of
  // the browser's own controls. Headless Chromium does not follow a click
  // into the picture of a video, so that play is the element's there.
  if (cards === FILM_CARD) {
    await page.locator(`${FILM_CARD} .ow-help-play`).first().click();
  } else {
    await page.evaluate((selector) => document.querySelector(selector).play(), selector);
  }
  await page.waitForFunction(
    (selector) => {
      const video = document.querySelector(selector);
      return !video.paused && video.readyState >= 2;
    },
    selector,
    { timeout: 15000 },
  );
  await page.evaluate(
    ({ selector, second }) => {
      document.querySelector(selector).currentTime = second;
    },
    { selector, second: FIRST_STEP_SECOND },
  );
  // On the first frames after the seek the caption of the title card is still on the film.
  const expected = HELP_WALKTHROUGHS[0].steps[0][locale].replace(/`/g, '');
  await page.waitForFunction(
    ({ selector, expected }) => {
      const showing = [...document.querySelector(selector).textTracks].find(
        (track) => track.mode === 'showing',
      );
      return showing?.activeCues.length === 1 && showing.activeCues[0].text === expected;
    },
    { selector, expected },
    { timeout: 15000 },
  );
  // The box of the caption that went fades out over the one that came: the screenshot waits for it.
  await page.waitForTimeout(400);
  const film = await page.evaluate((selector) => {
    const video = document.querySelector(selector);
    const showing = [...video.textTracks].find((track) => track.mode === 'showing');
    return {
      playing: !video.paused,
      width: video.videoWidth,
      height: video.videoHeight,
      duration: video.duration,
      tracks: [...video.textTracks].map((track) => `${track.language}:${track.mode}`),
      caption: [...showing.activeCues].map((cue) => cue.text).join(' | '),
    };
  }, selector);
  const length = walkthroughDuration(HELP_WALKTHROUGHS[0]);
  check(film.playing, `${place} film plays`);
  check(
    film.width === WALKTHROUGH_FORMAT.width && film.height === WALKTHROUGH_FORMAT.height,
    `${place} film size`,
    `${film.width}x${film.height}`,
  );
  check(
    Math.abs(film.duration - length) <= 0.5,
    `${place} film length`,
    `${film.duration}s, storyboard ${length}s`,
  );
  check(film.tracks.length === 2, `${place} caption tracks`, film.tracks.join(', '));
  check(
    film.tracks.includes(`${locale}:showing`) &&
      !film.tracks.some((track) => track.endsWith(':showing') && !track.startsWith(`${locale}:`)),
    `${place} caption language`,
    film.tracks.join(', '),
  );
  check(film.caption === expected, `${place} caption on the film`, film.caption);
}

/**
 * A chapter under a film starts the film where its step begins. It is the
 * second film, which still rests on its poster: that is how a reader comes
 * to a chapter, with nothing of the film loaded. Returns the height of the
 * chapter that was clicked, for the target a phone owes a finger. The film is
 * left playing and in view for the screenshot.
 */
export async function checkChapterJump(page, locale, check, place) {
  const selector = `${FILM_CARD}:nth-of-type(${CHAPTER_FILM + 1})`;
  const card = page.locator(selector);
  await card.locator('summary').click();
  const chapter = card.locator('.ow-help-chapter').nth(CHAPTER_STEP);
  await chapter.scrollIntoViewIfNeeded();
  const box = await chapter.boundingBox();
  await chapter.click();
  const second = walkthroughStepStart(CHAPTER_STEP);
  await page.waitForFunction(
    ({ selector, second, stepSeconds }) => {
      const video = document.querySelector(selector);
      const showing = [...video.textTracks].find((track) => track.mode === 'showing');
      return (
        !video.paused &&
        video.readyState >= 2 &&
        video.currentTime >= second &&
        video.currentTime < second + stepSeconds &&
        showing?.activeCues.length > 0
      );
    },
    { selector: `${selector} video`, second, stepSeconds: WALKTHROUGH_FORMAT.stepSeconds },
    { timeout: 15000 },
  );
  const film = await page.evaluate((selector) => {
    const video = document.querySelector(selector);
    const showing = [...video.textTracks].find((track) => track.mode === 'showing');
    return {
      playing: !video.paused,
      time: video.currentTime,
      caption: [...showing.activeCues].map((cue) => cue.text).join(' | '),
    };
  }, `${selector} video`);
  // On the first frames of a step the browser still counts the cue before it.
  const step = HELP_WALKTHROUGHS[CHAPTER_FILM].steps[CHAPTER_STEP][locale].replace(/`/g, '');
  check(film.playing, `${place} chapter plays the film`);
  check(
    film.caption.includes(step),
    `${place} chapter at its step`,
    `${film.time.toFixed(1)}s: "${film.caption}" does not carry "${step}"`,
  );
  await page.locator(`${selector} video`).scrollIntoViewIfNeeded();
  return box?.height ?? 0;
}

/**
 * Asks the server for every file of every film. The Videos tab loads a poster
 * at once and a film only when it is played, so a film that is not there would
 * wait for a reader to find it; this asks for all sixteen files up front.
 */
export async function checkFilmServed(page, baseUrl, check) {
  const files = HELP_WALKTHROUGHS.flatMap((walkthrough) => Object.values(walkthroughFiles(walkthrough.id)));
  const typeOf = (file) =>
    file.endsWith('.mp4') ? 'video/mp4' : file.endsWith('.vtt') ? 'text/vtt' : 'image/png';
  for (const file of files) {
    const response = await page.request.get(new URL(file, `${baseUrl}/`).href);
    const type = response.headers()['content-type'] ?? '';
    check(
      response.status() === 200 && type.startsWith(typeOf(file)),
      `served ${file}`,
      `HTTP ${response.status()} ${type}`,
    );
  }
}

/**
 * What is built: every film file in public/ (the repository) and in dist/
 * (what the server gives), each film as its storyboard says, each caption
 * track as the registry builds it.
 */
export function checkFilmFiles(check, report) {
  for (const walkthrough of HELP_WALKTHROUGHS) {
    for (const file of Object.values(walkthroughFiles(walkthrough.id))) {
      check(fs.existsSync(path.resolve('public', file)), `public/${file}`, 'missing');
      check(fs.existsSync(path.resolve('dist', file)), `dist/${file}`, 'missing');
    }
    const { problems, film } = checkWalkthroughFiles(walkthrough, path.resolve('public'));
    check(problems.length === 0, `${walkthrough.id} files`, problems.join('; '));
    if (film) {
      report.push(`film ${walkthrough.id}: ${Math.round(film.bytes / 1024)} kB, ${film.seconds}s`);
    }
  }
}
