/**
 * scripts/help-center-checks.mjs — the longer checks of the help center proof
 *
 * Each one answers a single question about the built app and hands what is
 * wrong to `check(ok, note, detail)`, the collector of the proof. The audits
 * that run inside the page are in help-proof-lib.mjs; what is here needs more
 * than one look at the page, or a look at the disk. The films have their own
 * file, help-center-films.mjs.
 */
import { HELP_WALKTHROUGHS } from '../src/core/helpWalkthroughs.mjs';
import { auditContrast, auditOverflow } from './help-proof-lib.mjs';

/** Runs in the page: what the open help center has to hold. */
export function measureHelpCenter() {
  const modal = document.querySelector('.ow-modal');
  const center = document.querySelector('.ow-help-center');
  const body = modal.querySelector('.ow-modal-body');
  const tabs = [...modal.querySelectorAll('.ow-help-tab')];
  const ownsText = (el) =>
    Array.from(el.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
    );
  const sizes = [...modal.querySelectorAll('*')]
    .filter(ownsText)
    .map((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  const round = (value) => Math.round(value * 10) / 10;
  // What a button shows has to be inside it. Its scroll box is no measure: a
  // button may carry an invisible part that reaches out on purpose, such as
  // the room a finger has around the button that closes the dialog.
  const cut = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const shown = range.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return (
      shown.left < box.left - 1 ||
      shown.right > box.right + 1 ||
      shown.top < box.top - 1 ||
      shown.bottom > box.bottom + 1
    );
  };
  return {
    backticks: (center.textContent.match(/`/g) ?? []).length,
    smallestText: sizes.length > 0 ? Math.min(...sizes) : null,
    sideways: body.scrollWidth - body.clientWidth,
    clipped: [...modal.querySelectorAll('button, a.ow-btn')]
      .filter(cut)
      .map((el) => el.getAttribute('aria-label') ?? el.textContent.trim()),
    tabTops: tabs.map((tab) => round(tab.getBoundingClientRect().top)),
    tabHeights: tabs.map((tab) => round(tab.getBoundingClientRect().height)),
    offline: [...center.querySelectorAll('a[download]')].map((a) => a.getAttribute('href')),
    fontFamily: getComputedStyle(center).fontFamily,
  };
}

/**
 * Runs in the page: how far the target of the button that closes the dialog
 * reaches, as the browser hands a tap out — the pixels, from its middle into
 * the four directions, that hit the button or what lies in it. A style sheet
 * can give a small button more room than it shows; its own box does not say so.
 */
export function measureCloseTarget() {
  const button = document.querySelector('.ow-modal-header .ow-btn');
  const box = button.getBoundingClientRect();
  const x = Math.floor(box.left + box.width / 2);
  const y = Math.floor(box.top + box.height / 2);
  const hits = (px, py) => button.contains(document.elementFromPoint(px, py));
  const reach = (dx, dy) => {
    let pixels = 0;
    while (pixels < 60 && hits(x + dx * (pixels + 1), y + dy * (pixels + 1))) pixels += 1;
    return pixels;
  };
  return { width: reach(-1, 0) + reach(1, 0) + 1, height: reach(0, -1) + reach(0, 1) + 1 };
}

/**
 * A phone owes every control a finger: the tabs and the button that closes
 * the dialog are targets of 44 px. `measured` is what `measureHelpCenter` said.
 */
export async function checkPhoneTargets(page, check, note, measured) {
  check(
    measured.tabHeights.every((height) => height >= 44),
    `${note} tab targets`,
    measured.tabHeights.join(', '),
  );
  const close = await page.evaluate(measureCloseTarget);
  check(
    close.width >= 44 && close.height >= 44,
    `${note} close target`,
    `${close.width}x${close.height}`,
  );
}

/**
 * Runs in the page: the elements under `selector` that own a text and are set
 * in neither the font of the root nor the mono font of a key or code in it. A
 * text in any other font was left to the browser, or given the font of the
 * document.
 */
export function findOtherFonts(selector) {
  const root = document.querySelector(selector);
  const ownsText = (el) =>
    Array.from(el.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
    );
  const fonts = new Set(
    [root, root.querySelector('kbd, code')].filter(Boolean).map((el) => getComputedStyle(el).fontFamily),
  );
  return [...root.querySelectorAll('*')]
    .filter(ownsText)
    .map((el) => ({ el, font: getComputedStyle(el).fontFamily }))
    .filter(({ font }) => !fonts.has(font))
    .map(({ el }) => `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}`);
}

/**
 * Runs in the page: where the link to the offline help sits, in the body that
 * scrolls. `above` and `below` are its distances from the edges of that body;
 * a negative one means it is cut off before the reader scrolls.
 */
export function measureOfflineLink() {
  const body = document.querySelector('.ow-modal-body');
  const link = document.querySelector('.ow-help-center a[download]');
  if (!link) return null;
  const box = link.getBoundingClientRect();
  const frame = body.getBoundingClientRect();
  const round = (value) => Math.round(value * 10) / 10;
  return {
    above: round(box.top - frame.top),
    below: round(frame.bottom - box.bottom),
    height: round(box.height),
    scrollTop: body.scrollTop,
  };
}

/**
 * Runs in the page once a tab is scrolled: where the tab strip sits in the
 * body that scrolls, how far that body is scrolled, and whether the page
 * itself reached past the viewport.
 */
export function measureStrip() {
  const body = document.querySelector('.ow-modal-body');
  const strip = document.querySelector('.ow-help-tabs');
  return {
    top: Math.round((strip.getBoundingClientRect().top - body.getBoundingClientRect().top) * 10) / 10,
    scrolled: body.scrollTop,
    page: document.documentElement.scrollWidth - window.innerWidth,
  };
}

/** An offline help page: legible, nothing cut off, no backtick, and every film with both caption tracks. */
export async function checkOfflinePage(page, url, check, note) {
  await page.goto(url, { waitUntil: 'load' });
  const contrast = await page.evaluate(auditContrast, 'main');
  // A page may grow downwards; what it must not do is reach past its own width.
  const overflow = await page.evaluate(auditOverflow, { selector: 'main', scrolling: true });
  const measured = await page.evaluate(() => ({
    backticks: (document.querySelector('main').textContent.match(/`/g) ?? []).length,
    tracks: [...document.querySelectorAll('video')].map(
      (video) => [...video.textTracks].map((track) => track.language).join(','),
    ),
    // Keys in the shortcut tables are <kbd>; a label in a step is <code>.
    keys: document.querySelectorAll('main kbd').length,
    code: document.querySelectorAll('main code').length,
  }));
  check(contrast.failures.length === 0, `${note} contrast`, JSON.stringify(contrast.failures));
  check(overflow.count === 0, `${note} overflow`, JSON.stringify(overflow.problems));
  check(
    measured.backticks === 0,
    `${note} backticks`,
    `${measured.backticks} backticks reached the page`,
  );
  check(
    measured.tracks.length === HELP_WALKTHROUGHS.length &&
      measured.tracks.every((tracks) => tracks === 'de,en'),
    `${note} caption tracks`,
    measured.tracks.join(' | '),
  );
  check(measured.keys > 0 && measured.code > 0, `${note} inline spans`, JSON.stringify(measured));
  const fonts = await page.evaluate(findOtherFonts, 'main');
  check(fonts.length === 0, `${note} fonts`, fonts.join(' | '));
}
