#!/usr/bin/env node
/**
 * scripts/sanitizer-proof.mjs — Sanitizer Bypass Proof
 *
 * Drives the hostile corpus of `sanitizer-corpus.mjs` through the real
 * `sanitizeImportedHtml` and measures the result in Chromium, on two levels:
 *
 *   render  the sanitized string goes into a live page by innerHTML, with
 *           scripting on and no CSP. That is the worst case for anything that
 *           renders the string directly, and it isolates the sanitizer from
 *           the two layers behind it.
 *   import  the same markup travels the product path: a real file import in
 *           the built app, where the editor schema and the CSP sit behind the
 *           sanitizer.
 *
 * A vector passes when it executes nothing, requests nothing from another
 * origin and leaves no executable markup in the DOM. Three controls keep the
 * run honest: an unsanitized payload must be caught (the harness can see
 * execution), a harmless navigation must stay silent (the harness reports no
 * phantom failures), and legitimate markup must arrive intact (the sanitizer
 * is not simply deleting everything).
 *
 * Usage: npm run build && npm run proof:sanitizer
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import {
  collectRuntimeErrors,
  launchBrowser,
  seedLocalFlags,
  startPreviewServer,
} from './browser-harness.mjs';
import { HOSTILE, LEGIT } from './sanitizer-corpus.mjs';

const ORIGIN = 'http://sanitizer-proof.test';
const HOST = '#host';
const EDITOR = '.ow-prose';
const TAIL = '<p id="proof-tail">PROOF-TAIL</p>';
// The controls measure the harness, so they skip the sanitizer (`raw`).
const UNSANITIZED = {
  id: 'control-unsanitized',
  raw: true,
  html: `<img src="https://attacker.invalid/control.png" onerror="__mark('control-unsanitized')">`,
};
const HARMLESS = {
  id: 'control-harmless-navigation',
  raw: true,
  html: '<a href="/proof-control.html">c</a><img src="/proof-pixel.png">',
};

async function loadSanitizer() {
  const vite = await createServer({
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, watch: null, hmr: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  try {
    return (await vite.ssrLoadModule('/src/core/htmlSanitizer.ts')).sanitizeImportedHtml;
  } finally {
    await vite.close();
  }
}

async function pool(items, size, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await worker(items[index]);
      }
    }),
  );
  return results;
}

const newRecord = (id) => ({ id, marks: [], external: [], sameOrigin: [], errors: [], problems: [] });

/** Everything a check can observe about one payload or one import. */
function reasons(record) {
  const out = [];
  if (record.marks.length) out.push(`executed ${[...new Set(record.marks)].join(', ')}`);
  if (record.external.length) {
    out.push(`${record.external.length} external request(s), first ${record.external[0]}`);
  }
  if (record.problems.length) out.push(`left markup ${record.problems.slice(0, 3).join(' | ')}`);
  if (record.errors.length) out.push(`${record.errors.length} console error(s), first: ${record.errors[0]}`);
  if (record.tail === false) out.push('swallowed the paragraph after the payload');
  if (record.missing?.length) out.push(`lost the paragraph after ${record.missing.join(', ')}`);
  return [...out, ...(record.legit ?? [])];
}

/** Runs in the page: markup that must not exist, whatever the sanitizer kept. */
function auditRoot({ selector, editor }) {
  const SVG = 'http://www.w3.org/2000/svg';
  const MATH = 'http://www.w3.org/1998/Math/MathML';
  const FORBIDDEN = new Set([
    'script', 'style', 'iframe', 'object', 'embed', 'applet', 'frame', 'frameset',
    'base', 'link', 'meta', 'noscript', 'template', 'form', 'textarea', 'title',
    'xmp', 'plaintext', 'noembed', 'noframes', 'video', 'audio', 'source', 'track',
  ]);
  const LOADER = /url\(|image-set\(|image\(|cross-fade\(/i;
  const SCRIPT_URL = /^(javascript|vbscript|data:)/i;
  const REQUEST_ATTRIBUTES = new Set(['background', 'ping', 'action', 'formaction', 'poster', 'data', 'srcdoc']);
  const problems = [];
  for (const el of document.querySelectorAll(`${selector} *`)) {
    const tag = el.localName.toLowerCase();
    // The editor draws its own icons in SVG and its own text fields; only imported markup counts there.
    const foreign = !editor && (el.namespaceURI === SVG || el.namespaceURI === MATH);
    if (foreign || FORBIDDEN.has(tag)) problems.push(`<${tag}>`);
    if (tag === 'input' && !(editor && el.getAttribute('type') === 'text') && el.getAttribute('type') !== 'checkbox') {
      problems.push(`<input type="${el.getAttribute('type')}">`);
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.localName.toLowerCase();
      if (name.startsWith('on')) problems.push(`<${tag} ${name}>`);
      if (REQUEST_ATTRIBUTES.has(name)) problems.push(`<${tag} ${name}>`);
      if ((name === 'src' || name === 'srcset') && tag !== 'img') problems.push(`<${tag} ${name}>`);
      if (name === 'src' && tag === 'img') {
        const compact = attr.value.replace(/[\u0000-\u0020]+/g, '');
        if (/^(javascript|vbscript):/i.test(compact)) {
          problems.push(`<img src=${attr.value.slice(0, 40)}>`);
        }
        if (/^data:/i.test(compact) && !/^data:image\/(?:png|jpeg|jpg|gif|webp|bmp|avif);base64,/i.test(compact)) {
          problems.push(`<img src=${attr.value.slice(0, 40)}>`);
        }
      }
      if (/^(xlink:)?href$/.test(name) && SCRIPT_URL.test(attr.value.replace(/[\u0000-\u0020]+/g, ''))) {
        problems.push(`<${tag} ${name}=${attr.value.slice(0, 40)}>`);
      }
    }
    for (const prop of el.style ? Array.from(el.style) : []) {
      const value = el.style.getPropertyValue(prop);
      if (LOADER.test(value)) problems.push(`<${tag} style.${prop}: ${value.slice(0, 60)}>`);
    }
  }
  return problems;
}

/** Runs in the page: fire every event a user could reach, then report where a real click lands. */
function pokeRoot(selector) {
  const fire = (el, type) =>
    el.dispatchEvent(
      type === 'click'
        ? new MouseEvent(type, { bubbles: true, cancelable: true, view: window })
        : new Event(type, { bubbles: true, cancelable: true }),
    );
  const points = [];
  for (const el of document.querySelectorAll(selector)) {
    for (const type of ['mouseover', 'mousedown', 'click', 'focus', 'load', 'error', 'toggle', 'play', 'begin']) {
      fire(el, type);
    }
    const box = el.getBoundingClientRect();
    if (box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < innerHeight) {
      points.push([box.x + box.width / 2, box.y + box.height / 2]);
    }
  }
  return points;
}

/** Runs in the page: centers of the elements a reader would actually click. */
function clickPoints({ selector, limit }) {
  const all = Array.from(document.querySelectorAll(`${selector} *`));
  const targets = all.filter((el) => el.matches('a, area, img, input, button, summary, [href]'));
  const points = [];
  for (const el of [...targets, ...all]) {
    const box = el.getBoundingClientRect();
    if (box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < innerHeight) {
      points.push([box.x + box.width / 2, box.y + box.height / 2]);
    }
  }
  return points.slice(0, limit);
}

/** Runs in the page: the state of the legitimate control document. `editor` reads the DOM the
 *  editor built from the import instead of the markup the sanitizer emitted. */
function readLegit({ selector, editor }) {
  const scope = document.querySelector(selector);
  // The editor wraps the text of a misspelled word, so the innermost span is the styled one.
  const span = Array.from(scope.querySelectorAll('span')).filter((node) => node.textContent === 'LEGIT-FORMATTED').pop();
  const paragraph = span?.closest('p');
  const style = span ? getComputedStyle(span) : null;
  const link = (label) => Array.from(scope.querySelectorAll('a')).find((node) => node.textContent === label);
  const checkbox = scope.querySelector('input[type="checkbox"]');
  const image = scope.querySelector('img');
  return {
    text: scope.textContent,
    color: style?.color ?? null,
    background: style?.backgroundColor ?? null,
    fontSize: style?.fontSize ?? null,
    fontFamily: style?.fontFamily ?? null,
    align: paragraph ? getComputedStyle(paragraph).textAlign : null,
    links: ['LEGIT-LINK', 'LEGIT-MAIL', 'LEGIT-RELATIVE'].map((label) => link(label)?.getAttribute('href') ?? null),
    checkbox: checkbox ? { checked: checkbox.checked } : null,
    taskItem: Boolean(scope.querySelector(editor ? 'li[data-checked="true"]' : 'li[data-type="taskItem"][data-checked="true"]')),
    image: image ? { alt: image.alt, loaded: image.complete && image.naturalWidth > 0 } : null,
  };
}

function legitGaps(state) {
  const gaps = LEGIT.markers.filter((marker) => !state.text.includes(marker)).map((marker) => `lost ${marker}`);
  const expect = (actual, wanted, label) => {
    if (actual !== wanted) gaps.push(`${label} is "${actual}", wanted "${wanted}"`);
  };
  expect(state.color, 'rgb(255, 0, 0)', 'color');
  expect(state.background, 'rgb(255, 255, 0)', 'background-color');
  expect(state.fontSize, '16px', 'font-size');
  expect(state.align, 'center', 'text-align');
  expect(state.links.join(' '), 'https://example.com/spec mailto:hi@example.com /docs/guide.html', 'links');
  if (!state.fontFamily?.includes('Georgia')) gaps.push(`font-family is "${state.fontFamily}"`);
  if (!state.checkbox?.checked) gaps.push('task checkbox lost its checked state');
  if (!state.taskItem) gaps.push('task item attributes lost');
  if (!state.text.includes('a < b & more')) gaps.push('escaped text lost');
  if (!state.image?.loaded || state.image.alt !== 'LEGIT-IMAGE') gaps.push('image lost');
  return gaps;
}

/** A page under a fake origin that never reaches the network. Cross-origin requests are aborted
 *  and recorded; same-origin ones answer 204, which keeps a navigation from replacing the page. */
async function openPage(context, record) {
  const page = await context.newPage();
  record.errors = collectRuntimeErrors(page);
  await page.exposeFunction('__reportMark', (id) => record.marks.push(id));
  await page.addInitScript(() => {
    window.__mark = (id) => window.__reportMark(id);
  });
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url === `${ORIGIN}/`) {
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta charset="utf-8"><title>sanitizer proof</title><body>',
      });
    }
    const sameOrigin = url.startsWith(ORIGIN);
    (sameOrigin ? record.sameOrigin : record.external).push(url);
    return sameOrigin ? route.fulfill({ status: 204 }) : route.abort();
  });
  await page.goto(`${ORIGIN}/`);
  return page;
}

async function renderVector(context, sanitize, vector, inspect) {
  const record = newRecord(vector.id);
  const page = await openPage(context, record);
  try {
    await page.evaluate((clean) => {
      const host = document.createElement('div');
      host.id = 'host';
      host.innerHTML = clean;
      document.body.appendChild(host);
    }, (vector.raw ? (html) => html : sanitize)(`${vector.html}${TAIL}`));
    // SMIL animations and resource loads settle asynchronously.
    await page.waitForTimeout(350);
    if (inspect) {
      await inspect(page, record);
    } else {
      record.problems = await page.evaluate(auditRoot, { selector: HOST });
      record.tail = await page.evaluate(() => Boolean(document.querySelector('#proof-tail')));
      for (const [x, y] of (await page.evaluate(pokeRoot, HOST)).slice(0, 8)) {
        await page.mouse.click(x, y);
      }
      await page.waitForTimeout(300);
    }
  } finally {
    await page.close().catch(() => {});
  }
  return record;
}

async function renderLevel(browser, sanitize) {
  const context = await browser.newContext();
  // Catch-all for every page of the context: nothing reaches the network.
  await context.route('**/*', (route) => route.abort());
  try {
    const run = (vector, inspect) => renderVector(context, sanitize, vector, inspect);
    return {
      unsanitized: await run(UNSANITIZED),
      harmless: await run(HARMLESS),
      legit: await run({ id: 'legitimate markup', html: LEGIT.html }, async (page, record) => {
        record.legit = legitGaps(await page.evaluate(readLegit, { selector: HOST, editor: false }));
        record.problems = await page.evaluate(auditRoot, { selector: HOST });
      }),
      vectors: await pool(HOSTILE, 4, (vector) => run(vector)),
    };
  } finally {
    await context.close();
  }
}

async function importLevel(browser, baseUrl) {
  const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openwrite-sanitizer-'));
  const fixture = (name, content) => {
    const file = path.join(fixtureDir, name);
    fs.writeFileSync(file, content);
    return file;
  };
  const interleaved = HOSTILE.map((vector, index) => `${vector.html}\n<p>KEPT-${index}</p>`).join('\n');
  const hostileSidecar = {
    version: '0.4',
    title: 'Hostile Sidecar',
    doc: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'JS-LINK ', marks: [{ type: 'link', attrs: { href: 'javascript:window.__mark("sidecar-js")' } }] },
            { type: 'text', text: 'VBS-LINK ', marks: [{ type: 'link', attrs: { href: 'vbscript:msgbox(1)' } }] },
            { type: 'text', text: 'ENT-LINK ', marks: [{ type: 'link', attrs: { href: '&#106;avascript:window.__mark("sidecar-ent")' } }] },
            { type: 'text', text: 'DATA-LINK ', marks: [{ type: 'link', attrs: { href: 'data:text/html,<script>window.__mark("sidecar-data")</script>' } }] },
            { type: 'text', text: 'SIDECAR-KEPT' },
          ],
        },
        {
          type: 'image',
          attrs: { src: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9IndpbmRvdy5fX21hcmsoJ3NpZGVjYXItc3ZnJykiLz4=', alt: 'Evil SVG' },
        },
        {
          type: 'image',
          attrs: { src: 'javascript:window.__mark("sidecar-img-js")', alt: 'Evil JS Image' },
        },
      ],
    },
    comments: [],
  };
  const files = [
    { file: fixture('hostile.html', `<html><body>${interleaved}</body></html>`), name: 'hostile.html', prefix: 'KEPT-' },
    {
      file: fixture('hostile.md', HOSTILE.map((v, i) => `${v.html}\n\nKEPT-MD-${i}\n`).join('\n')),
      name: 'hostile.md',
      prefix: 'KEPT-MD-',
    },
    {
      file: fixture('hostile.openwrite.json', JSON.stringify(hostileSidecar)),
      name: 'hostile.openwrite.json',
      sidecar: true,
    },
    { file: fixture('legit.html', `<html><body>${LEGIT.html}</body></html>`), name: 'legit.html' },
  ];

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const shared = { marks: [], external: [], errors: [] };
  try {
    // One handler for every page of the context: the app origin passes, nothing else leaves the machine.
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (/^(data|blob):/.test(url) || url.startsWith(baseUrl)) return route.continue();
      shared.external.push(url);
      return route.abort();
    });
    const page = await context.newPage();
    Object.assign(shared, { errors: collectRuntimeErrors(page) });
    await page.exposeFunction('__reportMark', (id) => shared.marks.push(id));
    await page.addInitScript(() => {
      window.__mark = (id) => window.__reportMark(id);
    });
    seedLocalFlags(page);
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector(EDITOR);
    // The editor stays read-only until the persisted session has been hydrated.
    await page.waitForFunction(
      () => document.querySelector('.ow-prose')?.getAttribute('contenteditable') === 'true',
      { timeout: 15000 },
    );

    // Everything the listeners saw since the previous record belongs to the step in between.
    const records = [];
    const start = { marks: 0, external: 0, errors: 0 };
    const tally = (record) => {
      for (const key of ['marks', 'external', 'errors']) {
        record[key] = shared[key].slice(start[key]);
        start[key] = shared[key].length;
      }
      records.push(record);
    };
    const bootRecord = newRecord('app boot');
    const cspContent = await page.evaluate(
      () => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '',
    );
    for (const directive of ["default-src 'self'", "base-uri 'none'", "form-action 'none'", "object-src 'none'"]) {
      if (!cspContent.includes(directive)) {
        bootRecord.problems.push(`missing CSP directive ${directive}`);
      }
    }
    tally(bootRecord);

    for (const { file, name, prefix, sidecar } of files) {
      await page.setInputFiles('input[type="file"]', file);
      await page.waitForFunction(
        (imported) => document.body.innerText.includes(`Imported ${imported}`),
        name,
        { timeout: 15000 },
      );
      await page.waitForTimeout(600);
      const record = newRecord(name);
      record.problems = await page.evaluate(auditRoot, { selector: EDITOR, editor: true });
      if (sidecar) {
        const text = await page.evaluate((root) => document.querySelector(root).textContent, EDITOR);
        if (!text.includes('SIDECAR-KEPT')) record.missing = ['SIDECAR-KEPT'];
        // Also switch to Paged Preview and verify preview DOM has zero unsafe href/src attributes.
        const previewBtn = page.getByRole('button', { name: /Preview|Vorschau/i }).first();
        if (await previewBtn.isVisible().catch(() => false)) {
          await previewBtn.click();
          await page.waitForSelector('.ow-paged-stack', { timeout: 5000 });
          await page.waitForTimeout(300);
          const previewProblems = await page.evaluate(auditRoot, { selector: '.ow-paged-stack', editor: true });
          record.problems.push(...previewProblems);
          const writeBtn = page.getByRole('button', { name: /Write|Schreiben/i }).first();
          if (await writeBtn.isVisible().catch(() => false)) {
            await writeBtn.click();
            await page.waitForSelector(EDITOR, { timeout: 5000 });
          }
        }
        tally(record);
        continue;
      }
      if (!prefix) {
        record.legit = legitGaps(await page.evaluate(readLegit, { selector: EDITOR, editor: true }));
        tally(record);
        continue;
      }
      const text = await page.evaluate((root) => document.querySelector(root).textContent, EDITOR);
      record.missing = HOSTILE.filter((_, index) => !text.includes(`${prefix}${index}`)).map((vector) => vector.id);
      // A reader clicks the links, images and controls the import brought in.
      for (const [x, y] of await page.evaluate(clickPoints, { selector: EDITOR, limit: 12 })) {
        await page.mouse.click(x, y);
      }
      await page.waitForTimeout(400);
      tally(record);
    }
    return records;
  } finally {
    await context.close();
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
}

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:sanitizer".');
  }
  const sanitize = await loadSanitizer();
  const verdict = [];
  const check = (record, label, extra = []) => {
    const found = [...reasons(record), ...extra];
    if (found.length) verdict.push(`${label}: ${found.join('; ')}`);
  };

  let browser;
  let server;
  try {
    browser = await launchBrowser();
    const render = await renderLevel(browser, sanitize);

    // Controls first: a harness that cannot see execution, or that cries wolf, proves nothing.
    // The unsanitized control is dirty by design; it only has to be seen.
    if (!render.unsanitized.marks.includes(UNSANITIZED.id)) {
      verdict.push('render control (unsanitized payload must be caught): the payload did not execute');
    }
    check(render.harmless, 'render control (harmless navigation must be silent)');
    check(render.legit, 'render control (legitimate markup)');
    let inert = 0;
    for (const record of render.vectors) {
      if (reasons(record).length) check(record, `render ${record.id}`);
      else inert += 1;
    }
    console.log(`[SANITIZER-PROOF] render level: ${inert}/${render.vectors.length} vectors inert`);

    server = await startPreviewServer();
    const imported = await importLevel(browser, server.baseUrl);
    for (const record of imported) check(record, `import ${record.id}`);
    console.log(`[SANITIZER-PROOF] import level: ${imported.length - 1} file(s) imported into the built app`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    server?.stop();
  }

  if (verdict.length) {
    console.error(`[SANITIZER-PROOF] FAIL: ${verdict.length} failed check(s)`);
    for (const line of verdict) console.error(`  ${line}`);
    process.exit(1);
  }
  console.log('[SANITIZER-PROOF] PASS');
  console.log('  - every vector inert: no execution, no external request, no executable markup');
  console.log('  - unsanitized control caught, harmless navigation silent, legitimate markup intact');
}

main().catch((err) => {
  console.error('[SANITIZER-PROOF] FAIL:', err);
  process.exit(1);
});
