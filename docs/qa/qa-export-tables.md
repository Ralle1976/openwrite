# QA-Nachweis: Export-Round-Trip und Tabellenrechnung (Batch #21–#30)

Basis: OpenWrite v0.6.0, Merge-Commit `fa657d8` (PR #4). Geprüft im Modul-Rundgang
document/table/import/export; die Umsetzung erfolgte in einem gemeinsamen Branch.

## Umfang

| Issue | Schlüssel | Priorität | Modul |
|---|---|---|---|
| #21 | `export:markdown-table-hard-break` | Medium | `src/core/markdown.ts` |
| #22 | `export:markdown-literal-markup` | Medium | `src/core/markdownEscape.ts`, `src/core/markdown.ts` |
| #23 | `export:clean-export-tracked-break` | Medium | `src/core/cleanExport.ts`, `src/core/docxContent.ts` |
| #24 | `export:docx-heading-styles` | Medium | `src/core/docxExport.ts`, `src/core/docxContent.ts` |
| #25 | `export:markdown-document-title` | Low | `src/core/markdownEscape.ts`, `src/core/documentExport.ts` |
| #26 | `table:formula-needs-cell-selection` | High | `src/core/tableCalc.ts`, Tabellenleiste, Ribbon-Tab |
| #27 | `table:sort-ignores-caret-column` | Medium | `src/core/tableCalc.ts` |
| #28 | `table:headerless-first-row-skipped` | Medium | `src/core/tableCalc.ts` |
| #29 | `table:number-parsing-locale` | Medium | `src/core/tableCalc.ts` |
| #30 | `table:equal-column-widths` | Medium | `src/styles/prose.css`, `src/extensions/tableColumnWidths.ts` |

## Befund und Fix je Issue

**#21 — harter Umbruch in einer Tabellenzelle.** `serializeInline` schrieb `"  \n"` auch
innerhalb einer Zelle; GFM trennt die Zeile dort. Die Zelle schreibt `<br>` und die Zeile
bleibt eine Zeile.

**#22 — Text, der wie Markdown aussieht.** `serializeInline` escaped nichts. Neu ist
`src/core/markdownEscape.ts`: `escapeMarkdownText` escaped die Inline-Zeichen
(`\`, ```, `*`, `_`, `[`, `]`, `~`, `<`) und die Marker, mit denen eine Zeile einen
Block öffnet (`#`, `>`, `-`/`+`, `1.`/`1)`, `---`). Ein Code-Span bleibt wörtlich, und
hinter einem Präfix (`## `, `| `) steht kein Blockanfang, daher bleiben Überschriftentext
und Zellentext unescaped.

**#23 — gelöschter harter Umbruch im Clean Export.** `cleanNodeList` behandelte nur
Textknoten; ein `hardBreak` mit Löschmarke überlebte. Der Knoten wird jetzt verworfen
(Annahme der Änderung), eine eingefügte Marke wird gestrichen. Der Export mit Markup
schreibt den Umbruch als `w:del`-Run, damit Word die Änderung zeigt.

**#24 — DOCX-Überschriften.** `Heading1`–`Heading6` waren nicht definiert, die Bibliothek
schrieb ihre blauen, unbolden Vorgaben. Die Stile sind definiert (fett, Textfarbe
`1C1917`, Größen 23/16,5/13,5/12/11,5/11 pt, `outlineLevel`). Zusätzlich schrieb ein Run
ohne Gewicht `<w:b w:val="false"/>` und überschrieb damit jeden Stil; `bold`/`italics`/
`strike` bleiben jetzt undefiniert, wenn der Run sie nicht trägt.

**#25 — Dokumenttitel im Markdown.** `jsonToMarkdown` nimmt den Titel entgegen und
schreibt `title:` in das Front Matter; der Import liest es inklusive gequoteter und
escapter Werte zurück.

**#26 — Formel mit Cursor.** `applyFormula` verlangte eine `CellSelection` mit
Anker = Kopf. Neu löst `cellTarget` die Zelle des Cursors auf (`selection.$from`); eine
Auswahl über mehrere Zellen bleibt abgelehnt und die Menüpunkte sind dann deaktiviert
(`canApplyFormula`).

**#27 — Sortieren nach der Spalte des Cursors.** `anchorCellColumn` liest jetzt die Spalte
der Cursor-Zelle. Eine Tabelle ohne Kopfzeile sortiert alle Zeilen.

**#28 — Tabelle ohne Kopfzeile.** `applyFormula` und `sortTable` überspringen die erste
Zeile nur noch, wenn sie eine Kopfzeile ist.

**#29 — Zahlendarstellung.** `parseCellValue` liest Tausendertrennzeichen und
Dezimalmarke (beide Marken: die letzte ist die Dezimalmarke; eine Marke allein mit genau
drei Ziffern dahinter ist ein Tausendertrennzeichen, außer sie ist die Dezimalmarke der
Sprache), Währungszeichen, Leerzeichen und die Buchhaltungs-Klammer `(5)` = `-5`. Texte
mit Buchstaben (`Q1`, `10x`) und Datumsangaben (`2024-03-01`) sind keine Zahlen. Das
Ergebnis schreibt die Notation der UI-Sprache: `1236.56` (EN) bzw. `1.236,56` (DE).

**#30 — gleiche Spaltenbreiten.** `table-layout: fixed` mit `width: 100%` zwang jede Spalte
auf den gleichen Anteil; `min-width` auf Zellen wird im Fixed-Layout ignoriert. Eine
Tabelle ohne eigene Spaltenbreiten legt sich jetzt nach ihrem Inhalt aus
(`table-layout: auto`, `min-width: 96px` je Zelle) und wächst über das Blatt hinaus, so
dass `.tableWrapper` scrollt. Damit die Stile die beiden Fälle unterscheiden können,
markiert `TableColumnShares` eine Tabelle mit Breiten über `data-ow-resized`; die
Resize-Griffe arbeiten weiter im Fixed-Layout.

## Verifikation

`tests/qaBatch21to30.test.ts` (12 Tests, grün) deckt #21–#30 ab; `tests/docxCodec.test.ts`
wurde auf die neue Überschriftentypografie angepasst. Vollständige Suite: 116 Dateien,
1255 Tests grün. `npx tsc -b` ohne Fehler, Produktions-Build erfolgreich.

## Visueller Nachweis (#30)

Importierte 6-Spalten-Tabelle mit kurzen und langen Kopfzeilen und dem Wort
„Supercalifragilisticexpialidocious", gemessen im Produktions-Build:

| | vorher | nachher |
|---|---|---|
| Layout | fixed | auto |
| Desktop 1920×1080 | Tabelle 641 px, 6 × 107 px, Zeilenhöhe 112 px | Tabelle 701 px in 641 px Wrapper, Spalten 96/220/96/96/96/96 px, Zeilenhöhe 66 px |
| Phone 393×852 | Tabelle 343 px, 6 × 57 px, Zeilenhöhe 205 px | Tabelle 701 px in 343 px Wrapper, gleiche Spalten, Zeilenhöhe 66 px |

DOM-Audit (`proof-artifacts/qa-batch-21-30/dom-audit.json`): 0 Überlappungen, 0
abgeschnittene Zellen, Wrapper scrollt auf beiden Größen (`scrollLeft` bewegt die
Tabelle). Auf dem Phone liegen zwei Zellen unter der schwebenden Tabellenleiste — das
ist ihr Verhalten als schwebende Leiste und unabhängig von dieser Änderung.

Screenshots: `proof-artifacts/qa-batch-21-30/table-columns-desktop.png`,
`proof-artifacts/qa-batch-21-30/table-columns-phone.png`.
