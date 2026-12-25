# QA-Nachweis: Re-Verify & Full-Workflow-Audit (Merge-Commit `abc7854`, PR #61)

Basis: OpenWrite v0.6.0, Merge-Commit `abc7854` (PR #61; inkl. Vor-Commit `7ad5bd0`, PR #60).
Geprüfter Stand: `main` nach den Import-Sicherheits- und Treue-Fixes (#5–#10) sowie den
UI-/A11y-Fixes (#56–#58). Der Audit hat **keinen Produktivcode geändert**; jeder bestätigte
neue Befund ist als GitHub-Issue mit dem Label `qa-audit` dokumentiert.

## Umfang

### Verifizierte Fixes aus PR #61 (#5–#10) & PR #60 (#56–#58)

| Issue / Fix | Schlüssel | Ergebnis | Nachweis |
|---|---|---|---|
| #5 | `import:unsupported-extension` | **PASS** | `.doc` → `File type .doc is not supported` (EN) / `Dateityp .doc wird nicht unterstützt` (DE); getarnte Binärdateien (`.md` mit `%PDF-1.7`, `.txt` mit PNG) → `Unsupported file type` / `Dateityp wird nicht unterstützt`; aktives Dokument unverändert |
| #6 | `import:docx-zip-bomb` | **PASS** | Manipulierte `.docx` (Central Directory behauptet 100 B, realer DEFLATE-Strom 80 MiB) in ~519 ms abgelehnt (`Import failed` / `Import fehlgeschlagen`), Dokument unverändert; Unit-Tests decken >64 MiB, >256 MiB Gesamt, Größenabweichung & >2000 Teile ab |
| #7 | `import:odt-table-nested-content` | **PASS** *(ODT/HTML)* | ODT-Tabelle mit eingebettetem Zellbild (`CellImg`) und verschachtelter 1×1-Tabelle (`InnerCellValue`) rendert im Editor sowie nach ODT- und HTML-Export *(DOCX-/Markdown-Export-Parität siehe #65)* |
| #8 | `import:markdown-leading-rule` | **PARTIAL / REGRESSION** | Führendes `---` erzeugt 2 `<hr>` mit erhaltenen Absätzen; jedoch Regression bei gültigem YAML-1.2-Frontmatter mit uneingerückten Listen (`tags:\n- alpha`, siehe #62) |
| #9 | `import:sidecar-rejection-unhandled` | **PASS** | `await readSidecar` im `try/catch` (`documentImport.ts`) + `try/catch` in `useDocumentIO.ts`; `proof:imports` grün |
| #10 | `import:nested-task-list-bullet` | **PASS** | 3-stufig verschachtelte GFM-/HTML-Aufgabenliste liefert 3 `taskList`-ULs, 0 fehlerhafte `bulletList`-ULs, 3 Checkboxen (`[false, false, true]`) |
| #56 | `ui:touch-targets-find-ribbon` | **PASS** *(Find/Ribbon)* | Smartphone (`393×852`) Basis, Suchleiste und geöffnetes Ribbon messen `0` Ziele `< 44×44 px` *(offene Modal-/Sidebar-Ziele siehe #67)* |
| #57 | `ui:find-bar-duplicate-buttons` | **PASS** | Exakt 8 Schaltflächen in `.ow-find-bar`, keine doppelten `Replace`/`All`-Buttons, Schließen-Button `✕` schließt die Leiste |
| #58 | `a11y:compare-modal-escape` | **PASS** | `CompareDocsModal` schließt sowohl vor als auch nach Auswahl einer Vergleichsdatei per `Escape` |

### Neue Befunde

| Issue | Schlüssel | Priorität | Modul |
|---|---|---|---|
| #62 | `import:yaml-frontmatter-unindented-list` | Medium *(Regression PR #61)* | `src/core/markdownEscape.ts` |
| #63 | `compare:change-file-button-dead` | Medium | `src/components/CompareDocsModal.tsx` |
| #64 | `compare:unvalidated-binary-and-size` | Medium *(Security / Gate S)* | `src/core/docCompare.ts` |
| #65 | `export:table-cell-images-and-nested-tables` | Medium | `src/core/docxTables.ts`, `src/core/markdown.ts` |
| #66 | `ui:phone-landscape-topbar-statusbar-overlap` | Medium | `src/styles/phone.css`, `src/styles/touchTargets.css` |
| #67 | `ui:touch-targets-modals-sidebars` | Medium | `src/styles/touchTargets.css` |

## Ablauf

1. **Vor-Triage & Querschnitt (Gate S & Code-Guard).** Der vollständige Diff von `abc7854`
   und `7ad5bd0` wurde gegen alle Nachbar-Module und Import-/Export-Einstiegspunkte
   geprüft (`documentImport.ts`, `zipGuards.ts`, `docxImport.ts`, `docxTables.ts`,
   `odtBodyBlocks.ts`, `odtTables.ts`, `odtImport/inlineRenderer.ts`, `markdown.ts`,
   `markdownEscape.ts`, `htmlSanitizer.ts`, `htmlSerializer.ts`, `taskLists.ts`,
   `docCompare.ts`, `CompareDocsModal.tsx`, `useDocumentLibrary.ts`, `useMailMerge.ts`,
   `touchTargets.css`, `phone.css`, `responsive.css`). Automatisierte Gates:
   - `npm test`: 119 Dateien, 1285 passed, 0 skipped.
   - `npm run build`, `npm run hygiene` (`[ZERO-LEAK-GUARD] PASS`), `npm run docs:check-drift` (`PASS`).
   - `npm run proof:imports`, `npm run proof:privacy`, `npm run proof:version` (`v0.6.0 · abc7854`), `npm run proof:sanitizer` (`63/63 vectors inert`): alle `PASS`.
   - Code-Guard-Beobachtung (ohne Bug-Issue): `docxImport.ts` ruft `loadDocumentArchive` in
     jeder Teil-Pass-Funktion erneut auf (~10 Durchläufe pro `.docx`); sicherheitsseitig korrekt,
     bei sehr großen `.docx`-Dateien perspektivisch durch einmaliges Weiterreichen des geprüften
     `JSZip`-Handles optimierbar.
2. **Geführter E2E-Workflow.** Gegen den Produktionsbuild (`<worktree>/dist`, Preview-Server,
   Chromium mit `--mute-audio`) wurden getestet:
   - Tier-2-Kaltstart: `localStorage` enthält nur `openwrite:locale` (Keep OFF), `0` externe
     Netzwerkanfragen, `0` Console-/Page-Errors.
   - Import-Sicherheits- & Formatfälle (#5–#10) in EN & DE, Kreuz-Export eines ODT mit
     Zellbild + verschachtelter Tabelle nach `.docx`, `.odt`, `.html` und `.md`.
   - Find & Replace (#57), Document Compare (#58 + Dateiauswahl, „Change File“, getarnte Binärdatei),
     Clear-All + `Ctrl+Z`-Undo-Schutz (`afterClear: ""`, `afterUndo: ""`).
3. **Visuelle & Geometrische Prüfung.** Screenshots und DOM-Bounding-Boxes wurden auf
   Desktop FHD (`1920×1080`, Light & Dark), Desktop QHD (`2560×1440`), Tablet Hoch (`820×1180`)
   & Quer (`1180×820`, Touch), Smartphone Hoch (`393×852`, Light & Dark, inkl. Find-Bar,
   aufgeklapptem Ribbon, Compare- & Page-Setup-Modal) sowie Smartphone Quer (`852×393`)
   visuell inspiziert und vermessen (`scrollWidth`, `elementFromPoint`, Paar-Überlappungen,
   Touch-Ziele `< 44×44 px`).
4. **Doku- und Issue-Abgleich.** Vor Anlage neuer Issues war die offene Issue-Liste leer (`0`);
   die bestätigten Befunde `#62`–`#67` wurden mit dem Label `qa-audit` angelegt.

## Befunde im Detail

**#62 — Regression: YAML-Frontmatter mit uneingerückten Listen abgelehnt.**
`isYamlFrontMatter()` in `src/core/markdownEscape.ts` (Z. 73–90) lässt nach einem Schlüssel
nur eingerückte Folgezeilen zu (`/^[ \t]+\S/`). Standard-YAML-1.2-Listen ohne Einrückung
(`tags:\n- alpha\n- beta`) werden abgelehnt; der Titel fällt auf den Dateinamen zurück und
das Roh-YAML landet im Dokumenttext.

**#63 — Document Compare: „Change File“-Button wirkungslos & fehlendes Drag-and-Drop.**
In `src/components/CompareDocsModal.tsx` (Z. 104–146) wird `<input ref={fileInputRef} type="file">`
nur im `!secondFile`-Zweig gerendert und nach der ersten Dateiauswahl ausgehängt. Klicks auf
„Change File“ (`fileInputRef.current?.click()`) öffnen keinen Dateidialog mehr. Zudem besitzt
`.ow-compare-dropzone` trotz Hinweistext („Drop file here or click to select“) keine
`onDragOver`/`onDrop`-Handler.

**#64 — Document Compare umgeht `MAX_IMPORT_BYTES` und Binär-Erkennung (Gate S).**
`parseDocToParagraphs` in `src/core/docCompare.ts` (Z. 29–68) prüft weder das 50-MiB-Limit
noch Binär-Signaturen (`decodeTextPayload`). Eine als `.md` getarnte PDF-Datei (`%PDF-1.7...`)
wird ohne Fehler als Diff-Einfügung gerendert statt abgelehnt.

**#65 — DOCX- und Markdown-Export verlieren Zellbilder und verschachtelte Tabellen/Listen.**
Nach dem Import einer ODT-Tabelle mit Zellbild und verschachtelter 1×1-Tabelle bleiben beide
Elemente in `.odt` und `.html` erhalten, während `src/core/docxTables.ts` (Z. 142–150) das
Zellbild stillschweigend auslässt (`word/media/` leer) und verschachtelte Tabellen/Listen zu
einem Absatz flachklopft (`<w:tbl>`-Anzahl `1`). `src/core/markdown.ts` (Z. 134–143) lässt
Zellbilder ebenfalls aus (`hasImageSyntax: false`).

**#66 — Smartphone Querformat (`852×393`): Titel-Überlappung & abgeschnittene Zoom-Steuerung.**
In `src/styles/phone.css` (Z. 25–36) erzwingt `.ow-title-input` `min-width: 100px` in einer
`112px`-Box `.ow-topbar-left` ohne `overflow: hidden` und überlappt dadurch den `Write`-Button
um `2464 px²` (zusätzlich ragt `Keep` aus dem `852px`-Viewport). Ferner erzwingt
`padding-bottom: calc(var(--ow-statusbar-h, 30px) + 72px)` (`188px`) auf `.ow-canvas-scroll`
(Z. 105) eine Mindesthöhe von `196px` bei nur `174px` Restraum, sodass der Canvas die oberen
`22px` der Statusleiste samt Zoom-Steuerung (`− / 100% / +`) abschneidet.

**#67 — Touch-Ziele `< 44×44 px` in Modals und Tablet-Seitenleisten.**
Auf Touch-Viewports bleiben `.ow-modal-header .ow-btn` (`34×28 px`), die Buttons/Eingaben/Checkboxen
im `PageSetupModal` (`28–30 px` bzw. `13×13 px`) sowie auf Tablets `.ow-outline-item` (`27.3 px`),
Margin-Notes-`Add` (`56.3×24 px`) und Filter-Pills (`79.7×24 px`) unter dem `44×44 px`-Minimum.
