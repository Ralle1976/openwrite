#!/usr/bin/env node
/**
 * scripts/build-help-pages.mjs — the offline help pages
 *
 * Writes `public/hilfe.html` (German) and `public/help.html` (English) from the
 * help registry. A page carries no script and makes no request: it opens from a
 * USB stick and on a machine without a server, with the walkthrough films
 * beside it under `help/videos/`. The drift gate rebuilds both pages in memory
 * and compares, so they cannot fall behind the help center.
 *
 *   node scripts/build-help-pages.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HELP_FEATURES,
  HELP_PAGES,
  HELP_QUICK_START,
  HELP_WALKTHROUGHS,
  featuresOfPage,
  walkthroughDuration,
  walkthroughFiles,
} from '../src/core/helpContent.mjs';
import { HELP_LABELS, fillLabel } from '../src/i18n/helpLabels.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The pages, by locale: the German one keeps a German file name. */
export const HELP_PAGE_FILES = { de: 'public/hilfe.html', en: 'public/help.html' };

const escape = (text) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Registry text with its inline code, as HTML. */
const rich = (text) =>
  text
    .split(/(`[^`]+`)/g)
    .map((part) => (part.startsWith('`') ? `<code>${escape(part.slice(1, -1))}</code>` : escape(part)))
    .join('');

/**
 * A policy as tight as a page without scripts allows. `file:` stands beside
 * `'self'` because a page opened from disk has no origin to match.
 */
const CSP =
  "default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; " +
  "img-src data: 'self' file:; media-src 'self' file:";

/** The icon tag of the app, so a tab of the help reads as a tab of OpenWrite. */
function readAppIcon() {
  const tag = fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<link rel="icon"[^>]*>/);
  if (!tag) throw new Error('index.html carries no <link rel="icon">: the help pages need the icon of the app');
  return tag[0];
}

const CSS = `
  :root {
    --accent: #1f5e4b;
    --paper: #fff;
    --chrome: #f4f5f7;
    --border: #d5dbe4;
    --border-strong: #bcc5d3;
    --text: #1c1917;
    --muted: #525866;
    --accent-soft: #eaf3ef;
    --font-ui: system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    --font-mono: ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, monospace;
    color-scheme: light;
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    background: var(--chrome);
    color: var(--text);
    font: 16px/1.6 var(--font-ui);
    -webkit-text-size-adjust: 100%;
  }
  code, kbd { font-family: var(--font-mono); font-size: 0.9em; }
  code { background: var(--accent-soft); padding: 0.1em 0.35em; border-radius: 4px; }
  kbd {
    background: var(--paper);
    border: 1px solid var(--border-strong);
    border-bottom-width: 2px;
    border-radius: 4px;
    padding: 0.05em 0.4em;
    white-space: nowrap;
  }
  a { color: var(--accent); text-overflow: ellipsis; }
  :focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .vh {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }
  .skip { position: absolute; left: -999px; top: 0.5rem; background: var(--paper); padding: 0.5rem 1rem; z-index: 2; }
  .skip:focus { left: 0.5rem; }
  header.top { background: var(--paper); border-bottom: 1px solid var(--border); }
  .top-inner { max-width: 72rem; margin: 0 auto; padding: 1.25rem 1.25rem 1rem; }
  .top-inner h1 { margin: 0.25rem 0 0; font: 700 1.75rem/1.2 var(--font-ui); letter-spacing: -0.01em; }
  .brand { margin: 0; color: var(--muted); font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.12em; }
  .switch { display: flex; flex-wrap: wrap; gap: 0.5rem 1.25rem; margin: 0.75rem 0 0; font-size: 0.95rem; }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1.5rem;
    max-width: 72rem;
    margin: 0 auto;
    padding: 1.25rem 1.25rem 4rem;
    overflow-wrap: anywhere;
  }
  .toc { background: var(--paper); border: 1px solid var(--border); border-radius: 10px; padding: 1rem 1.25rem; }
  .toc h2 { margin: 0 0 0.5rem; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.1em; color: var(--muted); }
  .toc ol { margin: 0; padding-left: 1.25rem; }
  .toc li { margin: 0.2rem 0; }
  main { min-width: 0; }
  section, article { background: var(--paper); border: 1px solid var(--border); border-radius: 10px; padding: 1.25rem 1.5rem; margin-bottom: 1.25rem; }
  section > h2 { margin: 0 0 0.5rem; font-size: 1.35rem; line-height: 1.25; }
  section > h2, article > h3 { letter-spacing: -0.01em; }
  .intro { margin: 0 0 0.75rem; color: var(--muted); }
  .onpage { margin: 0 0 1rem; font-size: 0.92rem; }
  .onpage p { margin: 0 0 0.25rem; color: var(--muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.1em; }
  .onpage ul { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; margin: 0; padding: 0; list-style: none; }
  article { padding: 1.25rem 0 0.5rem; border: 0; border-top: 1px solid var(--border); border-radius: 0; margin: 0; }
  article > h3 { margin: 0 0 0.35rem; font-size: 1.12rem; line-height: 1.3; }
  article > :last-child { margin-bottom: 0.75rem; }
  .where { margin: 0 0 0.6rem; color: var(--muted); font-size: 0.95rem; }
  .where-label { color: var(--text); font-weight: 600; }
  .summary { margin: 0 0 0.6rem; }
  .steps { margin: 0 0 0.6rem; padding-left: 1.4rem; }
  .steps li { margin: 0.3rem 0; }
  .tip { margin: 0.75rem 0 0; padding: 0.6rem 0.9rem; background: var(--accent-soft); border-left: 3px solid var(--accent); border-radius: 0 6px 6px 0; }
  table { width: 100%; border-collapse: collapse; margin: 0.75rem 0 0; font-size: 0.95rem; }
  caption { text-align: left; }
  th, td { text-align: left; vertical-align: top; padding: 0.45rem 0.6rem; border-bottom: 1px solid var(--border); }
  thead th { color: var(--muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.08em; }
  tr.group th { background: var(--chrome); font-weight: 600; }
  td:first-child { width: 42%; }
  video { display: block; width: 100%; max-width: 40rem; height: auto; aspect-ratio: 16 / 10; background: var(--chrome); border: 1px solid var(--border); border-radius: 8px; margin: 0.75rem 0 0.5rem; }
  .film-meta { margin: 0; color: var(--muted); font-size: 0.92rem; }
  .film > h3 { margin: 0; }
  @media (min-width: 70rem) {
    .layout { grid-template-columns: 16rem minmax(0, 1fr); gap: 2rem; }
    .toc { position: sticky; top: 1.25rem; align-self: start; max-height: calc(100vh - 2.5rem); overflow-y: auto; }
  }
  @media (max-width: 30rem) {
    section { padding: 1rem; }
    .steps { padding-left: 1.2rem; }
    th, td { padding: 0.4rem 0.4rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    html { scroll-behavior: auto; }
  }
  @media print {
    body { background: var(--paper); }
    .skip, .toc, .switch, video { display: none; }
    .layout { display: block; padding: 0; }
    section, article { border: 0; padding: 0; }
    article { break-inside: avoid; }
    a { color: inherit; }
  }
`;

function featureHtml(feature, locale, labels) {
  const text = feature[locale];
  const rows = feature.shortcuts
    .map((s) => `<tr><td><kbd>${escape(s.keys)}</kbd></td><td>${escape(s[locale])}</td></tr>`)
    .join('\n');
  const table = rows
    ? `\n    <table>
      <caption class="vh">${escape(text.title)}: ${escape(labels['help.tab.shortcuts'])}</caption>
      <thead><tr><th scope="col">${escape(labels['help.keys'])}</th><th scope="col">${escape(labels['help.action'])}</th></tr></thead>
      <tbody>
        ${rows}
      </tbody>
    </table>`
    : '';
  const tip = text.tip
    ? `\n    <p class="tip"><strong>${escape(labels['help.tip'])}:</strong> ${rich(text.tip)}</p>`
    : '';
  return `\n    <article id="f-${feature.id}" aria-labelledby="f-${feature.id}-title">
      <h3 id="f-${feature.id}-title">${escape(text.title)}</h3>
      <p class="where"><span class="where-label">${escape(labels['help.where'])}:</span> ${rich(text.where)}</p>
      <p class="summary">${rich(text.summary)}</p>
      <ol class="steps">
        ${text.steps.map((step) => `<li>${rich(step)}</li>`).join('\n        ')}
      </ol>${tip}${table}
    </article>`;
}

function filmHtml(walkthrough, locale, labels) {
  const files = walkthroughFiles(walkthrough.id);
  const text = walkthrough[locale];
  return `\n    <article class="film" id="w-${walkthrough.id}" aria-labelledby="w-${walkthrough.id}-title">
      <h3 id="w-${walkthrough.id}-title">${escape(text.title)}</h3>
      <p class="summary">${escape(text.summary)}</p>
      <video controls preload="none" width="1280" height="800" poster="${files.poster}" aria-label="${escape(text.title)}">
        <source src="${files.video}" type="video/mp4">
      </video>
      <p class="film-meta">${escape(fillLabel(labels['help.silentFilm'], { seconds: walkthroughDuration(walkthrough) }))}</p>
      <ol class="steps" aria-labelledby="w-${walkthrough.id}-chapters">
        <li class="vh" id="w-${walkthrough.id}-chapters" aria-level="2">${escape(labels['help.chapters'])}</li>
        ${walkthrough.steps.map((step) => `<li>${rich(step[locale])}</li>`).join('\n        ')}
      </ol>
    </article>`;
}

/** The offline help page of one locale, as a complete HTML document. */
export function renderHelpPage(locale) {
  const labels = HELP_LABELS[locale];
  const other = locale === 'de' ? 'en' : 'de';
  const otherFile = path.basename(HELP_PAGE_FILES[other]);
  const icon = readAppIcon();

  const contents = [
    ...HELP_PAGES.map((page) => `<li><a href="#p-${page.id}">${escape(page[locale])}</a></li>`),
    `<li><a href="#shortcuts">${escape(labels['help.allShortcuts'])}</a></li>`,
    `<li><a href="#videos">${escape(labels['help.tab.videos'])}</a></li>`,
  ].join('\n      ');

  const quickStart = `\n    <section id="quick-start" aria-labelledby="quick-start-title">
      <h2 id="quick-start-title">${escape(labels['help.tab.quickStart'])}</h2>
      <ol class="steps">
        ${HELP_QUICK_START.map((step) => `<li>${rich(step[locale])}</li>`).join('\n        ')}
      </ol>
    </section>`;

  const pages = HELP_PAGES.map((page) => {
    const features = featuresOfPage(page.id);
    const onThisPage = features
      .map((feature) => `<li><a href="#f-${feature.id}">${escape(feature[locale].title)}</a></li>`)
      .join('\n        ');
    return `\n    <section id="p-${page.id}" aria-labelledby="p-${page.id}-title">
      <h2 id="${page.id}-title">${escape(page[locale])}</h2>
      <p class="intro">${escape(page.intro[locale])}</p>
      <nav class="onpage" aria-labelledby="${page.id}-onpage">
        <p id="${page.id}-onpage">${escape(labels['help.page.onThisPage'])}</p>
        <ul>
        ${onThisPage}
        </ul>
      </nav>${features.map((feature) => featureHtml(feature, locale, labels)).join('')}
    </section>`;
  });

  const shortcutGroups = HELP_PAGES.map((page) => {
    const rows = featuresOfPage(page.id)
      .flatMap((feature) =>
        feature.shortcuts.map(
          (s) => `<tr><td><kbd>${escape(s.keys)}</kbd></td><td>${escape(s[locale])}</td></tr>`,
        ),
      )
      .join('\n        ');
    return rows
      ? `\n        <tr class="group"><th scope="rowgroup" colspan="2">${escape(page[locale])}</th></tr>
        ${rows}`
      : '';
  }).join('');

  const films = HELP_WALKTHROUGHS.map((walkthrough) => filmHtml(walkthrough, locale, labels)).join('');

  return `<!doctype html>
<html lang="${locale}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="${CSP}">
    <meta name="description" content="${escape(labels['help.page.description'])}">
    ${icon}
    <title>${escape(labels['help.page.title'])}</title>
    <style>${CSS}</style>
  </head>
  <body>
    <a class="skip" href="#main">${escape(labels['help.page.skip'])}</a>
    <header class="top">
      <div class="top-inner">
        <p class="brand">OpenWrite</p>
        <h1>${escape(labels['help.page.title'])}</h1>
        <nav class="switch" aria-label="${escape(labels['help.page.switchLabel'])}">
          <a href="./index.html">${escape(labels['help.page.toApp'])}</a>
          <a href="${otherFile}" lang="${other}" hreflang="${other}">${escape(labels['help.page.otherLanguage'])}</a>
        </nav>
      </div>
    </header>
    <div class="layout">
      <nav class="toc" aria-labelledby="toc-title">
        <h2 id="toc-title">${escape(labels['help.page.contents'])}</h2>
        <ol>
      ${contents}
        </ol>
      </nav>
      <main id="main">${quickStart}${pages}
    <section id="shortcuts" aria-labelledby="shortcuts-title">
      <h2 id="shortcuts-title">${escape(labels['help.allShortcuts'])}</h2>
      <table>
        <caption class="vh">${escape(labels['help.allShortcuts'])}</caption>
        <thead><tr><th scope="col">${escape(labels['help.keys'])}</th><th scope="col">${escape(labels['help.action'])}</th></tr></thead>
        <tbody>${shortcutGroups}
        </tbody>
      </table>
    </section>

    <section id="videos" aria-labelledby="videos-title">
      <h2 id="videos-title">${escape(labels['help.tab.videos'])}</h2>${films}
    </section>
      </main>
    </div>
  </body>
</html>
`;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  for (const [locale, file] of Object.entries(HELP_PAGE_FILES)) {
    fs.writeFileSync(path.join(root, file), renderHelpPage(locale));
    console.log(`[help-pages] wrote ${file}`);
  }
}
