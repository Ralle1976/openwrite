/**
 * The types of src/i18n/helpLabels.mjs, which runs as plain node in the
 * generators; this file gives the type check and the dictionaries something to
 * read. The keys are the keys of the dictionaries.
 */
export interface HelpLabels {
  'help.tab.quickStart': string;
  'help.tab.features': string;
  'help.tab.shortcuts': string;
  'help.tab.videos': string;
  'help.page.title': string;
  'help.page.contents': string;
  'help.page.skip': string;
  'help.page.toApp': string;
  'help.page.otherLanguage': string;
  'help.page.onThisPage': string;
  'help.page.filmsNote': string;
  'help.where': string;
  'help.tip': string;
  'help.keys': string;
  'help.action': string;
  'help.allShortcuts': string;
  'help.chapters': string;
  'help.fullScreen': string;
  'help.filmLanguage': string;
  'help.silentFilm': string;
  'help.inWiki': string;
  'help.offline': string;
}

export const HELP_LABELS: { de: HelpLabels; en: HelpLabels };

/** Fills the `{name}` variables of a label. */
export declare function fillLabel(label: string, vars?: Record<string, string | number>): string;
