/**
 * The help entries of the page and its tables: the page setup, bands, page breaks, tables.
 * They are part of `HELP_FEATURES` in helpContent.mjs, which also states the
 * shape of an entry and the rules of the drift gate.
 */
export const HELP_FEATURES_LAYOUT = [
  {
    id: 'page-setup',
    page: 'layout',
    commands: ['file.pageSetup'],
    modals: ['pageSetup'],
    proofs: [],
    ribbon: ['ribbon.group.pageSetup', 'ribbon.group.marginsSize'],
    shortcuts: [],
    de: {
      title: 'Seitenlayout',
      where: 'Layout → Seite einrichten · Lineal am oberen Seitenrand',
      summary:
        'Das Seitenlayout legt Papierformat, Ausrichtung, Ränder und die Kopf- und Fußzeilen jeder Seite fest.',
      steps: [
        'Öffne das Seitenlayout über Layout → Seite einrichten oder per Doppelklick aufs Lineal.',
        'Wähle A4, A5 oder Letter und Hochformat oder Querformat.',
        'Stelle die Ränder zwischen 5 und 60 mm ein oder nimm Normal, Eng oder Weit.',
        'Ziehe am Lineal, um die Ränder direkt zu ändern; die Pfeiltasten verschieben den Rand schrittweise.',
        'Schalte Kopfzeile und Fußzeile ein.',
      ],
    },
    en: {
      title: 'Page setup',
      where: 'Layout → Page Setup · the ruler at the top of the page',
      summary:
        'The page setup sets the paper size, the orientation, the margins and the header and footer of every page.',
      steps: [
        'Open the page setup through Layout → Page Setup or by double-clicking the ruler.',
        'Choose A4, A5 or Letter and portrait or landscape.',
        'Set the margins between 5 and 60 mm, or take Normal, Narrow or Wide.',
        'Drag the ruler to change the margins directly; the arrow keys move a margin step by step.',
        'Switch on the header and the footer.',
      ],
    },
  },
  {
    id: 'page-setup-pro',
    page: 'layout',
    commands: [],
    proofs: [],
    shortcuts: [],
    de: {
      title: 'Spalten, Wasserzeichen und Seitenrand',
      where: 'Layout → Seite einrichten: Spalten, Wasserzeichen und Seitenrand',
      summary:
        'Spalten, Wasserzeichen und Seitenrand gelten für jede Seite und erscheinen in Schreibansicht, Seitenansicht, Druck, PDF, Word und OpenDocument.',
      steps: [
        'Spalten: Wähle 1, 2 oder 3 Spalten, einen Abstand von 0 bis 20 mm und optional eine Trennlinie.',
        'Wasserzeichen: Schalte es ein und gib einen Text bis 200 Zeichen, Winkel, Deckkraft und Farbe an.',
        'Seitenrand: Wähle Linienart, Linienstärke, Linienfarbe und optional eine Hintergrundfarbe der Seite.',
      ],
      tip: 'Alle Ausgaben — Seitenansicht, Druck, PDF, `.docx` und `.odt` — zeigen Spalten, Wasserzeichen und Seitenrand konsistent an.',
    },
    en: {
      title: 'Columns, watermark and page border',
      where: 'Layout → Page Setup: Columns, Watermark and Page Border',
      summary:
        'Columns, the watermark and the page border apply to every page and render across Write mode, Paged Preview, Print, PDF, Word and OpenDocument.',
      steps: [
        'Columns: choose 1, 2 or 3 columns, a gap of 0 to 20 mm and, optionally, a divider line.',
        'Watermark: switch it on and enter a text of up to 200 characters, an angle, an opacity and a colour.',
        'Page Border: choose the line style, the line width, the line colour and, optionally, a page tint.',
      ],
      tip: 'Paged Preview, Print, PDF, `.docx` and `.odt` all render columns, watermarks and page borders consistently.',
    },
  },
  {
    id: 'header-footer',
    page: 'layout',
    commands: ['band.editHeader', 'band.editFooter'],
    proofs: ['proof:band', 'proof:evenodd', 'proof:office'],
    ribbon: ['ribbon.group.headerFooter'],
    shortcuts: [],
    de: {
      title: 'Kopf- und Fußzeilen',
      where: 'Layout → Kopfzeile und Fußzeile · Einfügen → Kopf- & Fußzeile',
      summary:
        'Kopf- und Fußzeilen wiederholen sich auf jeder Seite. Platzhalter für Titel, Seitenzahl und Datum werden beim Export ausgefüllt.',
      steps: [
        'Schalte Kopf- oder Fußzeile im Seitenlayout ein.',
        'Klicke auf die Fläche oben oder unten auf der Seite, um sie zu bearbeiten. Die Knöpfe fügen Platzhalter ein.',
        'Verwende `{title}`, `{page}`, `{total}`, `{size}`, `{date}` und `{author}`. Die Klammern dürfen auch doppelt stehen; `{pages}` ist ein anderer Name für `{total}`.',
        '`{author}` zeigt den Autor der aufgezeichneten Änderungen, sonst nichts.',
        'Mit Andere erste Seite und Andere gerade Seiten bekommen diese Seiten eigene Inhalte.',
      ],
      tip: 'Word und OpenDocument führen Seitenzahl und Datum beim Öffnen weiter; das PDF enthält die berechneten Werte.',
    },
    en: {
      title: 'Headers and footers',
      where: 'Layout → Header and Footer · Insert → Header & Footer',
      summary:
        'Headers and footers repeat on every page. Placeholders for the title, the page number and the date are filled in at export.',
      steps: [
        'Switch on the header or the footer in the page setup.',
        'Click the area at the top or the bottom of the page to edit it. The buttons insert placeholders.',
        'Use `{title}`, `{page}`, `{total}`, `{size}`, `{date}` and `{author}`. The braces may be doubled; `{pages}` is another name for `{total}`.',
        '`{author}` shows the author of the recorded changes, and nothing when none is set.',
        'With Different first page and Different even pages, these pages get content of their own.',
      ],
      tip: 'Word and OpenDocument carry the page number and the date on; the PDF holds the calculated values.',
    },
  },
  {
    id: 'table-of-contents',
    page: 'layout',
    commands: ['format.insertToc'],
    proofs: ['proof:pdf', 'proof:pro'],
    ribbon: ['ribbon.group.pages'],
    shortcuts: [],
    de: {
      title: 'Inhaltsverzeichnis',
      where: 'Einfügen → Seiten → Inhaltsverzeichnis',
      summary:
        'Das Inhaltsverzeichnis listet die Überschriften 1 bis 3 mit Sprungzielen und berechneten Seitenzahlen.',
      steps: [
        'Stelle den Cursor dorthin, wo das Verzeichnis stehen soll, und wähle Einfügen → Inhaltsverzeichnis.',
        'Ein Klick auf einen Eintrag springt zur Überschrift.',
        'Aktualisieren rechnet Überschriften und Seitenzahlen neu; entfernen nimmt das Verzeichnis heraus.',
      ],
      tip: 'Im PDF werden die Einträge zu Sprunglinks, und die Überschriften stehen als Lesezeichen im PDF.',
    },
    en: {
      title: 'Table of contents',
      where: 'Insert → Pages → Table of Contents',
      summary:
        'The table of contents lists the headings 1 to 3 with jump targets and calculated page numbers.',
      steps: [
        'Put the cursor where the contents should stand and choose Insert → Table of Contents.',
        'A click on an entry jumps to the heading.',
        'Update recalculates the headings and page numbers; Remove takes the contents out.',
      ],
      tip: 'In the PDF the entries become jump links, and the headings stand as bookmarks in the PDF.',
    },
  },
  {
    id: 'page-break',
    page: 'layout',
    commands: ['format.pageBreak'],
    proofs: ['proof:break'],
    shortcuts: [
      { command: 'format.pageBreak', keys: 'Ctrl + Enter', de: 'Seitenumbruch einfügen', en: 'Insert Page Break' },
    ],
    de: {
      title: 'Seitenumbruch',
      where: 'Einfügen → Seitenumbruch',
      summary: 'Ein manueller Seitenumbruch beendet die Seite an einer Stelle deiner Wahl.',
      steps: [
        'Setze den Cursor dorthin, wo die neue Seite beginnen soll.',
        'Drücke `Ctrl + Enter` oder wähle Einfügen → Seitenumbruch.',
        'In der Seitenansicht beginnt danach eine neue Seite.',
      ],
    },
    en: {
      title: 'Page break',
      where: 'Insert → Page break',
      summary: 'A manual page break ends the page at a spot of your choice.',
      steps: [
        'Put the cursor where the new page should begin.',
        'Press `Ctrl + Enter` or choose Insert → Page break.',
        'In the paged preview a new page starts there.',
      ],
    },
  },
  {
    id: 'tables',
    page: 'tables',
    commands: ['format.insertTable'],
    proofs: ['proof:table', 'proof:width'],
    ribbon: ['ribbon.group.tables', 'ribbon.group.tableRowsCols', 'ribbon.group.tableCells', 'ribbon.group.tableStyle'],
    shortcuts: [],
    de: {
      title: 'Tabellen anlegen und formatieren',
      where: 'Einfügen → Tabelle · Tabellenlayout, sobald der Cursor in einer Tabelle steht',
      summary:
        'Tabellen bekommen Zeilen, Spalten, Kopfzeile, Zellenfarbe und Rahmen. AutoFormat richtet eine ganze Tabelle mit einem Klick ein.',
      steps: [
        'Füge eine Tabelle mit 3 × 3 Zellen ein und ergänze Zeilen und Spalten über Tabellenlayout.',
        'Verbinde oder teile Zellen und markiere die erste Zeile als Kopfzeile.',
        'Wähle unter Schattierung & Rahmen Hintergrund, Linienart und Linienstärke.',
        'Ziehe die Spaltenbreite, oder wähle unter Tabellen-AutoFormat eine Vorlage: Klassisches Raster, Akzent-Kopfzeile, Zebra-Streifen oder Minimalistisch.',
      ],
    },
    en: {
      title: 'Create and format tables',
      where: 'Insert → Table · Table Layout, once the cursor is in a table',
      summary:
        'Tables get rows, columns, a header row, cell colour and borders. AutoFormat sets up a whole table with one click.',
      steps: [
        'Insert a table of 3 × 3 cells and add rows and columns under Table Layout.',
        'Merge or split cells and mark the first row as the header row.',
        'Under Shading & Borders choose the background, the line style and the line width.',
        'Drag the column width, or choose a preset under Table AutoFormat: Classic Grid, Forest Accent, Zebra Slate or Minimalist.',
      ],
    },
  },
  {
    id: 'table-sort-formulas',
    page: 'tables',
    commands: [],
    proofs: [],
    shortcuts: [],
    de: {
      title: 'Tabellen sortieren und Formeln',
      where: 'Schwebende Tabellenleiste, sobald der Cursor in einer Tabelle steht',
      summary: 'Die Tabellenleiste sortiert eine Spalte und rechnet über die Zahlen einer Spalte.',
      steps: [
        'Setze den Cursor in die Spalte und wähle Aufsteigend sortieren (A→Z) oder Absteigend sortieren (Z→A). Die erste Zeile bleibt Kopfzeile.',
        'Markiere unter den Zahlen die Zelle, in die das Ergebnis soll, und öffne das Menü Formel.',
        'Wähle SUMME(OBEN), MITTELWERT(OBEN), ANZAHL(OBEN), MIN(OBEN) oder MAX(OBEN). Die Formel rechnet über dieselbe Spalte oberhalb der Markierung.',
      ],
      tip: 'Ein Bezug auf eine einzelne Zelle wie `A1` ist nicht vorgesehen.',
    },
    en: {
      title: 'Sort tables and calculate formulas',
      where: 'The floating table bar, once the cursor is in a table',
      summary: 'The table bar sorts a column and calculates over the numbers of a column.',
      steps: [
        'Put the cursor in the column and choose Sort Ascending (A→Z) or Sort Descending (Z→A). The first row stays the header row.',
        'Under the numbers, select the cell that should hold the result and open the Formula menu.',
        'Choose SUM(ABOVE), AVERAGE(ABOVE), COUNT(ABOVE), MIN(ABOVE) or MAX(ABOVE). The formula calculates over the same column above the selection.',
      ],
      tip: 'A reference to a single cell such as `A1` is not supported.',
    },
  },
];
