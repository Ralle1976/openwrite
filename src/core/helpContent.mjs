/**
 * The help of OpenWrite, in one place.
 *
 * The help center, the offline help pages, the reference pages of the wiki and
 * the chapters of the walkthroughs all read this registry, in German and in
 * English. Backticks in a text mark inline code; a UI label stands in them.
 *
 * A feature is part of the help through its entry in `HELP_FEATURES`. The
 * drift gate (`npm run docs:check-drift`) refuses a registry that forgot a
 * command, a dialog, a ribbon group or a proof, and a generated page that is
 * stale.
 */
import { HELP_WALKTHROUGHS, WALKTHROUGH_FORMAT, WALKTHROUGH_LANGUAGE } from './helpWalkthroughs.mjs';
import { HELP_FEATURES_REVIEW } from './helpFeaturesReview.mjs';
import { HELP_FEATURES_PRO } from './helpFeaturesPro.mjs';
import { HELP_FEATURES_START } from './helpFeaturesStart.mjs';
import { HELP_FEATURES_EDITING } from './helpFeaturesEditing.mjs';
import { HELP_FEATURES_LAYOUT } from './helpFeaturesLayout.mjs';

export const HELP_WIKI_BASE = 'https://github.com/Ralle1976/openwrite/blob/main/docs/wiki';
export const HELP_HOME_URL = `${HELP_WIKI_BASE}/Home.md`;
export const HELP_PRO_GUIDE_URL = `${HELP_WIKI_BASE}/Pro-Workflows.md`;
export const HELP_GITHUB_WIKI_URL = 'https://github.com/Ralle1976/openwrite/wiki';

/** Pages a reader may read in any order; the narrative pages are written by hand. */
export const HELP_NARRATIVE_PAGES = ['Home', 'Pro-Workflows'];

/**
 * The pages of the reference, in reading order. `file` is the stem of the wiki
 * page under docs/wiki/; the help center groups its features by the same page.
 */
export const HELP_PAGES = [
  {
    id: 'start',
    file: 'Getting-Started',
    de: 'Erste Schritte',
    en: 'Getting started',
    intro: {
      de: 'Vom leeren Blatt zum ersten Dokument: Hilfe, Vorlagen und die Wege durch die Oberfläche.',
      en: 'From the blank sheet to a first document: help, templates and the ways through the interface.',
    },
  },
  {
    id: 'editing',
    file: 'Editing-and-Typography',
    de: 'Schreiben & Formatieren',
    en: 'Editing & typography',
    intro: { de: 'Text schreiben, formatieren und wiederfinden.', en: 'Write, format and find text.' },
  },
  {
    id: 'layout',
    file: 'Page-Setup-and-Layout',
    de: 'Seitenlayout',
    en: 'Page setup & layout',
    intro: {
      de: 'Papier, Ränder, Spalten, Kopf- und Fußzeilen: die Seite als Ganzes.',
      en: 'Paper, margins, columns, headers and footers: the page as a whole.',
    },
  },
  {
    id: 'tables',
    file: 'Tables',
    de: 'Tabellen',
    en: 'Tables',
    intro: {
      de: 'Tabellen anlegen, formatieren, sortieren und ausrechnen.',
      en: 'Create, format, sort and calculate tables.',
    },
  },
  {
    id: 'review',
    file: 'Review-and-Proofing',
    de: 'Überprüfen',
    en: 'Review & proofing',
    intro: {
      de: 'Änderungen aufzeichnen, Notizen setzen, Rechtschreibung prüfen.',
      en: 'Record changes, add notes, check spelling.',
    },
  },
  {
    id: 'references',
    file: 'Footnotes-and-Sources',
    de: 'Fußnoten & Quellen',
    en: 'Footnotes & sources',
    intro: {
      de: 'Fußnoten, Quellen und Literaturverzeichnis.',
      en: 'Footnotes, sources and the bibliography.',
    },
  },
  {
    id: 'merge',
    file: 'Mail-Merge',
    de: 'Serienbrief',
    en: 'Mail merge',
    intro: { de: 'Ein Dokument, viele Empfänger.', en: 'One document, many recipients.' },
  },
  {
    id: 'files',
    file: 'Files-Privacy-and-Library',
    de: 'Dateien & Aufbewahrung',
    en: 'Files & keeping',
    intro: {
      de: 'Dateien lesen und schreiben, und was dieser Browser aufbewahrt.',
      en: 'Read and write files, and what this browser keeps.',
    },
  },
];

/** The first steps of the Quick start tab, in order. */
export const HELP_QUICK_START = [
  {
    de: 'Öffne mit `Neu` eine Vorlage oder schreibe auf dem leeren Blatt los.',
    en: 'Open a template with `New`, or start typing on the blank sheet.',
  },
  {
    de: 'Markiere Text und formatiere ihn auf der Registerkarte `Start` des Menübands.',
    en: 'Select text and format it on the `Home` tab of the ribbon.',
  },
  {
    de: 'Lege unter `Layout` Papierformat, Ränder sowie Kopf- und Fußzeile fest.',
    en: 'Set the paper size, the margins and the header under `Layout`.',
  },
  {
    de: 'Schalte `Änderungen` ein, wenn andere deinen Text prüfen sollen.',
    en: 'Switch on `Track` when others should review your text.',
  },
  {
    de: 'Exportiere über `Export` nach Word, OpenDocument, PDF, HTML oder Markdown.',
    en: 'Export through `Export` to Word, OpenDocument, PDF, HTML or Markdown.',
  },
];

/** Every feature of the help, in the order of `HELP_PAGES`. */
export const HELP_FEATURES = [
  ...HELP_FEATURES_START,
  ...HELP_FEATURES_EDITING,
  ...HELP_FEATURES_LAYOUT,
  ...HELP_FEATURES_REVIEW,
  ...HELP_FEATURES_PRO,
];

export { HELP_WALKTHROUGHS, WALKTHROUGH_FORMAT, WALKTHROUGH_LANGUAGE };

const byPage = (page) => HELP_FEATURES.filter((feature) => feature.page === page);

export function featureById(id) {
  const feature = HELP_FEATURES.find((entry) => entry.id === id);
  if (!feature) throw new Error(`No help feature has the id "${id}"`);
  return feature;
}

export function pageById(id) {
  const page = HELP_PAGES.find((entry) => entry.id === id);
  if (!page) throw new Error(`No help page has the id "${id}"`);
  return page;
}

/** The features of a page, in the order they are written down. */
export const featuresOfPage = byPage;

export function wikiUrl(pageId, featureId, locale = 'en') {
  const anchor = featureId ? `#f-${featureId}` : '';
  const folder = locale === 'de' ? 'de/' : '';
  return `${HELP_WIKI_BASE}/${folder}${pageById(pageId).file}.md${anchor}`;
}

/**
 * Where a walkthrough's files live under `public/`. The captions come in both
 * languages: `<id>.vtt` is the German one, `<id>.en.vtt` the English one.
 */
export function walkthroughFiles(id) {
  return {
    video: `help/videos/${id}.mp4`,
    poster: `help/videos/${id}.png`,
    captions: `help/videos/${id}.vtt`,
    captionsEn: `help/videos/${id}.en.vtt`,
  };
}

/** The second a step of a walkthrough begins at in its film: after the title card, in the rhythm of the storyboard. */
export function walkthroughStepStart(step) {
  return WALKTHROUGH_FORMAT.titleSeconds + step * WALKTHROUGH_FORMAT.stepSeconds;
}

export function walkthroughDuration(walkthrough) {
  // The film ends where a further step would begin.
  return walkthroughStepStart(walkthrough.steps.length);
}
