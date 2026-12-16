/**
 * The walkthroughs of the help center: what each step of a silent film says.
 * `scripts/help-walkthroughs.mjs` films the steps against these captions.
 */
/**
 * A walkthrough is a silent film: stills of the real app, each with a caption.
 * A title card opens every film; every step then holds for `stepSeconds`.
 */
export const WALKTHROUGH_FORMAT = Object.freeze({
  width: 1280,
  height: 800,
  titleSeconds: 3,
  stepSeconds: 4,
});

/**
 * The language of the app the films show; only the captions come in both.
 * A page in another language than this one says so under a film.
 */
export const WALKTHROUGH_LANGUAGE = 'de';

/** `scripts/help-walkthroughs.mjs` films the steps; the captions stand here. */
export const HELP_WALKTHROUGHS = [
  {
    id: 'track-changes',
    features: ['track-changes'],
    de: {
      title: 'Änderungen aufzeichnen und annehmen',
      summary: 'Ein Vertrag mit aufgezeichneten Änderungen wird geprüft: Einfügungen annehmen, Löschungen ablehnen.',
    },
    en: {
      title: 'Record and accept changes',
      summary: 'A contract with recorded changes is reviewed: insertions accepted, deletions rejected.',
    },
    steps: [
      {
        feature: 'track-changes',
        de: 'Über `Neu` die Vorlage Beratungsvertrag öffnen: Sie kommt mit aufgezeichneten Änderungen.',
        en: 'Open the template Consulting Offer through `New`: it comes with recorded changes.',
      },
      {
        feature: 'track-changes',
        de: 'Im Dokument steht Eingefügtes unterstrichen und Gelöschtes durchgestrichen.',
        en: 'In the document, an insertion is underlined and a deletion is struck through.',
      },
      {
        feature: 'track-changes',
        de: 'Solange die Aufzeichnung läuft, wird auch neuer Text als Änderung markiert.',
        en: 'While the recording runs, new text is marked as a change too.',
      },
      {
        feature: 'track-changes',
        de: 'Die Liste der Änderungen zeigt jede Änderung mit ihrem Autor.',
        en: 'The list of changes shows every change with its author.',
      },
      {
        feature: 'track-changes',
        de: 'Annehmen übernimmt eine Änderung in den Text; ablehnen wirft sie weg.',
        en: 'Accept folds a change into the text; reject drops it.',
      },
    ],
  },
  {
    id: 'mail-merge',
    features: ['mail-merge'],
    de: {
      title: 'Serienbrief mit einer Empfängerliste',
      summary: 'Platzhalter im Brief, eine Liste mit Empfängern, und ein Brief je Datensatz.',
    },
    en: {
      title: 'Mail merge with a recipient list',
      summary: 'Placeholders in the letter, a list of recipients, and one letter per record.',
    },
    steps: [
      {
        feature: 'mail-merge',
        de: 'Die Vorlage Serienbrief + Muster-CSV öffnen: Die Felder stehen in doppelten geschweiften Klammern.',
        en: 'Open the template Mail Merge Letter + CSV: its fields stand in double braces.',
      },
      {
        feature: 'mail-merge',
        de: 'Unter `Import` die Serienbrief-Quelle öffnen und die Beispiel-Liste laden.',
        en: 'Under `Import`, open the mail merge source and load the sample list.',
      },
      {
        feature: 'mail-merge',
        de: 'Die Datensatz-Leiste zeigt, wie viele Datensätze geladen sind.',
        en: 'The record bar shows how many records are loaded.',
      },
      {
        feature: 'mail-merge',
        de: 'Die Live-Vorschau setzt die Werte des Datensatzes in den Brief ein.',
        en: 'The live preview puts the values of the record into the letter.',
      },
      {
        feature: 'mail-merge',
        de: 'Mit dem nächsten Datensatz wechselt der Brief zum nächsten Empfänger.',
        en: 'With the next record, the letter moves on to the next recipient.',
      },
    ],
  },
  {
    id: 'page-setup-pro',
    features: ['page-setup-pro'],
    de: {
      title: 'Spalten, Wasserzeichen und Seitenrand',
      summary: 'Das Seitenlayout gibt einer Seite zwei Spalten, ein Wasserzeichen und einen Rand.',
    },
    en: {
      title: 'Columns, watermark and page border',
      summary: 'The page setup gives a page two columns, a watermark and a border.',
    },
    steps: [
      {
        feature: 'page-setup-pro',
        de: 'Auf der Registerkarte `Layout` das Seitenlayout öffnen.',
        en: 'Open the page setup on the `Layout` tab.',
      },
      {
        feature: 'page-setup-pro',
        de: 'Unter Spalten zwei Spalten mit Trennlinie wählen.',
        en: 'Under Columns, choose two columns with a divider line.',
      },
      {
        feature: 'page-setup-pro',
        de: 'Das Wasserzeichen einschalten und seinen Text eingeben.',
        en: 'Switch the watermark on and enter its text.',
      },
      {
        feature: 'page-setup-pro',
        de: 'Den Seitenrand einschalten und Linienart und Linienfarbe wählen.',
        en: 'Switch the page border on and choose its line style and colour.',
      },
    ],
  },
  {
    id: 'table-formulas',
    features: ['table-sort-formulas', 'tables'],
    de: {
      title: 'Tabelle sortieren und eine Summe rechnen',
      summary: 'Die Tabellenleiste sortiert eine Spalte und rechnet die Summe einer Spalte aus.',
    },
    en: {
      title: 'Sort a table and calculate a sum',
      summary: 'The table bar sorts a column and calculates the sum of a column.',
    },
    steps: [
      {
        feature: 'tables',
        de: 'Eine Tabelle einfügen und Zahlen in eine Spalte schreiben.',
        en: 'Insert a table and type numbers into a column.',
      },
      {
        feature: 'table-sort-formulas',
        de: 'Steht der Cursor in der Tabelle, erscheint ihre Leiste mit Sortieren und Formel.',
        en: 'With the cursor in the table, its bar appears with the sort and the formula.',
      },
      {
        feature: 'table-sort-formulas',
        de: 'Die Zelle unter den Zahlen markieren und im Menü `Formel` die Summe wählen.',
        en: 'Select the cell under the numbers and choose the sum in the `Formula` menu.',
      },
      {
        feature: 'table-sort-formulas',
        de: 'Die Summe steht in der Zelle und rechnet über die Spalte darüber.',
        en: 'The sum stands in the cell and is calculated over the column above.',
      },
      {
        feature: 'table-sort-formulas',
        de: 'Sortieren ordnet die Spalte aufsteigend oder absteigend; die Kopfzeile bleibt oben.',
        en: 'Sort puts the column in ascending or descending order; the header row stays on top.',
      },
    ],
  },
];
