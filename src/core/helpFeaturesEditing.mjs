/**
 * The help entries of writing and editing: text, structure, search, images and the clipboard.
 * They are part of `HELP_FEATURES` in helpContent.mjs, which also states the
 * shape of an entry and the rules of the drift gate.
 */
export const HELP_FEATURES_EDITING = [
  {
    id: 'typography',
    page: 'editing',
    commands: ['format.bold', 'format.italic', 'format.underline', 'format.undo', 'format.redo'],
    proofs: [],
    ribbon: ['ribbon.group.font'],
    shortcuts: [
      { command: 'format.bold', keys: 'Ctrl + B', de: 'Text fett', en: 'Bold text' },
      { command: 'format.italic', keys: 'Ctrl + I', de: 'Text kursiv', en: 'Italic text' },
      { command: 'format.underline', keys: 'Ctrl + U', de: 'Text unterstreichen', en: 'Underline text' },
      { command: 'format.undo', keys: 'Ctrl + Z', de: 'Letzte Änderung rückgängig machen', en: 'Undo last change' },
      { command: 'format.redo', keys: 'Ctrl + Shift + Z or Ctrl + Y', de: 'Änderung wiederholen', en: 'Redo change' },
    ],
    de: {
      title: 'Schrift und Farbe',
      where: 'Start → Schriftart',
      summary:
        'Markiere einen Text und wähle Schriftart, Größe, Fett, Kursiv, Unterstrichen, Durchgestrichen, Inline-Code, Textfarbe oder Hervorhebung. Die übrige Formatierung bleibt erhalten.',
      steps: [
        'Markiere den Text und wähle in der Gruppe Schriftart eine Schriftart oder Schriftgröße.',
        'Trägt die Markierung mehrere Schriften oder Größen, zeigt das Feld `Gemischt`.',
        'Die Farbfelder setzen Textfarbe und Hervorhebung; daneben nehmen sie die Farbe wieder zurück.',
        'Wähle `Standard`, um Schriftart oder Größe zurückzusetzen.',
        'Rückgängig und Wiederholen nehmen die letzte Formatierung zurück oder führen sie erneut aus.',
      ],
      tip: 'Code, inline und als Block, behält seine feste Schrift; die Felder sind dort ausgegraut.',
    },
    en: {
      title: 'Font and colour',
      where: 'Home → Font',
      summary:
        'Select text and choose a font, size, bold, italic, underline, strikethrough, inline code, text colour or highlight. The rest of the formatting stays as it is.',
      steps: [
        'Select the text and choose a font or a font size in the Font group.',
        'When the selection carries more than one font or size, the field shows `Mixed`.',
        'The colour fields set the text colour and the highlight; beside them they take the colour back.',
        'Choose `Default` to reset the font or the size.',
        'Undo and Redo take back the last formatting or run it again.',
      ],
      tip: 'Code, inline and as a block, keeps its fixed font; the fields are greyed out there.',
    },
  },
  {
    id: 'paragraphs-structure',
    page: 'editing',
    commands: [
      'format.paragraph',
      'format.title',
      'format.subtitle',
      'format.h1',
      'format.h2',
      'format.h3',
      'format.alignLeft',
      'format.alignCenter',
      'format.alignRight',
      'format.alignJustify',
      'format.bulletList',
      'format.orderedList',
      'format.taskList',
      'format.blockquote',
      'format.codeBlock',
      'format.horizontalRule',
      'format.clearFormatting',
    ],
    proofs: [],
    ribbon: ['ribbon.group.paragraph', 'ribbon.group.styles'],
    shortcuts: [
      { command: 'format.h1', keys: 'Ctrl + Alt + 1', de: 'Überschrift 1', en: 'Heading 1' },
      { command: 'format.h2', keys: 'Ctrl + Alt + 2', de: 'Überschrift 2', en: 'Heading 2' },
      { command: 'format.h3', keys: 'Ctrl + Alt + 3', de: 'Überschrift 3', en: 'Heading 3' },
      { command: 'format.alignLeft', keys: 'Ctrl + Shift + L', de: 'Linksbündig', en: 'Align Left' },
      { command: 'format.alignCenter', keys: 'Ctrl + Shift + C', de: 'Zentriert', en: 'Align Center' },
      { command: 'format.alignRight', keys: 'Ctrl + Shift + R', de: 'Rechtsbündig', en: 'Align Right' },
      { command: 'format.alignJustify', keys: 'Ctrl + Shift + J', de: 'Blocksatz', en: 'Justify' },
    ],
    de: {
      title: 'Absätze, Überschriften und Listen',
      where: 'Start → Formatvorlagen und Absatz',
      summary:
        'Formatvorlagen und Absatzformate geben einem Dokument seine Gliederung: Überschriften, Listen, Ausrichtung und Zeilenabstand.',
      steps: [
        'Setze den Cursor in einen Absatz und wähle eine Vorlage: Normal, Titel, Untertitel oder Überschrift 1 bis 3.',
        'Aufzählung, Nummerierte Liste und Aufgabenliste wandeln den Absatz in Listenpunkte um.',
        'Ausrichtung und Zeilenabstand gelten für jeden Absatz der Markierung. Zeilenabstände sind 1, 1,15, 1,5 und 2.',
        'Zitat, Codeblock und Trennlinie setzen einen Absatztyp oder eine Linie.',
        'Formatierung löschen nimmt die Zeichenformatierung eines Absatzes zurück.',
      ],
    },
    en: {
      title: 'Paragraphs, headings and lists',
      where: 'Home → Styles and Paragraph',
      summary:
        'Styles and paragraph formats give a document its structure: headings, lists, alignment and line spacing.',
      steps: [
        'Put the cursor in a paragraph and choose a style: Normal, Title, Subtitle or Heading 1 to 3.',
        'Bullet List, Ordered List and Task List turn the paragraph into list items.',
        'Alignment and line spacing apply to every paragraph of the selection. The line spacings are 1, 1.15, 1.5 and 2.',
        'Blockquote, Code Block and Horizontal Divider set a paragraph type or a line.',
        'Clear Formatting takes the character formatting off a paragraph.',
      ],
    },
  },
  {
    id: 'find-replace',
    page: 'editing',
    commands: ['find.open', 'find.replace', 'find.close'],
    proofs: [],
    ribbon: ['ribbon.group.editing'],
    shortcuts: [
      { command: 'find.open', keys: 'Ctrl + F', de: 'Im Dokument suchen', en: 'Find in document' },
      { command: 'find.replace', keys: 'Ctrl + H', de: 'Suchen und ersetzen', en: 'Find and replace' },
      { command: 'find.close', keys: 'Esc', de: 'Suchleiste schließen', en: 'Close the find bar' },
    ],
    de: {
      title: 'Suchen und ersetzen',
      where: 'Start → Bearbeiten → Suchen & Ersetzen',
      summary:
        'Die Suchleiste findet Text und ersetzt ihn. Ein regulärer Ausdruck, Ganzes Wort und Groß- und Kleinschreibung beachten grenzen die Treffer ein.',
      steps: [
        'Öffne die Leiste über Suchen & Ersetzen oder mit `Ctrl + F`; `Ctrl + H` öffnet sie mit dem Ersetzungsfeld.',
        'Schalte Regulärer Ausdruck ein, um mit einem Muster zu suchen, zum Beispiel `\\d{4}`. Ganzes Wort und Regulärer Ausdruck schließen sich aus.',
        'Ersetzen tauscht den aktuellen Treffer aus, Alle jeden Treffer. Der Ersatztext steht wörtlich; Verweise wie `$1` gibt es nicht.',
        '`Esc` schließt die Leiste.',
      ],
      tip: 'Ein Treffer endet am Absatzende: Ein Muster greift nie über mehrere Absätze hinweg.',
    },
    en: {
      title: 'Find and replace',
      where: 'Home → Editing → Find & Replace',
      summary:
        'The find bar finds text and replaces it. A regular expression, Whole Word and Match Case narrow the matches.',
      steps: [
        'Open the bar through Find & Replace or with `Ctrl + F`; `Ctrl + H` opens it with the replacement field.',
        'Switch on Regular Expression to search with a pattern, for example `\\d{4}`. Whole Word and Regular Expression exclude each other.',
        'Replace swaps the current match, All every match. The replacement stands literally; references like `$1` do not exist.',
        '`Esc` closes the bar.',
      ],
      tip: 'A match ends at the end of the paragraph: a pattern never reaches across paragraphs.',
    },
  },
  {
    id: 'images',
    page: 'editing',
    commands: [],
    proofs: ['proof:pro'],
    ribbon: ['ribbon.group.mediaLinks'],
    shortcuts: [],
    de: {
      title: 'Bilder',
      where: 'Einfügen → Lokales Bild einbetten · Drag & Drop · Zwischenablage',
      summary: 'Eingefügte Bilder gehören zum Dokument und wandern mit in den Export.',
      steps: [
        'Füge ein Bild über Einfügen ein, ziehe es ins Dokument oder füge es aus der Zwischenablage ein.',
        'Ziehe an einem der vier Eckgriffe, um die Größe proportional zu ändern.',
        'Wähle 25, 50, 75 oder 100 % Breite und links, mittig, rechts oder inline.',
        'Trage einen Alternativtext und eine Bildunterschrift ein und entferne das Bild mit Remove.',
      ],
      tip: 'Die Beschriftungen am ausgewählten Bild sind zurzeit englisch.',
    },
    en: {
      title: 'Images',
      where: 'Insert → Embed Local Image · drag and drop · clipboard',
      summary: 'Inserted images belong to the document and travel into the export.',
      steps: [
        'Insert an image through Insert, drop it onto the document or paste it from the clipboard.',
        'Drag one of the four corner handles to scale it proportionally.',
        'Choose 25, 50, 75 or 100 % width and left, centre, right or inline.',
        'Enter an alt text and a caption, and remove the image with Remove.',
      ],
    },
  },
  {
    id: 'markdown-shortcuts',
    page: 'editing',
    commands: [],
    proofs: ['proof:help'],
    shortcuts: [],
    de: {
      title: 'Markdown-Zeichen beim Schreiben',
      where: 'Im Text selbst: Zeichen am Absatzanfang oder um ein Wort',
      summary:
        'Wer Markdown schreibt, bekommt die Formatierung beim Tippen: Zeichen am Absatzanfang machen eine Überschrift, eine Liste oder ein Zitat daraus, und Zeichen um ein Wort machen es fett, kursiv oder durchgestrichen.',
      steps: [
        'Schreibe am Absatzanfang `# `, `## ` oder `### ` und danach den Text: daraus wird Überschrift 1, 2 oder 3.',
        'Schließe ein Wort in `**doppelte Sternchen**` oder `__doppelte Unterstriche__` für fett, `*einfache Sternchen*` oder `_Unterstriche_` für kursiv und `~~zwei Tilden~~` für durchgestrichen ein. Die Formatierung greift mit dem schließenden Zeichen.',
        'Ein Wort in Backticks wird zu Inline-Code.',
        'Am Absatzanfang machen `- `, `* ` oder `+ ` eine Aufzählung, `1. ` eine nummerierte Liste, `[ ] ` eine Aufgabenliste und `> ` ein Zitat.',
        'Drei Backticks und ein Leerzeichen beginnen einen Codeblock. `--- `, `*** ` oder `___ ` am Absatzanfang setzen eine Trennlinie.',
        'Eine Internetadresse wird mit dem Leerzeichen danach zum klickbaren Link.',
      ],
      tip: '`Ctrl + Z` nimmt die Umwandlung zurück und stellt die geschriebenen Zeichen wieder her.',
    },
    en: {
      title: 'Markdown characters while you write',
      where: 'In the text itself: characters at the start of a paragraph or around a word',
      summary:
        'Writing Markdown formats as you type: characters at the start of a paragraph turn it into a heading, a list or a quote, and characters around a word make it bold, italic or struck through.',
      steps: [
        'Write `# `, `## ` or `### ` at the start of a paragraph, then the text: it becomes heading 1, 2 or 3.',
        'Close a word in `**double asterisks**` or `__double underscores__` for bold, `*single asterisks*` or `_underscores_` for italic and `~~two tildes~~` for strikethrough. The format applies with the closing character.',
        'A word in backticks becomes inline code.',
        'At the start of a paragraph, `- `, `* ` or `+ ` make a bullet list, `1. ` a numbered list, `[ ] ` a task list and `> ` a quote.',
        'Three backticks and a space start a code block. `--- `, `*** ` or `___ ` at the start of a paragraph set a divider.',
        'A web address becomes a clickable link with the space after it.',
      ],
      tip: '`Ctrl + Z` takes the conversion back and restores the characters you wrote.',
    },
  },
  {
    id: 'clipboard',
    page: 'editing',
    commands: [],
    proofs: ['proof:help'],
    shortcuts: [],
    ribbon: ['ribbon.group.clipboard'],
    de: {
      title: 'Ausschneiden, kopieren und einfügen',
      where: 'Start → Zwischenablage',
      summary:
        'Die drei Knöpfe der Zwischenablage arbeiten mit reinem Text. Die Tastenkombinationen des Browsers übernehmen die Formatierung mit.',
      steps: [
        'Markiere Text und wähle Ausschneiden oder Kopieren: Der Text kommt als reiner Text in die Zwischenablage des Systems.',
        'Einfügen liest die Zwischenablage aus und setzt den Text ohne Formatierung an den Cursor. Der Browser fragt vorher nach der Erlaubnis.',
        'Mit `Ctrl + X`, `Ctrl + C` und `Ctrl + V` bleiben Formatierung, Listen und Tabellen erhalten, auch aus anderen Programmen.',
      ],
    },
    en: {
      title: 'Cut, copy and paste',
      where: 'Home → Clipboard',
      summary:
        'The three buttons of the clipboard work with plain text. The keyboard shortcuts of the browser take the formatting along.',
      steps: [
        'Select text and choose Cut or Copy: the text goes into the system clipboard as plain text.',
        'Paste reads the clipboard and puts the text at the cursor without formatting. The browser asks for permission first.',
        'With `Ctrl + X`, `Ctrl + C` and `Ctrl + V`, formatting, lists and tables survive, also from other programs.',
      ],
    },
  },
  {
    id: 'equations-symbols',
    page: 'editing',
    commands: [
      'insert.equation',
      'insert.symbol',
      'format.subscript',
      'format.superscript',
      'view.formattingMarks',
    ],
    modals: ['equation', 'symbols'],
    proofs: [],
    shortcuts: [],
    de: {
      title: 'Formeln, Symbole, Formatpinsel und Absatzmarken',
      where: 'Einfügen → Formel / Sonderzeichen · Start → Schriftart & Absatz',
      summary:
        'Tief-/Hochstellung, Groß-/Kleinschreibung, Formatpinsel, Formatierungszeichen (`¶`), Abstände & Einzüge sowie lokale LaTeX-Formeln und Sonderzeichen.',
      steps: [
        'Wähle unter `Start` Tiefgestellt (`x₂`), Hochgestellt (`x²`), Groß-/Kleinschreibung, den Formatpinsel (einfacher Klick oder Doppelklick-Sperre) oder `¶` für Formatierungszeichen.',
        'Stelle unter `Absatzabstände & Einzüge` Abstand davor/danach (`pt`) sowie Erstzeilen-/Hängeeinzug (`mm`) ein.',
        'Wähle `Einfügen → Formel…` für lokale LaTeX-Formeln als hochaufgelöstes Rasterbild oder `Einfügen → Sonderzeichen…` für typografische und mathematische Zeichen.',
      ],
      tip: 'Alle Formeln und Sonderzeichen werden 100 % lokal ohne CDN erzeugt und in `.docx`, `.odt`, HTML und PDF exportiert.',
    },
    en: {
      title: 'Equations, symbols, format painter and marks',
      where: 'Insert → Equation / Symbol · Home → Font & Paragraph',
      summary:
        'Subscript, superscript, change case, format painter, non-printing formatting marks (`¶`), spacing & indents, plus offline LaTeX equations and special symbols.',
      steps: [
        'In `Home`, use Subscript (`x₂`), Superscript (`x²`), Change Case, Format Painter (single click or double-click lock), or `¶` for Formatting Marks.',
        'Open `Paragraph Spacing & Indents` to set before/after spacing (`pt`) and first-line or hanging indents (`mm`).',
        'Choose `Insert → Equation…` to render offline LaTeX formulas into the document or `Insert → Symbol…` to pick currency, math, or typographic symbols.',
      ],
      tip: 'All equations and symbols work 100% locally with zero CDN calls and export to `.docx`, `.odt`, HTML and PDF.',
    },
  },
];
