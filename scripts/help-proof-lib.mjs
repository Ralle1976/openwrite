/**
 * scripts/help-proof-lib.mjs — what the proofs of the help surfaces share.
 *
 * The help center, the offline help pages and the walkthroughs are held to the
 * same three rules: text reaches 4.5:1 against what is behind it (3:1 for large
 * text), nothing leaves its box or the viewport, and a walkthrough file is a
 * silent film of known length. The audits run inside the page so they measure
 * what a visitor sees, not what a stylesheet says. The last one looks at the
 * disk instead: the files of a walkthrough, which the drift gate and the proof
 * hold to the same measure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { WALKTHROUGH_FORMAT } from '../src/core/helpWalkthroughs.mjs';
import { walkthroughDuration, walkthroughFiles } from '../src/core/helpContent.mjs';

/**
 * What went wrong in a proof, in one line, and the line of the scripts that
 * waited for it: a wait that runs out of time says that it did, not where.
 */
export function blame(err) {
  const text = String(err instanceof Error ? err.message : err).split('\n')[0];
  const frame = String(err instanceof Error ? err.stack : '')
    .split('\n')
    .find((line) => line.includes('scripts/'));
  return frame ? `${text} (${frame.trim()})` : text;
}

/**
 * A captions track of a walkthrough, as WebVTT. `locale` picks the language;
 * the German track is the film's own, the English one is its translation.
 *
 * The generator writes the tracks and the proof rebuilds them, so a caption
 * that changed without a new film fails the proof: the captions are part of
 * the frames. Backticks mark inline code in the registry; a caption track
 * carries plain text.
 */
export function captionsVtt(walkthrough, locale = 'de') {
  const stamp = (seconds) => {
    const ms = Math.round(seconds * 1000);
    const pad = (n, width) => String(n).padStart(width, '0');
    return `${pad(Math.floor(ms / 3600000), 2)}:${pad(Math.floor(ms / 60000) % 60, 2)}:${pad(Math.floor(ms / 1000) % 60, 2)}.${pad(ms % 1000, 3)}`;
  };
  const text = walkthrough[locale];
  const cues = [[WALKTHROUGH_FORMAT.titleSeconds, `${text.title}\n${text.summary}`]];
  for (const step of walkthrough.steps) {
    cues.push([WALKTHROUGH_FORMAT.stepSeconds, step[locale].replace(/`/g, '')]);
  }
  const lines = ['WEBVTT', ''];
  let at = 0;
  for (const [seconds, text] of cues) {
    lines.push(`${stamp(at)} --> ${stamp(at + seconds)}`, text, '');
    at += seconds;
  }
  return lines.join('\n');
}

/**
 * Runs in the page: the text contrast inside `selector`.
 *
 * The thresholds stay inside the function: Playwright carries the source of a
 * page function into the page, not the module it was written in. Every element
 * that owns a text node is measured against the first opaque background behind
 * it; a translucent background is laid over the one behind it. Returns the
 * lowest ratio and every text below its threshold.
 */
export function auditContrast(selector) {
  const root = selector ? document.querySelector(selector) : document.body;
  if (!root) return { missing: selector };

  const parse = (value) => {
    const m = value.match(/rgba?\(([^)]+)\)/);
    if (!m) return [0, 0, 0, 0];
    const [r, g, b, a = 1] = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    return [r, g, b, a];
  };
  const luminance = ([r, g, b]) => {
    const [lr, lg, lb] = [r, g, b].map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
  };
  const backgroundOf = (el) => {
    let bg = [255, 255, 255];
    for (let node = el; node; node = node.parentElement) {
      const [r, g, b, a] = parse(getComputedStyle(node).backgroundColor);
      if (a >= 1) return [r, g, b];
      if (a > 0) bg = bg.map((c, i) => Math.round(a * [r, g, b][i] + (1 - a) * c));
    }
    return bg;
  };
  const shown = (el) => {
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }
    }
    return el.getClientRects().length > 0;
  };

  const failures = [];
  let lowest = Infinity;
  for (const el of root.querySelectorAll('*')) {
    const text = Array.from(el.childNodes)
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent.trim())
      .join(' ')
      .trim();
    if (!text || !shown(el) || el.closest(':disabled,[disabled],[hidden]')) continue;

    const style = getComputedStyle(el);
    const fg = parse(style.color);
    const bg = backgroundOf(el);
    const l1 = luminance(fg);
    const l2 = luminance(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const size = Number.parseFloat(style.fontSize);
    const weight = Number.parseInt(style.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const threshold = large ? 3 : 4.5;
    if (ratio < lowest) lowest = ratio;
    if (ratio < threshold) {
      failures.push({
        text: text.slice(0, 60),
        ratio: Number(ratio.toFixed(2)),
        threshold,
        color: style.color,
        background: `rgb(${bg.join(', ')})`,
        size,
        weight,
        tag: el.tagName.toLowerCase(),
        className: typeof el.className === 'string' ? el.className : '',
      });
    }
  }
  return { lowest: Number.isFinite(lowest) ? Number(lowest.toFixed(2)) : null, failures };
}

/**
 * Runs in the page: what leaves its box or the viewport.
 *
 * Takes one object, because `page.evaluate` carries exactly one argument into
 * the page. `selector` names the box (a dialog, a page). Anything inside it
 * that reaches past the box, anything the box itself pushes outside the
 * viewport, and text a box cuts off all count — a phone must not scroll
 * sideways to read help. A `scrolling` box is a page that may grow downwards:
 * the viewport is then not its measure. Text for readers of the page only
 * (`.vh`) is hidden on purpose.
 */
export function auditOverflow({ selector = null, scrolling = false } = {}) {
  const root = selector ? document.querySelector(selector) : document.body;
  if (!root) return { missing: selector };
  const rect = root.getBoundingClientRect();
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const problems = [];

  if (document.documentElement.scrollWidth > viewport.width + 1) {
    problems.push({
      kind: 'page-scrolls-sideways',
      detail: `${document.documentElement.scrollWidth}px wider than ${viewport.width}px`,
    });
  }
  if (rect.left < -0.5 || rect.right > viewport.width + 0.5) {
    problems.push({
      kind: 'box-outside-viewport',
      detail: `${Math.round(rect.left)}–${Math.round(rect.right)} in ${viewport.width}px`,
    });
  }
  if (!scrolling && (rect.top < -0.5 || rect.bottom > viewport.height + 0.5)) {
    problems.push({
      kind: 'box-taller-than-viewport',
      detail: `${Math.round(rect.top)}–${Math.round(rect.bottom)} in ${viewport.height}px`,
    });
  }
  for (const el of root.querySelectorAll('*')) {
    if (!el.getClientRects().length || el.closest('.vh')) continue;
    const box = el.getBoundingClientRect();
    if (box.right > rect.right + 0.5 || box.left < rect.left - 0.5) {
      problems.push({
        kind: 'past-the-box',
        detail: `<${el.tagName.toLowerCase()} class="${typeof el.className === 'string' ? el.className : ''}"> ${Math.round(box.left)}–${Math.round(box.right)}`,
      });
    } else {
      const style = getComputedStyle(el);
      const clippedX = el.scrollWidth > el.clientWidth + 1 && style.overflowX !== 'visible';
      const clippedY = el.scrollHeight > el.clientHeight + 1 && style.overflowY !== 'visible';
      const text = (el.textContent ?? '').trim().slice(0, 50);
      if ((clippedX || clippedY) && text && !el.querySelector('*')) {
        problems.push({ kind: 'text-cut-off', detail: `<${el.tagName.toLowerCase()} class="${typeof el.className === 'string' ? el.className : ''}"> "${text}"` });
      }
    }
  }
  return { problems: problems.slice(0, 12), count: problems.length };
}

/**
 * What a walkthrough file has to be: a film of `width` x `height`, H.264 so
 * every browser plays it, exactly as long as its storyboard says, and silent —
 * the help calls it a silent walkthrough, so a soundtrack would be a lie.
 */
export function probeWalkthrough(file, { width, height, duration }) {
  const probe = JSON.parse(
    execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file],
      { encoding: 'utf8' },
    ),
  );
  const video = probe.streams.find((s) => s.codec_type === 'video');
  const problems = [];
  if (!video) problems.push('no video stream');
  else {
    if (video.codec_name !== 'h264') problems.push(`codec ${video.codec_name}, not h264`);
    if (video.width !== width || video.height !== height) {
      problems.push(`${video.width}x${video.height}, not ${width}x${height}`);
    }
  }
  if (probe.streams.some((s) => s.codec_type === 'audio')) problems.push('has an audio stream');
  const seconds = Number(probe.format.duration);
  if (Math.abs(seconds - duration) > 0.5) {
    problems.push(`runs ${seconds.toFixed(1)}s, the storyboard says ${duration}s`);
  }
  return { problems, bytes: Number(probe.format.size), seconds, video };
}

/** Whether this machine can look inside a film. Without ffprobe the files are only checked to be there. */
export function canProbe() {
  try {
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * The files of one walkthrough under `dir` (the folder that holds help/):
 * its poster, its film and both caption tracks. They are part of the
 * repository, so one that is missing is a request that fails for every reader.
 * A film is also held to its storyboard, a poster to the film's size, and a
 * caption track to the one the registry builds. `film` is the probe of the
 * film, or null where there is none or no ffprobe to look inside it.
 */
export function checkWalkthroughFiles(walkthrough, dir) {
  const problems = [];
  const files = walkthroughFiles(walkthrough.id);
  const onDisk = (file) => path.join(dir, file);
  for (const file of Object.values(files)) {
    if (!fs.existsSync(onDisk(file))) problems.push(`${file} is missing`);
  }

  let film = null;
  const size = `${WALKTHROUGH_FORMAT.width}x${WALKTHROUGH_FORMAT.height}`;
  if (canProbe() && fs.existsSync(onDisk(files.video))) {
    film = probeWalkthrough(onDisk(files.video), {
      width: WALKTHROUGH_FORMAT.width,
      height: WALKTHROUGH_FORMAT.height,
      duration: walkthroughDuration(walkthrough),
    });
    problems.push(...film.problems.map((problem) => `${files.video}: ${problem}`));
  }
  if (fs.existsSync(onDisk(files.poster))) {
    const png = fs.readFileSync(onDisk(files.poster));
    const poster = `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
    if (poster !== size) problems.push(`${files.poster} is ${poster}, not ${size}`);
  }
  for (const [file, locale] of [
    [files.captions, 'de'],
    [files.captionsEn, 'en'],
  ]) {
    const track = fs.existsSync(onDisk(file)) ? fs.readFileSync(onDisk(file), 'utf8') : null;
    if (track !== null && track !== captionsVtt(walkthrough, locale)) {
      problems.push(`${file} differs from the captions the registry builds`);
    }
  }
  return { problems, film };
}
