/**
 * The labels the help surfaces share: the help center of the app, the offline
 * help pages and the wiki. The i18n dictionaries spread them in, and the
 * generators read them as plain node, so a tab and the chapter it stands for
 * keep one name. What only the help center shows lives in `*.help.ts`.
 *
 * The keys are the keys of the dictionaries. `{name}` is a variable the app
 * interpolates; the generators fill it in themselves.
 */
export const HELP_LABELS = {
  de: {
    'help.tab.quickStart': 'Schnellstart',
    'help.tab.features': 'Funktionen',
    'help.tab.shortcuts': 'Tastenkürzel',
    'help.tab.videos': 'Videos',
    'help.page.title': 'OpenWrite-Hilfe',
    'help.page.contents': 'Inhalt',
    'help.page.skip': 'Zum Inhalt springen',
    'help.page.toApp': 'Zur Anwendung',
    'help.page.otherLanguage': 'English version',
    'help.page.onThisPage': 'Auf dieser Seite',
    'help.page.description': 'OpenWrite-Hilfe – offline lesbar, durchsuchbar und mit Video-Walkthroughs.',
    'help.page.filmsNote':
      'Die Filme liegen im Ordner `help/videos/` neben dieser Datei; ihre Kapitel stehen hier auch als Text.',
    'help.page.switchLabel': 'Sprache und Anwendung wechseln',
    'help.where': 'Wo',
    'help.tip': 'Tipp',
    'help.keys': 'Taste(n)',
    'help.action': 'Aktion',
    'help.allShortcuts': 'Alle Tastenkürzel',
    'help.chapters': 'Kapitel',
    'help.fullScreen': 'Im Vollbild auf einem großen Bildschirm ist der Text lesbar',
    'help.filmLanguage': 'Der Film zeigt die deutsche App; seine Untertitel sind auf Deutsch',
    'help.silentFilm': 'Stummer Film mit Untertiteln, {seconds} s',
    'help.inWiki': 'Im Wiki nachlesen',
    'help.offline': 'Hilfe für offline',
  },
  en: {
    'help.tab.quickStart': 'Quick start',
    'help.tab.features': 'Features',
    'help.tab.shortcuts': 'Shortcuts',
    'help.tab.videos': 'Videos',
    'help.page.title': 'OpenWrite Help',
    'help.page.contents': 'Contents',
    'help.page.skip': 'Skip to content',
    'help.page.toApp': 'Back to the app',
    'help.page.otherLanguage': 'Deutsche Fassung',
    'help.page.onThisPage': 'On this page',
    'help.page.description': 'OpenWrite Help – offline readable, searchable, with video walkthroughs.',
    'help.page.filmsNote':
      'The films are in the `help/videos/` folder next to this file; their chapters are also written out here.',
    'help.page.switchLabel': 'Switch language and app',
    'help.where': 'Where',
    'help.tip': 'Tip',
    'help.keys': 'Key(s)',
    'help.action': 'Action',
    'help.allShortcuts': 'All shortcuts',
    'help.chapters': 'Chapters',
    'help.fullScreen': 'Full screen on a large display makes the text readable',
    'help.filmLanguage': 'The film shows the German app; its captions are in English',
    'help.silentFilm': 'Silent film with captions, {seconds} s',
    'help.inWiki': 'Read in the wiki',
    'help.offline': 'Offline help',
  },
};

/** Fills the `{name}` variables of a label. */
export function fillLabel(label, vars = {}) {
  return label.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}
