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
  WALKTHROUGH_LANGUAGE,
} from '../src/core/helpContent.mjs';
import { inlineSpans } from '../src/core/helpInline.mjs';
import { HELP_PAGE_CSS } from './help-page-css.mjs';
import { HELP_LABELS, fillLabel } from '../src/i18n/helpLabels.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The pages, by locale: the German one keeps a German file name. */
export const HELP_PAGE_FILES = { de: 'public/hilfe.html', en: 'public/help.html' };

const escape = (text) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Registry text with its inline spans, as HTML: keys to type as <kbd>, the rest as <code>. */
const rich = (text) =>
  inlineSpans(text)
    .map((span) => {
      if (span.kind === 'text') return escape(span.text);
      const tag = span.kind === 'keys' ? 'kbd' : 'code';
      return `<${tag}>${escape(span.text)}</${tag}>`;
    })
    .join('');

/**
 * A policy as tight as a page without scripts allows. `file:` stands beside
 * `'self'` because a page opened from disk has no origin to match; `data:`
 * for the captions, which travel inside the page.
 */
const CSP =
  "default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; " +
  "img-src data: 'self' file:; media-src data: 'self' file:";

/** The icon tag of the app, so a tab of the help reads as a tab of OpenWrite. */
function readAppIcon() {
  const tag = fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<link rel="icon"[^>]*>/);
  if (!tag) throw new Error('index.html carries no <link rel="icon">: the help pages need the icon of the app');
  return tag[0];
}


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

/**
 * Both caption tracks, each named in its own language; the one of the page is
 * what a reader gets first. They travel inside the page: a browser that opens
 * the page from disk gives it an origin of its own and refuses to load a
 * second file for it, and a silent film without its captions is no help.
 */
function captionTracks(files, locale) {
  const inline = (file) =>
    `data:text/vtt;base64,${fs.readFileSync(path.join(root, 'public', file)).toString('base64')}`;
  const defaultAttr = (language) => (language === locale ? ' default' : '');
  return (
    `        <track src="${inline(files.captions)}" kind="captions" srclang="de" label="Deutsch"${defaultAttr('de')}>\n` +
    `        <track src="${inline(files.captionsEn)}" kind="captions" srclang="en" label="English"${defaultAttr('en')}>`
  );
}

function filmHtml(walkthrough, locale, labels) {
  const files = walkthroughFiles(walkthrough.id);
  const text = walkthrough[locale];
  // The captions speak the language of the page; the app on the film does not, where the two differ.
  const filmLanguage = locale === WALKTHROUGH_LANGUAGE ? '' : ` · ${escape(labels['help.filmLanguage'])}`;
  return `\n    <article class="film" id="w-${walkthrough.id}" aria-labelledby="w-${walkthrough.id}-title">
      <h3 id="w-${walkthrough.id}-title">${escape(text.title)}</h3>
      <p class="summary">${escape(text.summary)}</p>
      <video controls muted preload="none" width="1280" height="800" poster="${files.poster}" aria-label="${escape(text.title)}">
        <source src="${files.video}" type="video/mp4">
${captionTracks(files, locale)}
      </video>
      <p class="film-meta">${escape(fillLabel(labels['help.silentFilm'], { seconds: walkthroughDuration(walkthrough) }))} · ${escape(labels['help.fullScreen'])}${filmLanguage}</p>
      <h4 class="chapters" id="w-${walkthrough.id}-chapters">${escape(labels['help.chapters'])}</h4>
      <ol class="steps" aria-labelledby="w-${walkthrough.id}-chapters">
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
    <style>${HELP_PAGE_CSS}</style>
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
      <h2 id="videos-title">${escape(labels['help.tab.videos'])}</h2>
      <p class="intro">${rich(labels['help.page.filmsNote'])}</p>${films}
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
