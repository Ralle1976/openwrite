/**
 * The help entries of review, sources, mail merge and files.
 * They are part of `HELP_FEATURES` in helpContent.mjs, which also states the
 * shape of an entry and the rules of the drift gate.
 */
export const HELP_FEATURES_REVIEW = [
  {
    id: 'track-changes',
    page: 'review',
    commands: ['track.toggle', 'track.acceptAll', 'track.rejectAll', 'nav.toggleChangesRail'],
    proofs: ['proof:changes', 'proof:finaltext', 'proof:headingmark'],
    ribbon: ['ribbon.group.trackChanges'],
    shortcuts: [
      {
        command: 'track.toggle',
        keys: 'Ctrl + Shift + E',
        de: 'Aufzeichnung der Änderungen umschalten',
        en: 'Toggle change tracking',
      },
    ],
    de: {
      title: 'Änderungen aufzeichnen',
      where: 'Kopfleiste: `Änderungen` · Überprüfen → Änderungen',
      summary:
        'Während die Aufzeichnung läuft, bleibt jede Änderung als Einfügung oder Löschung sichtbar, bis du sie annimmst oder ablehnst.',
      steps: [
        'Schalte die Aufzeichnung mit `Änderungen` in der Kopfleiste oder unter Überprüfen ein und gib den Autor an.',
        'Getippter Text erscheint unterstrichen als Einfügung, gelöschter Text durchgestrichen als Löschung. Auch ein Absatzumbruch wird aufgezeichnet.',
        'Öffne die Liste der Änderungen und nimm jede Änderung einzeln an oder lehne sie ab, oder alle auf einmal.',
        'Seitenansicht, Druck und PDF zeigen den Endtext. Die Änderungen wandern in `.docx`, `.odt` und HTML.',
      ],
      tip: 'Sauberer Export im Export-Menü nimmt die Änderungen vor dem Export an. Ein aufgezeichneter Absatzumbruch überlebt das Speichern und Öffnen in `.docx` und `.odt`.',
    },
    en: {
      title: 'Track changes',
      where: 'Top bar: `Track` · Review → Track Changes',
      summary:
        'While the recording runs, every change stays visible as an insertion or a deletion until you accept or reject it.',
      steps: [
        'Switch the recording on with `Track` in the top bar or under Review, and name the author.',
        'Typed text appears underlined as an insertion, deleted text struck through as a deletion. A paragraph break is recorded too.',
        'Open the list of changes and accept or reject them one by one, or all at once.',
        'The paged preview, print and PDF show the final text. The changes travel into `.docx`, `.odt` and HTML.',
      ],
      tip: 'Clean Export in the export menu accepts the changes before the export. A recorded paragraph break survives saving and opening in `.docx` and `.odt`.',
    },
  },
  {
    id: 'margin-notes',
    page: 'review',
    commands: ['nav.toggleComments', 'comments.addFromSelection'],
    proofs: ['proof:library'],
    ribbon: ['ribbon.group.comments'],
    shortcuts: [
      {
        command: 'comments.addFromSelection',
        keys: 'Ctrl + Alt + M',
        de: 'Marginnote aus Auswahl hinzufügen',
        en: 'Add margin note from selection',
      },
      { command: 'nav.toggleComments', keys: 'Ctrl + Alt + C', de: 'Marginnoten ein-/ausblenden', en: 'Toggle Margin Notes' },
    ],
    de: {
      title: 'Marginnoten',
      where: 'Überprüfen → Kommentare → Hinzufügen und Notizen',
      summary:
        'Eine Marginnote hängt an einer Textstelle und steht daneben. Notizen lassen sich beantworten, erledigen und wieder öffnen.',
      steps: [
        'Markiere einen Text und klicke unter Überprüfen auf Hinzufügen.',
        'Schreibe die Notiz, gib den Autor an und sende sie ab.',
        'Antworte auf eine Notiz; die Antworten stehen als Thread unter der Notiz.',
        'Erledige eine Notiz, um sie aus der offenen Liste zu nehmen. Der Filter zeigt Offen, Erledigt oder Alle.',
      ],
      tip: 'Notizen wandern in `.docx` und `.odt` mit.',
    },
    en: {
      title: 'Margin notes',
      where: 'Review → Comments → Add and Notes',
      summary:
        'A margin note hangs on a passage of text and stands beside it. Notes can be answered, resolved and opened again.',
      steps: [
        'Select text and click Add under Review.',
        'Write the note, name the author and submit it.',
        'Reply to a note; the replies stand as a thread under the note.',
        'Resolve a note to take it off the open list. The filter shows Open, Resolved or All.',
      ],
      tip: 'The notes travel into `.docx` and `.odt`.',
    },
  },
  {
    id: 'proofing',
    page: 'review',
    commands: ['proofing.open'],
    proofs: ['proof:proofing', 'proof:confusable'],
    ribbon: ['ribbon.group.proofing'],
    shortcuts: [{ command: 'proofing.open', keys: 'F7', de: 'Schreibprüfung öffnen', en: 'Open the proofing panel' }],
    de: {
      title: 'Schreibprüfung',
      where: 'Überprüfen → Rechtschreibung · Statusleiste',
      summary:
        'Die Schreibprüfung markiert falsch geschriebene Wörter und Verwechslungswörter und schlägt Korrekturen vor.',
      steps: [
        'Wähle die Sprache: Automatisch, Englisch, Deutsch oder Aus.',
        'Ein falsches Wort erscheint als Chip in der Statusleiste. Ein Klick übernimmt den Vorschlag.',
        'Öffne das Panel mit `F7` für die Liste der Fundstellen und das Wörterbuch.',
        'Nimm eigene Wörter ins Persönliche Wörterbuch auf und exportiere oder importiere es als Datei.',
      ],
      tip: 'Verwechslungswörter wie `das` und `dass` werden nach dem Zusammenhang erkannt.',
    },
    en: {
      title: 'Proofing',
      where: 'Review → Proofing · the status bar',
      summary:
        'The proofing marks misspelt words and confusable words and proposes corrections.',
      steps: [
        'Choose the language: Automatic, English, German or Off.',
        'A wrong word appears as a chip in the status bar. A click applies the suggestion.',
        'Open the panel with `F7` for the list of findings and the dictionary.',
        'Add your own words to the personal dictionary and export or import it as a file.',
      ],
      tip: 'Confusable words such as `its` and `it’s` are told apart by their context.',
    },
  },
  {
    id: 'footnotes-sources',
    page: 'references',
    commands: ['format.insertFootnote', 'format.insertBibliography', 'nav.toggleReferencesRail'],
    proofs: ['proof:wave2'],
    ribbon: ['ribbon.group.references'],
    shortcuts: [
      { command: 'format.insertFootnote', keys: 'Ctrl + Alt + F', de: 'Fußnote einfügen', en: 'Insert Footnote' },
    ],
    de: {
      title: 'Fußnoten, Quellen und Literaturverzeichnis',
      where: 'Einfügen → Fußnote einfügen · Ansicht → Bereiche → Quellen & Noten',
      summary:
        'Fußnoten, Quellen und das Literaturverzeichnis bleiben mit dem Dokument verbunden: Ein Zitat im Text kennt seine Quelle.',
      steps: [
        'Setze den Cursor an die Textstelle und füge eine Fußnote ein. Schreibe den Notiztext in die Leiste.',
        'Die Leiste Quellen & Noten führt Fußnoten und Quellen in zwei Reitern.',
        'Lege unter Quellen eine Quelle an und zitiere sie mit Zitieren; im Text steht ein Zitat mit seinem Schlüssel.',
        'Füge unter Einfügen ein Literaturverzeichnis ein; es listet die zitierten Quellen.',
      ],
    },
    en: {
      title: 'Footnotes, sources and bibliography',
      where: 'Insert → Insert Footnote · View → Panels → Sources & Notes',
      summary:
        'Footnotes, sources and the bibliography stay connected to the document: a citation in the text knows its source.',
      steps: [
        'Put the cursor at the passage and insert a footnote. Write the note in the rail.',
        'The Sources & Notes rail keeps footnotes and sources in two tabs.',
        'Under Sources, add a source and cite it with Cite; the text then carries a citation with its key.',
        'Insert a bibliography under Insert; it lists the cited sources.',
      ],
    },
  },
  {
    id: 'mail-merge',
    page: 'merge',
    commands: ['file.mailMerge', 'merge.close'],
    modals: ['merge'],
    proofs: ['proof:merge', 'proof:mergesurface', 'proof:mergeband'],
    ribbon: ['ribbon.group.mailMerge'],
    shortcuts: [],
    de: {
      title: 'Serienbrief',
      where: 'Import → Serienbrief-Quelle… · Einfügen → Serienbrief',
      summary:
        'Ein Serienbrief schreibt aus einem Dokument und einer Liste von Datensätzen viele Briefe: einen je Datensatz.',
      steps: [
        'Schreibe das Dokument und setze Felder in doppelten geschweiften Klammern, zum Beispiel `{{Anrede}} {{Name}}`.',
        'Lade unter Import → Serienbrief-Quelle… eine CSV-Datei mit Komma oder ein JSON-Array, oder füge Tabellenzellen direkt ein.',
        'Blättere mit der Datensatz-Leiste durch die Empfänger; die Live-Vorschau setzt die Werte ein.',
        'Exportiere den aktuellen Datensatz oder alle auf einmal, als zusammengefasstes PDF oder als ZIP mit Word-Dateien.',
      ],
      tip: 'Eine CSV-Datei trennt ihre Felder mit Komma; Semikolon wird nicht gelesen. Eine Quelle fasst bis zu 2000 Datensätze und 64 MB.',
    },
    en: {
      title: 'Mail merge',
      where: 'Import → Mail merge source… · Insert → Mail Merge',
      summary:
        'A mail merge writes many letters from one document and a list of records: one letter per record.',
      steps: [
        'Write the document and put fields in double braces, for example `{{Salutation}} {{Name}}`.',
        'Under Import → Mail merge source…, load a comma-separated CSV file or a JSON array, or paste table cells directly.',
        'Browse the recipients with the record bar; the live preview fills in the values.',
        'Export the current record or all at once, as a combined PDF or as a ZIP of Word files.',
      ],
      tip: 'A CSV file separates its fields with commas; semicolons are not read. A source holds up to 2000 records and 64 MB.',
    },
  },
  {
    id: 'import',
    page: 'files',
    commands: ['file.import'],
    proofs: ['proof:imports', 'proof:sanitizer', 'proof:pagesetup', 'proof:styles'],
    shortcuts: [],
    de: {
      title: 'Dateien importieren',
      where: 'Kopfleiste: Import → Datei importieren…',
      summary:
        'OpenWrite liest Word-, OpenDocument-, HTML- und Markdown-Dateien und übernimmt Seitenlayout und Formatvorlagen.',
      steps: [
        'Wähle Import → Datei importieren… und öffne eine `.docx`-, `.odt`-, `.html`- oder `.md`-Datei.',
        'Das Seitenlayout der Datei wird übernommen: Ränder, Papierformat und Kopf- und Fußzeile.',
        'Benannte Formatvorlagen einer Word-Datei bleiben erhalten.',
        'Eine `.openwrite.json`-Datei bringt die Marginnoten und das Seitenlayout eines früheren Exports zurück.',
      ],
      tip: 'Dateien über 50 MB lehnt OpenWrite ab.',
    },
    en: {
      title: 'Import files',
      where: 'Top bar: Import → Import file…',
      summary:
        'OpenWrite reads Word, OpenDocument, HTML and Markdown files and takes over their page setup and named styles.',
      steps: [
        'Choose Import → Import file… and open a `.docx`, `.odt`, `.html` or `.md` file.',
        'The page setup of the file is taken over: margins, paper size and header and footer.',
        'The named styles of a Word file stay intact.',
        'An `.openwrite.json` file brings back the margin notes and the page setup of an earlier export.',
      ],
      tip: 'OpenWrite refuses files over 50 MB.',
    },
  },
  {
    id: 'export-print',
    page: 'files',
    commands: [
      'file.exportDocx',
      'file.exportOdt',
      'file.exportMarkdown',
      'file.exportHtml',
      'file.exportJson',
      'file.exportPdf',
      'file.print',
    ],
    proofs: ['proof:pdf', 'proof:office'],
    shortcuts: [
      { command: 'file.print', keys: 'Ctrl + P', de: 'Drucken oder als PDF exportieren', en: 'Print or export PDF' },
    ],
    de: {
      title: 'Exportieren und drucken',
      where: 'Kopfleiste: `Export` und Schnelldruck',
      summary:
        'Der Export schreibt das Dokument in die Formate Word, OpenDocument, PDF, HTML und Markdown.',
      steps: [
        'Öffne das Export-Menü und wähle `.docx`, `.odt`, `.pdf`, `.html` oder `.md`.',
        'Die `.json`-Datei ist der Sidecar: Er hält Marginnoten und Seitenlayout neben dem Dokument.',
        'Mit Sauberer Export nimmt der Export aufgezeichnete Änderungen an und entfernt Markierungen und Notizen.',
        '`Ctrl + P` druckt oder speichert ein PDF.',
      ],
      tip: 'Word und OpenDocument führen Kopf- und Fußzeilen mit lebenden Seitenzahlen weiter.',
    },
    en: {
      title: 'Export and print',
      where: 'Top bar: `Export` and Quick Print',
      summary:
        'The export writes the document to Word, OpenDocument, PDF, HTML and Markdown.',
      steps: [
        'Open the export menu and choose `.docx`, `.odt`, `.pdf`, `.html` or `.md`.',
        'The `.json` file is the sidecar: it keeps the margin notes and the page setup next to the document.',
        'With Clean Export, the export accepts the recorded changes and removes the marks and notes.',
        '`Ctrl + P` prints or saves a PDF.',
      ],
      tip: 'Word and OpenDocument carry the header and footer on with live page numbers.',
    },
  },
  {
    id: 'keep-clear',
    page: 'files',
    commands: ['file.saveSnapshot'],
    proofs: ['proof:session', 'proof:privacy'],
    shortcuts: [
      { command: 'file.saveSnapshot', keys: 'Ctrl + S', de: 'Lokale Momentaufnahme speichern', en: 'Save local snapshot' },
    ],
    de: {
      title: 'Merken, speichern und löschen',
      where: 'Kopfleiste: `Merken` / `Gemerkt` und `Löschen`',
      summary:
        'Voreingestellt speichert OpenWrite nichts: Was du schreibst, lebt nur im offenen Tab. Ein Neuladen oder ein geschlossener Tab verliert ungespeicherte Arbeit.',
      steps: [
        'Schalte `Merken` ein, um die Sitzung in diesem Browser zu speichern.',
        '`Ctrl + S` speichert eine lokale Momentaufnahme; die Statusleiste meldet den Erfolg.',
        'Schaltest du Merken aus, verwirft der Browser die gespeicherte Sitzung.',
        '`Löschen` fragt nach und entfernt Dokument, Titel, Marginnoten, Seitenlayout, aufgezeichnete Änderungen, die Wörter der Schreibprüfung, die Dokumente der Bibliothek und die Datensätze des Serienbriefs. Sprache und Tour-Einstellung bleiben.',
        'Kann der Browser ein gespeichertes Dokument nicht mehr lesen, bietet ein Hinweis eine Kopie zum Download an.',
      ],
    },
    en: {
      title: 'Keep, save and clear',
      where: 'Top bar: `Keep` / `Kept` and `Clear`',
      summary:
        'By default OpenWrite stores nothing: what you write lives in the open tab only. A reload or a closed tab loses unsaved work.',
      steps: [
        'Switch on `Keep` to store the session in this browser.',
        '`Ctrl + S` saves a local snapshot; the status bar reports it.',
        'When you switch Keep off, the browser discards the stored session.',
        '`Clear` asks and then removes the document, the title, the margin notes, the page setup, the recorded changes, the words of the proofing, the documents of the library and the records of the mail merge. The language and the tour setting stay.',
        'When the browser can no longer read a stored document, a notice offers a copy to download.',
      ],
    },
  },
  {
    id: 'library',
    page: 'files',
    commands: ['library.open'],
    modals: ['library'],
    proofs: ['proof:library'],
    ribbon: ['ribbon.group.library'],
    shortcuts: [],
    de: {
      title: 'Dokumentenbibliothek',
      where: 'Import → Dokumentbibliothek…',
      summary:
        'Die Dokumentenbibliothek legt mehrere Dokumente in diesem Browser ab. Sie arbeitet nur, während Merken eingeschaltet ist.',
      steps: [
        'Speichere das aktuelle Dokument mit Aktuelles Dokument speichern.',
        'Öffne, benenne um, dupliziere oder lösche ein Dokument in der Liste.',
        'Starte ein leeres Dokument oder eines aus einer Vorlage.',
        'Exportiere die Bibliothek als Backup-Datei und importiere sie auf einem anderen Gerät.',
      ],
      tip: 'Die Bibliothek fasst bis zu 50 Dokumente mit je 1,5 MiB.',
    },
    en: {
      title: 'Document library',
      where: 'Import → Document library…',
      summary:
        'The document library keeps several documents in this browser. It only works while Keep is switched on.',
      steps: [
        'Store the current document with Save current document.',
        'Open, rename, duplicate or delete a document in the list.',
        'Start a blank document or one from a template.',
        'Export the library as a backup file and import it on another device.',
      ],
      tip: 'The library holds up to 50 documents of 1.5 MiB each.',
    },
  },
];
