# QA-Nachweis: Re-Verify & Full-Workflow-Audit (Merge-Commit `ea0cd3a`, PR #43)

Basis: OpenWrite v0.6.0, Merge-Commit `ea0cd3a` (PR #43). Geprüfter Stand: `main` nach dem
Batch #21–#30 (`docs/qa/qa-export-tables.md`). Der Audit hat **keinen Produktivcode
geändert**; jeder bestätigte Befund ist als GitHub-Issue mit dem Label `qa-audit`
dokumentiert.

## Umfang

| Issue | Schlüssel | Priorität | Modul |
|---|---|---|---|
| #44 | `table:formula-group-separator-en` | High | `src/core/tableCalc.ts` |
| #45 | `qa:duplicate-acceptance-id` | High | `docs/ACCEPTANCE_TESTS.md` |
| #46 | `table:paged-preview-overflow` | Medium | `src/styles/prose.css` |
| #47 | `ui:ribbon-formula-menu-open` | Medium | `src/styles/editorChrome-menus.css`, `src/components/ribbon/TableTab.tsx` |
| #48 | `export:markdown-frontmatter-yaml` | Medium | `src/core/markdownEscape.ts` |
| #49 | `export:markdown-code-span-backtick` | Medium | `src/core/markdown.ts` |
| #50 | `export:markdown-relative-image-dropped` | Medium | `src/core/markdown.ts`, `src/core/htmlSanitizer.ts` |
| #51 | `ui:compare-markdown-frontmatter` | Low | `src/core/docCompare.ts` |
| #52 | `ui:ribbon-formula-focus` | Low | `src/components/ribbon/TableTab.tsx` |
| #53 | `ui:touch-targets-band-status` | Low | `src/styles/editor.css`, `src/styles/statusbar.css` |

## Ablauf

1. **Vor-Triage & Querschnitt (Gate S).** Der Diff von `ea0cd3a` wurde gegen alle
   Nachbar-Module gelesen: `markdown.ts`/`markdownEscape.ts`/`cleanExport.ts`/
   `documentExport.ts`, `tableCalc.ts`/`tableColumnWidths.ts`/`TableContextBar.tsx`/
   `TableTab.tsx`/`prose.css`, `docxContent.ts`/`docxExport.ts`. Zusätzlich wurden die
   Docx-Bibliothek (`node_modules/docx`) und die Import-, Compare- und Export-Pfade
   geprüft. Zwei Querschnitts-Befunde der Code-Lesung reproduzierten **nicht** und wurden
   deshalb **nicht** gemeldet (Link-Label mit Code-Mark, Bild-Caption ohne Escaping).
2. **Geführter E2E-Workflow.** Der Produktionsbuild (`npm run build`) wurde über den
   Preview-Server im Browser durchgespielt: Tabelle anlegen und befüllen, Formel, Sortierung,
   Spaltenbreiten, Markdown-/DOCX-Export, Import-Fehlerpfade — auf Desktop (1920×1080 und
   1600×1000) und Smartphone (393×852), je hell und dunkel, in englischer und deutscher
   Oberfläche.
3. **Visuelle Prüfung.** Screenshots wurden gelesen und zusätzlich mit **OmniParser V2**
   (`<venv>/…/omniparser_api.py --backend dml`, DirectML) auf Bounding-Boxes, Überlappungen
   und Clipping ausgewertet.
4. **Doku- und Issue-Abgleich.** `gh issue list -R Ralle1976/openwrite --state open` wurde vor
   dem Anlegen der Befunde geprüft; die offenen Issues #5–#10 wurden nachgemessen und sind
   weiterhin reproduzierbar (Import: unbekannter Dateityp, ZIP-Bomben-Limits, ODT-Tabellen-
   Inhalt, führender Themenbruch, Sidecar-Fehler, verschachtelte Aufgabenlisten).

## Befunde

**#44 — Tausendertrenner in der englischen Oberfläche.** `normalizeSeparators()` in
`src/core/tableCalc.ts` lässt `decimal = null`, wenn der einzige Trenner ein
*Tausendertrenner* ist, streicht aber das **andere** Zeichen. Damit bleibt das Komma im
String, den `Number.parseFloat()` an der ersten Ziffer abschneidet: `1,234` → **1**,
`1,234,567` → **1**, `(1,234)` → **-1**. Im Editor gemessen: `SUM(ABOVE)` über `1,234` und
`2,345` schreibt **3** statt **3,579**. Die deutsche Oberfläche ist nur zufällig richtig,
weil dort der Tausendertrenner das Zeichen ist, das der Code streicht. Englisch ist die
Voreinstellung (`src/i18n/env.ts`).

**#45 — doppelte Abnahme-ID.** `docs/ACCEPTANCE_TESTS.md` führt **AT-F44** zweimal (Zeile 33
aus PR #43, Zeile 212 aus PR #42). `tests/acceptanceCoverage.test.ts` schlägt deshalb fehl:
`npm test` → *1 failed | 1266 passed*. `main` ist rot.

**#46 — breite Tabelle läuft aus der Seite.** `src/styles/prose.css` gibt jeder Zelle
`min-width: 96px`. Im Editor scrollt der `.tableWrapper`, in der Seitenansicht und im
Druck gibt es keinen Wrapper (`renderWrapper: false` der TipTap-Tabellenerweiterung).
Gemessen mit zehn Spalten: Tabelle **964 px** gegen **641 px** Seitenhöhe → **+324 px**
über die Seitenkarte hinaus. Kausalitätsnachweis: ohne die `min-width`-Regel misst die
Tabelle 641 px, der Überhang ist 0. Dasselbe gilt für den `@media print`-Ausdruck.

**#47 — Formelmenü im Ribbon bleibt offen.** `.ow-tool-dropdown-menu` ist per Vorgabe
`display: flex`; versteckt wird das Menü nur für `.ow-table-bar`. Das Ribbon benutzt
dieselbe Auszeichnung außerhalb der Tabelleleiste, das Menü liegt daher dauerhaft offen
über Lineal und Dokument (gemessen 150 × 150 px an y = 127, Ribbon bis y = 157, Seite ab
y = 205). Der Screenshot `desktop-light-ribbon-table-tab.png` zeigt es.

**#48 — ungültiges YAML im Front Matter.** `needsQuotes()` in
`src/core/markdownEscape.ts` prüft nur `" ' : #`. Ein Titel, der mit einem
YAML-Indikatorzeichen beginnt, landet als *plain* Scalar im Front Matter: `*Q4 Report*`
(Alias), `& Co` (Anchor), `!wichtig` (Tag), `> Zitat` und `| Pipe` (Block-Skalar),
`% Prozent` (Direktive), `@User`, `- Liste`, `[Liste]`, `{Json}`. Der Export schreibt das
Front Matter seit `ea0cd3a` — damit ist der Befund neu. Der Round Trip **innerhalb** der
App bleibt erhalten (eigener Regex-Leser), der Fehler zeigt sich in Jekyll, Hugo, Obsidian
und GitHub Pages.

**#49 — Code-Span mit Backtick bricht aus.** `applyInlineMarks()` schreibt einen Code-Span
mit genau einem Backtick-Paar. CommonMark verlangt einen Trenner, der länger ist als jeder
Backtick-Lauf im Text: `` use `cmd` here `` → `<code>use </code>cmd<code> here</code>`. Der
Code-**block**-Zweig derselben Datei rechnet die Länge bereits richtig; der Inline-Span
nicht.

**#50 — Bild mit relativem Pfad verschwindet.** `sanitizeHtmlUrl()` lässt nur `#…`, `/…`,
sichere Data-Images und die absoluten Schemata `http:`, `https:`, `mailto:` zu. Ein
relativer Pfad wie `img.png` liefert `''` → der Bildzweig schreibt nichts. Der Import
behält den relativen Pfad, der Export verliert das Bild. Gemessen: Import
`<img src="img.png">` → Export `""`.

**#51 — Compare zeigt das Front Matter.** `src/core/docCompare.ts` parst die Markdown-Datei
mit `marked.parse()`, ohne das Front Matter zu entfernen. Der Vergleich zeigt
`title: <Name>` als **Überschrift** (CommonMark liest `Text` + `---` als Setext-Überschrift).

**#52 — Fokus bleibt auf der Menüschaltfläche.** `TableTab.tsx` ruft `applyFormula()` ohne
`editor.commands.focus()`; die Tabelleleiste tut es (`run()`). Gemessen: nach dem Klick ist
`document.activeElement` die Menüschaltfläche, `closest('.ow-prose')` ist `null` — der
Cursor steht nicht im Dokument.

**#53 — Touch-Ziele unter 44×44 px.** Nicht gemessen und damit nicht behoben wurden die
Halbbänder des Kopf-/Fußzeilenbands (92 × **18**, 13 × **18**, 58 × **18**, 71 × **18**) und
die Links der Statusleiste (93 × **15**, 72 × **15**, 111 × **15**).

## Gegengeprüft und nicht gemeldet

- **DOCX-Überschriften (#24)** — der Fix trägt: `word/styles.xml` enthält genau sechs
  `Heading1`–`Heading6` mit `<w:b/>` und `<w:color w:val="1C1917"/>`; die blauen
  Bibliotheksvorgaben (`2E74B5`) kommen nicht mehr vor, keine doppelten `w:styleId`.
- **Titel im Front Matter (#25)** — der Round Trip trägt: Export
  `---\ntitle: Mein Bericht\n---`, Import liefert den Titel zurück.
- **Formel im Zellcursor (#26), Sortierung nach der Caret-Spalte (#27), Tabelle ohne
  Kopfzeile (#28)** — im Editor nachgemessen und korrekt.
- **`min-width` ohne Umbruchzeilen in der Zelle (#21)** — die Zelle schreibt `<br>`, die
  GFM-Zeile bleibt eine Zeile.
- **Clean Export (#23)** — ein `hardBreak` mit Löschmarke fällt weg, der Export mit Markup
  schreibt ihn als `w:del`-Run.
- **`<br>` in der Zelle** — überlebt die HTML-Sanitizer-Kette und wird wieder ein `hardBreak`.
- **DOCX-Run ohne eigenes Gewicht (#24)** — `undefined` lässt die `<w:b>`-Eigenschaft weg,
  der Run erbt den Absatzstil.

## Nachweise

Bilder und Messwerte liegen unter `proof-artifacts/qa-reverify-ea0cd3a/`:

| Datei | Inhalt |
|---|---|
| `desktop-light-table-formula-en.png` | Formel im englischen Interface (Ergebnis **3** statt **3,579**) |
| `desktop-light-table-formula-de.png` | dieselbe Tabelle im deutschen Interface (Ergebnis **3.579**) |
| `desktop-light-ribbon-table-tab.png` | dauerhaft offenes Formelmenü im Ribbon |
| `desktop-light-paged-preview-wide-table.png` | Tabelle läuft aus der Seitenkarte (964 px gegen 641 px) |
| `desktop-light-paged-preview-wide-table-without-minwidth.png` | derselbe Stand ohne `min-width: 96px` (641 px, Überhang 0) |
| `desktop-light-table-layout.png` | Tabellenlayout im Editor, `.tableWrapper` scrollt |
| `desktop-dark-editor.png`, `smartphone-light-editor.png`, `smartphone-dark-editor.png` | dunkel und hell auf Desktop und Smartphone |
| `desktop-light-import-binary.png`, `desktop-light-import-leading-rule.png` | Import-Fehlerpfade |
| `report.json`, `verify2.json`, `verify3-causation.json` | Messwerte des Workflows |
| `omni-parser-analysis.json` | OmniParser V2: Bounding-Boxes, Überlappungen, Clipping |

## Offene Punkte aus dem Vorlauf

Die offenen Issues **#5–#10** (Import: unbekannter Dateityp, ZIP-Bomben-Limits,
ODT-Tabellen-Inhalt, führender Themenbruch, Sidecar-Fehler, verschachtelte Aufgabenlisten)
sind **weiterhin reproduzierbar** und wurden nicht neu angelegt:

- #5 — eine Binärdatei ersetzt das offene Dokument (`payload.bin` → Binärzeichen im Text,
  keine Fehlermeldung).
- #8 — ein führender Themenbruch verschluckt Text: `---\n\nIntro paragraph\n\n---\n\n## Notes`
  wird zu `<h2>Notes</h2>`.

Der Doppel-Import von `readFrontMatter()` (einmal in `importMarkdownDocument()`, erneut in
`markdownToHtml()`) ist im vorliegenden Stand **nicht** auslösbar: nach dem ersten Strip
beginnt der Body mit einem Zeilenumbruch, das zweite `^---` greift nicht. Der Befund bleibt
als Beobachtung im Code, ohne Meldung.
