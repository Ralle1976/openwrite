/**
 * The types of src/core/helpContent.mjs.
 *
 * The module runs as plain node in the generators, so it carries no types of
 * its own; this file gives the type check and the tests something to read.
 */
import type { HelpWalkthrough } from './helpWalkthroughs.mjs';

export { HELP_WALKTHROUGHS, WALKTHROUGH_FORMAT, WALKTHROUGH_LANGUAGE } from './helpWalkthroughs.mjs';
export type { HelpWalkthrough, WalkthroughFormat, WalkthroughStep } from './helpWalkthroughs.mjs';

/** One feature in one language. Backticks in a text mark inline code. */
export interface HelpText {
  title: string;
  /** Where the feature lives in the interface, as a path of UI labels. */
  where: string;
  summary: string;
  /** The steps, in the order a reader takes them. */
  steps: string[];
  tip?: string;
}

/** A keyboard shortcut as the shortcuts window shows it. */
export interface HelpShortcut {
  /** The id of the command in the suite's command registry. */
  command: string;
  /** The keys in the display form of the registry, for example `Ctrl + Shift + E`. */
  keys: string;
  de: string;
  en: string;
}

export interface HelpFeature {
  id: string;
  /** The id of the `HELP_PAGES` entry the feature is documented on. */
  page: string;
  /** Every command of the registry that belongs to the feature. */
  commands: string[];
  /** The dialogs of `ActiveModal` the feature opens. */
  modals?: string[];
  /** The npm scripts that prove the feature in a browser. */
  proofs: string[];
  /** The translation keys of the ribbon groups the feature documents. */
  ribbon?: string[];
  shortcuts: HelpShortcut[];
  de: HelpText;
  en: HelpText;
}

export interface HelpPage {
  id: string;
  /** The stem of the wiki page under docs/wiki/. */
  file: string;
  de: string;
  en: string;
  intro: { de: string; en: string };
}

export interface HelpStep {
  de: string;
  en: string;
}

export const HELP_WIKI_BASE: string;
export const HELP_HOME_URL: string;
export const HELP_PRO_GUIDE_URL: string;
export const HELP_GITHUB_WIKI_URL: string;
/** The wiki pages written by hand, by file stem. */
export const HELP_NARRATIVE_PAGES: string[];
export const HELP_PAGES: HelpPage[];
export const HELP_QUICK_START: HelpStep[];
/** Every feature, in the order of `HELP_PAGES`. */
export const HELP_FEATURES: HelpFeature[];

/** Throws when no feature has the id. */
export declare function featureById(id: string): HelpFeature;
/** Throws when no page has the id. */
export declare function pageById(id: string): HelpPage;
export declare const featuresOfPage: (pageId: string) => HelpFeature[];
/** The online address of a wiki page, or of a feature's anchor on it. */
export declare function wikiUrl(pageId: string, featureId?: string, locale?: 'de' | 'en'): string;
/** The paths of a walkthrough's files under `public/`. */
export declare function walkthroughFiles(id: string): {
  video: string;
  poster: string;
  /** The German captions. */
  captions: string;
  /** The English captions. */
  captionsEn: string;
};
/** The second a step of a walkthrough begins at in its film. */
export declare function walkthroughStepStart(step: number): number;
/** The length of a walkthrough in seconds, as its storyboard lays it out. */
export declare function walkthroughDuration(walkthrough: HelpWalkthrough): number;
