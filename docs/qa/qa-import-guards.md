# QA-Nachweis: Import-Guards, Archiv-Limits und Front Matter (Batch #5–#10)

Basis: OpenWrite v0.6.0, Merge-Commit `fa657d8` (PR #4). Geprüft im Modul-Rundgang
document/table/import/export; die Umsetzung erfolgte in einem gemeinsamen Branch.

## Umfang

| Issue | Schlüssel | Priorität | Modul |
|---|---|---|---|
| #5 | `import:unknown-file-types` | High | `src/core/documentImport.ts`, `src/components/TopBar.tsx`, `src/components/canvasDrop.ts`, `src/App.tsx` |
| #6 | `import:docx-zip-limits-unenforced` | High (Sicherheit) | `src/core/zipGuards.ts`, `src/core/docxImport.ts`, `src/core/docx*.ts` |
| #7 | `import:odt-table-nested-content` | Medium | `src/core/odtBodyBlocks.ts` |
| #8 | `import:markdown-leading-rule` | Medium | `src/core/markdownEscape.ts` |
| #9 | `import:sidecar-rejection-unhandled` | Low (Robustheit) | `src/core/documentImport.ts`, `src/hooks/useDocumentIO.ts` |
| #10 | `import:nested-task-list-bullet` | Medium | `src/core/taskLists.ts` |

## Befund und Fix je Issue

**#5 — eine Datei, die der Editor nicht lesen kann.** `readImportedFile` behandelte
`.docx`, `.odt`, `.json`/`.owrite` und `.html` ausdrücklich; jede andere Endung fiel
auf `importMarkdownDocument(await file.text(), …)` zurück und lieferte `ok: true`. Der
Binärinhalt eines `.doc` wurde damit zum Dokument, der offene Dokument ersetzt und die
Statuszeile meldete Erfolg. Neu ist eine Allowlist: `IMPORT_EXTENSIONS` (`.docx`,
`.odt`, `.md`, `.markdown`, `.txt`, `.html`, `.htm`, `.json`, `.owrite`) mit
`isImportableFileName` und dem daraus gebildeten `IMPORT_ACCEPT`. Eine Datei eines
anderen Typs endet als `{ ok: false, error: 'Unsupported file type' }`, bevor sie
gelesen wird; der offene Dokument bleibt unberührt. Aus derselben Quelle bekommen
Picker (`TopBar`, Befehlspalette) und die Ablagefläche (`canvasDrop.ts`) ihre
Typenliste, damit die drei Wege nicht auseinanderlaufen.

**#6 — die Archiv-Limits auf dem Word-Pfad.** `loadDocumentArchive` prüfte nur die
Angaben des Verzeichnisses, und die geschützten Leser (Änderungen, Stile, Typografie,
Seiteneinrichtung, Tabellenstile) saßen in einem `try/catch` mit Fortsetzung; der
Vergleich selbst lief über `mammoth` ohne jede Grenze. Die Rejection erreichte den
Aufrufer nie. Neu ist ein zweites Messen: `loadDocumentArchive` liest jedes Teil als
Stream (`internalStream`) und zählt die Bytes, die es wirklich entpackt; der Stream wird
pausiert, sobald ein Teil das Limit überschreitet, sodass der Rest nicht ausgepackt
wird. Die geschützten Leser nehmen `loadArchiveByClaims` — sie prüfen die Angaben erneut,
messen aber nicht ein zweites Mal. `importDocxBuffer` ruft `loadDocumentArchive` vor dem
Konvertieren auf, damit der Word-Pfad durch dieselben Limits läuft wie ODT und der
Sidecar. `parseDocToParagraphs` (Dokumentvergleich) prüft zusätzlich die Dateigröße.

**#7 — verschachtelter Inhalt in einer Tabellenzelle.** `renderOdtTable` las nur die
Absätze und den Text einer Zelle; eine Tabelle in der Zelle und ein Bild neben den
Absätzen gingen verloren, ohne Hinweis. Neu liest der Zellrenderer `table:table` (eine
verschachtelte Tabelle) und `draw:frame` (ein Bild, das an der Zelle hängt) mit.

**#8 — ein führender Themenumbruch.** Die Front-Matter-Erkennung nahm ein blankes
`---` als öffnendes Trennzeichen an; alles zwischen dem ersten und dem nächsten `---`
verschwand. `readFrontMatter` prüft den Block jetzt: Front Matter ist er nur, wenn
jede Zeile ein `key: value`-Paar, ein Kommentar oder — nach einem Schlüssel — eine
eingerückte Fortsetzung ist und der Block mindestens einen Schlüssel trägt. Ein Block
mit Prosa bleibt im Dokument, ein Block mit Schlüsseln wird weiterhin als Front Matter
gelesen (Titel inklusive).

**#9 — eine Ablehnung, die den Vertrag verließ.** `return readSidecar(file, validateDoc);`
gab das Versprechen zurück, bevor es sich entschieden hatte; ein Validator, der wirft,
flog als unbehandelte Ablehnung heraus. Der Aufruf wird jetzt erwartet. Zusätzlich
fängt `handleImportFile` eine durchkommende Ablehnung ab und schreibt sie als
„Import fehlgeschlagen" auf die Statuszeile, statt sie als unbehandelte Ablehnung zu
verlieren.

**#10 — eine leere Aufzählung neben der Task-Liste.** Die Erkennung benutzte einen
nicht-gierigen Regex über `<ul>…</ul>`; bei verschachtelten Listen endete der Treffer am
ersten `</ul>`, der Rest der inneren Liste blieb als Text stehen und erzeugte eine leere
Aufzählung. `normalizeTaskListsForTipTap` verfolgt die offenen Listen jetzt mit einem
Stapel: ein Eintrag gehört zu der Liste, die zuletzt geöffnet wurde, und eine Liste
wird umgestellt, wenn sie sich schließt und ihre eigenen Einträge kennt.

## Verifikation

`tests/qaBatch5to10.test.ts` (13 Tests) deckt #5, #7, #8, #9 und #10 ab,
`tests/archiveGuards.test.ts` (10 Tests) die Archiv-Limits aus #6, `tests/importWorkflow.test.tsx`
(10 Tests) den ganzen Ablauf vom Dateipicker bis zur Statuszeile. Vollständige Suite:
120 Dateien, 1301 Tests grün. `npx tsc -b` ohne Fehler, Produktions-Build erfolgreich.

Der Nachweis der Traceability in `docs/ACCEPTANCE_TESTS.md` führt die neuen Testdateien
über `AT-F45` (Format) und `AT-E47` (Ablauf). Die doppelte Kennung `AT-F44`, die der
Batch #21–#30 hinterlassen hatte, wurde auf `AT-F46` umbenannt.

## Visueller Nachweis (#5)

`npm run proof:importtypes` (neu: `scripts/import-type-proof.mjs`) fährt den
Produktions-Build im Browser: eine `.doc`-Datei über den Dateipicker, eine `.pdf` in der
deutschen Oberfläche, ein Markdown-File mit führendem Umbruch, ein Markdown-File mit
verschachtelter Task-Liste und ein ODT mit Tabelle in der Zelle.

| Messung | Desktop 1440×900 | Phone 393×852 |
|---|---|---|
| Statuszeile | „File type .doc is not supported" | „File type .doc is not supported" |
| Text abgeschnitten | nein | nein |
| Überlappung mit Modus-Anzeige oder Versionsbadge | nein | nein |
| Seitliches Scrollen des Blattes | nein | nein |
| Offener Dokument nach der Ablehnung | unverändert | unverändert |

DOM-Audit (`proof-artifacts/qa-batch-5-10/dom-audit.json`): 0 Überlappungen, 0
abgeschnittene Elemente, kein seitliches Scrollen auf beiden Größen.

Screenshots: `proof-artifacts/qa-batch-5-10/import-unsupported-desktop.png`,
`proof-artifacts/qa-batch-5-10/import-unsupported-phone.png`.
