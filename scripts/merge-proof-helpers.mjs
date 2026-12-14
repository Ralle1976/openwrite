/**
 * scripts/merge-proof-helpers.mjs — what the mail merge proofs share.
 *
 * The proof of the merge surface (`merge-proof.mjs`), of its rendering at
 * 390x844 and in German (`merge-surface-proof.mjs`) and of its interplay with
 * an open band (`merge-band-proof.mjs`) load the same source and read the
 * focus, the boxes and the fit of a page the same way.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DESKTOP = { width: 1280, height: 800 };
export const MOBILE = { width: 390, height: 844 };

/** A CSV source with two records, written next to nothing the app owns. */
export function writeMergeSource(proof) {
  const file = path.join(os.tmpdir(), `merge-proof-${proof}.csv`);
  fs.writeFileSync(file, 'name,city\nAnna,Berlin\nMax,München\n', 'utf8');
  return file;
}

/** Open the merge source modal through the one entry of the Import menu. */
export async function openMergeModal(page, entry) {
  await page.click('.ow-import-trigger');
  await page.waitForSelector('.ow-import-menu:not([hidden])');
  await page.click(`.ow-import-menu button:has-text("${entry}")`);
  await page.waitForSelector('.ow-modal');
}

export async function pickMergeSource(page, file) {
  await page.setInputFiles('.ow-modal input[type="file"]', file);
  await page.waitForSelector('.ow-merge-summary');
}

/** `Escape` closes the modal; the record navigator takes over. */
export async function closeMergeModal(page) {
  await page.keyboard.press('Escape');
  await page.waitForSelector('.ow-merge-bar');
}

/** Where the focus stands, by a name the checks read. */
export function focusName(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return 'nothing';
    if (el === document.body) return 'body';
    if (el.classList.contains('ProseMirror')) return 'document';
    if (el.classList.contains('ow-import-trigger')) return 'import trigger';
    const surface = el.closest('.ow-merge-bar, .ow-find-bar, .ow-modal, .ow-band');
    if (!surface) return `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`;
    if (el.classList.contains('ow-band-half')) {
      return `${surface.dataset.band} half on page ${surface.dataset.bandPage}`;
    }
    const label = el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 40);
    return `${String(surface.className).split(' ')[0]}: ${label}`;
  });
}

/**
 * The boxes of the bars that share the top of the canvas with an open band's
 * tools, and of the header half of the first page that must stay clear of them.
 */
export function canvasBoxes(page) {
  return page.evaluate(() => {
    const box = (selector) => {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      return rect ? { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right } : null;
    };
    return {
      tools: box('.ow-band-row-bar'),
      bar: box('.ow-merge-bar'),
      find: box('.ow-find-bar'),
      half: box('.ow-live-header .ow-band-half.is-left'),
    };
  });
}

/** The area two boxes share; `null` when one of them is missing. */
export function overlapArea(a, b) {
  if (!a || !b) return null;
  const width = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const height = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return width * height;
}

/**
 * What the gallery rules forbid on a surface: a page that scrolls sideways, a
 * control outside the viewport, and text a box cuts off.
 */
export async function fitProblems(page, surfaceSelector, label) {
  const fit = await page.evaluate((selector) => {
    const surface = document.querySelector(selector);
    const name = (el) => el.getAttribute('aria-label') || el.textContent.trim().slice(0, 50);
    const outside = (control) => {
      const rect = control.getBoundingClientRect();
      return rect.width > 0 && (rect.right > window.innerWidth || rect.left < 0);
    };
    const showsAll = (el) => {
      const style = getComputedStyle(el);
      // An ellipsis is a deliberate truncation, not a defect.
      return style.display === 'inline' || el.clientWidth === 0 || style.textOverflow === 'ellipsis' || el.scrollWidth <= el.clientWidth + 1;
    };
    return {
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      present: Boolean(surface),
      outside: surface ? [...surface.querySelectorAll('button, select, input')].filter(outside).map(name) : [],
      cut: surface ? [...surface.querySelectorAll('button, h2, p, li, label')].filter((el) => !showsAll(el)).map(name) : [],
    };
  }, surfaceSelector);
  const size = `${page.viewportSize().width}x${page.viewportSize().height}`;
  return [
    ...(fit.overflow ? [`${label}: horizontal overflow at ${size}`] : []),
    ...(!fit.present ? [`${label}: surface "${surfaceSelector}" is not on the page`] : []),
    ...(fit.outside.length ? [`${label}: controls outside the viewport: ${fit.outside.join(', ')}`] : []),
    ...(fit.cut.length ? [`${label}: text cut off: ${fit.cut.join(', ')}`] : []),
  ];
}

/**
 * The lines the controls of the record navigator take on a page, top to bottom.
 * A control is named by its part: `field`, `count`, `step`, `format`, `export`
 * or `close`.
 */
export function barLines(page) {
  return page.evaluate(() => {
    const part = (control) =>
      control.matches('.ow-merge-fields button') ? 'field'
      : control.matches('.ow-merge-close') ? 'close'
      : control.matches('.ow-find-count') ? 'count'
      : control.matches('.ow-merge-step button') ? 'step'
      : control.matches('select') ? 'format'
      : 'export';
    const controls = [...document.querySelectorAll('.ow-merge-bar button, .ow-merge-bar select, .ow-merge-bar .ow-find-count')]
      .filter((control) => control.getBoundingClientRect().width > 0)
      .map((control) => {
        const rect = control.getBoundingClientRect();
        return { part: part(control), center: rect.top + rect.height / 2 };
      })
      .sort((a, b) => a.center - b.center);
    const lines = [];
    for (const control of controls) {
      const last = lines[lines.length - 1];
      if (!last || control.center - last.center > 8) {
        lines.push({ center: control.center, parts: [control.part] });
      } else {
        last.parts.push(control.part);
      }
    }
    return lines.map((line) => line.parts);
  });
}

/**
 * What the navigator of a phone must hold for a source of two fields: three
 * lines, the steps with the count on one, the exports on one, and no line left
 * to a single control.
 */
export function phoneLineProblems(lines, language) {
  const lineOf = (part) => lines.findIndex((line) => line.includes(part));
  const oneLine = (parts) => lineOf(parts[0]) >= 0 && parts.every((part) => lineOf(part) === lineOf(parts[0]));
  const shown = JSON.stringify(lines);
  return [
    ...(lines.length !== 3 ? [`${language} navigator takes ${lines.length} lines on a phone instead of three: ${shown}`] : []),
    ...(lines.some((line) => line.length < 2) ? [`${language} navigator has a line with a single control on a phone: ${shown}`] : []),
    ...(!oneLine(['count', 'step']) ? [`${language} navigator keeps the steps from the count on a phone: ${shown}`] : []),
    ...(!oneLine(['format', 'export']) ? [`${language} navigator splits the exports over lines on a phone: ${shown}`] : []),
  ];
}

/** How much of the viewport a surface covers; `null` when it is not on the page. */
export function viewportShare(page, selector) {
  return page.evaluate((surfaceSelector) => {
    const rect = document.querySelector(surfaceSelector)?.getBoundingClientRect();
    return rect ? (rect.width * rect.height) / (window.innerWidth * window.innerHeight) : null;
  }, selector);
}
