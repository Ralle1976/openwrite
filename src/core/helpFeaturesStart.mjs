/**
 * The help entries of the first steps: help, templates, navigation, the status bar, statistics and the language.
 * They are part of `HELP_FEATURES` in helpContent.mjs, which also states the
 * shape of an entry and the rules of the drift gate.
 */
export const HELP_FEATURES_START = [
  {
    id: 'help-center',
    page: 'start',
    commands: ['help.shortcuts'],
    modals: ['help', 'shortcuts', 'tour'],
    proofs: ['proof:help'],
    shortcuts: [
      {
        command: 'help.shortcuts',
        keys: 'Ctrl + / or F1',
        de: 'Tastenkürzel-Fenster ein- und ausblenden',
        en: 'Toggle the keyboard shortcuts window',
      },
    ],
    de: {
      title: 'Hilfe-Center',
      where: 'Kopfleiste oben rechts: Knopf `?`',
      summary:
        'Das Hilfe-Center erklärt jede Funktion mit ihren Schritten, zeigt alle Tastenkürzel und spielt kurze Walkthroughs ab. Es braucht kein Netzwerk.',
      steps: [
        'Öffne es über den `?`-Knopf oben rechts.',
        'Schnellstart nennt die ersten Schritte und verlinkt die Online-Doku und die Offline-Hilfe.',
        'Funktionen durchsucht alle Einträge. Ein Klick klappt Schritte und Tastenkürzel eines Eintrags auf.',
        'Tastenkürzel zeigt dieselbe Liste wie das Tastenkürzel-Fenster.',
        'Video-Walkthroughs spielt stumme Aufnahmen mit Untertiteln ab; ein Klick auf ein Kapitel springt dorthin.',
      ],
      tip: 'Die Offline-Hilfe liegt als `hilfe.html` neben der App und öffnet auch ohne Netzwerk.',
    },
    en: {
      title: 'Help center',
      where: 'Top bar, top right: the `?` button',
      summary:
        'The help center explains every feature with its steps, lists every keyboard shortcut and plays short walkthroughs. It needs no network.',
      steps: [
        'Open it with the `?` button at the top right.',
        'Quick start gives the first steps and links the online documentation and the offline help.',
        'Features searches every entry. A click unfolds the steps and shortcuts of an entry.',
        'Shortcuts shows the same list as the shortcuts window.',
        'Video walkthroughs plays silent recordings with captions; a click on a chapter jumps there.',
      ],
      tip: 'The offline help sits next to the app as `help.html` and opens without a network.',
    },
  },
  {
    id: 'templates',
    page: 'start',
    commands: ['file.newFromTemplate'],
    modals: ['templates'],
    proofs: ['proof:pro'],
    shortcuts: [
      {
        command: 'file.newFromTemplate',
        keys: 'Ctrl + Alt + N',
        de: 'Neues Dokument aus Vorlage',
        en: 'New document from template',
      },
    ],
    de: {
      title: 'Beispiele & Vorlagen',
      where: 'Kopfleiste: `Neu` · Start → Bearbeiten → Beispiele & Vorlagen',
      summary:
        'OpenWrite startet mit einem leeren Blatt. Zehn Vorlagen geben einem neuen Dokument seine Struktur: Geschäftsbrief nach DIN 5008, Rechnung, Vertrag im Review-Modus, Lebenslauf, Serienbrief, Handbuch mit Inhaltsverzeichnis, Projektbericht, technische Spezifikation und Protokoll.',
      steps: [
        'Öffne die Galerie über `Neu` in der Kopfleiste oder über Start → Beispiele & Vorlagen.',
        'Blättre durch die Vorlagen; jede Karte sagt, was das Dokument enthält.',
        'Wähle eine Vorlage aus; sie öffnet sich als neues Dokument im Editor.',
        'Ändere Text, Titel und Seitenlayout frei. Eine Vorlage legt nur den Anfang fest.',
      ],
    },
    en: {
      title: 'Examples & templates',
      where: 'Top bar: `New` · Home → Editing → Examples & Templates',
      summary:
        'OpenWrite starts on a blank sheet. Ten templates give a new document its structure: a DIN 5008 business letter, an invoice, a contract in review mode, a CV, a mail merge letter, a handbook with a table of contents, a project report, a technical specification and meeting minutes.',
      steps: [
        'Open the gallery through `New` in the top bar or through Home → Examples & Templates.',
        'Browse the templates; every card says what the document holds.',
        'Pick a template; it opens as a new document in the editor.',
        'Change text, title and page layout as you like. A template only sets the start.',
      ],
    },
  },
  {
    id: 'navigation',
    page: 'start',
    commands: ['palette.toggle', 'nav.toggleOutline', 'view.togglePreview'],
    proofs: [],
    ribbon: ['ribbon.group.views', 'ribbon.group.panels'],
    shortcuts: [
      { command: 'palette.toggle', keys: 'Ctrl + K', de: 'Befehlspalette öffnen', en: 'Open Command Palette' },
      {
        command: 'nav.toggleOutline',
        keys: 'Ctrl + Alt + O',
        de: 'Dokumentgliederung ein-/ausblenden',
        en: 'Toggle Document Outline',
      },
      {
        command: 'view.togglePreview',
        keys: 'Ctrl + Shift + P',
        de: 'Seitenansicht umschalten',
        en: 'Toggle Paged Preview',
      },
    ],
    de: {
      title: 'Befehlspalette, Gliederung und Seitenansicht',
      where: 'Kopfleiste: `Schreiben` und `Seitenansicht` · Ansicht → Bereiche',
      summary:
        'Befehlspalette, Gliederung und Seitenansicht bringen dich zu jedem Befehl, jedem Abschnitt und zum Druckbild.',
      steps: [
        '`Ctrl + K` öffnet die Befehlspalette. Tippe, um einen Befehl zu finden.',
        'Die Gliederung listet die Überschriften. Ein Klick springt zum Abschnitt.',
        'Die Seitenansicht zeigt das Dokument seitenweise, so wie es gedruckt wird.',
        'Der Zoom steht unten in der Statusleiste: 90, 100, 110 oder 125 %.',
      ],
    },
    en: {
      title: 'Command palette, outline and paged preview',
      where: 'Top bar: `Write` and `Paged Preview` · View → Panels',
      summary:
        'The command palette, the outline and the paged preview take you to any command, any section and to the printed page.',
      steps: [
        '`Ctrl + K` opens the command palette. Type to find a command.',
        'The outline lists the headings. A click jumps to the section.',
        'The paged preview shows the document page by page, as it will print.',
        'The zoom sits in the status bar: 90, 100, 110 or 125 %.',
      ],
    },
  },
  {
    id: 'status-bar',
    page: 'start',
    commands: [],
    proofs: ['proof:version'],
    ribbon: ['ribbon.group.zoom'],
    shortcuts: [],
    de: {
      title: 'Statusleiste',
      where: 'Unten am Rand des Fensters · Ansicht → Zoom',
      summary:
        'Die Statusleiste zeigt Seite, Wörter, Zeichen und Lesezeit, den Modus, den Zoom und die Version des Builds.',
      steps: [
        'Ein Klick auf die Wortzahl öffnet die Statistik.',
        'Ein Rechtschreibhinweis erscheint als Chip mit einem Vorschlag; ein Klick übernimmt ihn.',
        'Der Zoom steht im Menü rechts und auf der Registerkarte Ansicht.',
        'Die Versionsangabe nennt die Version und den Build.',
      ],
    },
    en: {
      title: 'Status bar',
      where: 'Along the bottom of the window · View → Zoom',
      summary:
        'The status bar shows the page, words, characters and reading time, the mode, the zoom and the version of the build.',
      steps: [
        'A click on the word count opens the statistics.',
        'A spelling hint appears as a chip with a suggestion; a click applies it.',
        'The zoom sits in the menu on the right and on the View tab.',
        'The version names the release and the build.',
      ],
    },
  },
  {
    id: 'statistics',
    page: 'start',
    commands: ['nav.toggleStats'],
    proofs: ['proof:pro'],
    shortcuts: [],
    de: {
      title: 'Statistik',
      where: 'Ansicht → Bereiche → Statistik · Klick auf die Wortzahl in der Statusleiste',
      summary:
        'Die Statistik zählt Wörter, Zeichen, Sätze und Absätze und schätzt Lesezeit und Lesbarkeit.',
      steps: [
        'Öffne den Drawer über Ansicht → Statistik oder über die Wortzahl unten.',
        'Textumfang zählt Wörter, Zeichen, Sätze und Absätze, auch in einer Markierung.',
        'Seiten & Lesefluss zeigt die Seitenzahl, die Lesezeit und die Lesbarkeit.',
        'Dokumentstruktur & Review zählt Überschriften, Tabellen, Bilder, Fußnoten, offene Änderungen und offene Notizen.',
      ],
    },
    en: {
      title: 'Statistics',
      where: 'View → Panels → Statistics · click the word count in the status bar',
      summary:
        'The statistics count words, characters, sentences and paragraphs, and estimate reading time and readability.',
      steps: [
        'Open the drawer through View → Statistics or through the word count below.',
        'Text Volume counts words, characters, sentences and paragraphs, in a selection too.',
        'Pages & Pacing shows the page count, the reading time and the readability.',
        'Document Structure & Review counts headings, tables, images, footnotes, open changes and open notes.',
      ],
    },
  },
  {
    id: 'interface-language',
    page: 'start',
    commands: [],
    proofs: ['proof:i18n'],
    shortcuts: [],
    de: {
      title: 'Sprache der Oberfläche',
      where: 'Kopfleiste: `DE` / `EN`',
      summary: 'Die Oberfläche gibt es auf Deutsch und Englisch. Die Wahl bleibt in diesem Browser gespeichert.',
      steps: [
        'Klicke oben auf `DE` oder `EN`, um zu wechseln.',
        'Menüband, Dialoge und Meldungen wechseln sofort mit; das Dokument bleibt unverändert.',
        'Beim ersten Start richtet sich die Sprache nach der Sprache des Browsers.',
      ],
    },
    en: {
      title: 'Interface language',
      where: 'Top bar: `DE` / `EN`',
      summary: 'The interface comes in German and English. The choice stays stored in this browser.',
      steps: [
        'Click `DE` or `EN` at the top to switch.',
        'The ribbon, dialogs and messages switch at once; the document stays as it is.',
        'On a first start the language follows the language of the browser.',
      ],
    },
  },
];
