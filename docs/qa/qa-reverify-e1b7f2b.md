# QA-Nachweis: Re-Verify & Full-Workflow-Audit (Merge-Commit `e1b7f2b`)

Basis: OpenWrite v0.6.0, Merge-Commit `e1b7f2b` (direkter Merge von `c1db90d` auf `9122cff`, kein PR;
letzter PR davor: #68). Geprüfter Stand: `main` nach dem Security-Batch #69/#70 und dem
Nested-List-Fix #71. Der Audit hat **keinen Produktivcode geändert**; jeder bestätigte neue
Befund ist als GitHub-Issue mit dem Label `qa-audit` dokumentiert.

## Umfang

### Verifizierte Fixes

| Issue / Fix | Schlüssel | Ergebnis | Nachweis |
|---|---|---|---|
| #71 | `markdown:nested ordered list indent` | **PASS** | 16 Unit-Sonden (`buildExportFile` → `importMarkdownDocument` → Tiptap): Bullet-in-Ordered, 9./10. Item, Ordered-in-Ordered-in-Bullet, Blockquote mit 12 Items, Task-in-Nested — Tiefe bleibt erhalten. UI-Round-Trip: Import `1./- a/2./1. Inner/1. Deep/2. Inner two/10. Ten/11. Eleven` → Export identisch in Tiefe und Einrückung (`export-nested.md`). |
| #69 | `sec-key:xss:sidecar-url-scheme-bypass` | **PASS** (Regression) | `npm test` inkl. `securityHardening.test.ts`, `qaBatch69to70.test.tsx`, `qaBatch69R5–R7`; 0 Console-/Page-/CSP-Fehler im E2E-Lauf. |
| #70 | `sec-key:csp:missing-base-uri-form-action` | **PASS** (live) | Ausgeliefertes `dist/index.html` im laufenden Preview: `default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'`. Issue ist noch offen (Commit `9122cff` referenziert nur #69) → Verifikations-Kommentar hinterlegt. |
| #58 | `a11y:compare-modal-escape` | **PASS** | Compare-Modal mit ausgewählter Datei: `.ow-modal-backdrop` 1 → `Escape` → 0. |
| #53 / #57 | `ui:touch-targets` (Phones) | **PASS** | `393×852` und `852×393` (`pointer: coarse`): 0 Ziele <44×44 px (label-bewusst), `.ow-band-half` 71,1×44 px. |
| #66 | `ui:phone-landscape-topbar-statusbar-overlap` | **PASS** | `852×393`: 0 px Überlauf, Write-View erreichbar (`elementFromPoint` → `div.tiptap`). |
| #62–#67 | Import/Compare/Export-Batch (PR #68) | **PASS** (Regression) | `npm test` 125 Dateien / 1375 passed / 2 skipped; Markdown-Import mit Frontmatter, Binär-Import-Fehlerfall (`Import failed` in Statusleiste, `aria-live="polite"`, Editor bleibt editierbar). |

### Neue Befunde

| Issue | Schlüssel | Priorität | Modul | Vor `#71` vorhanden |
|---|---|---|---|---|
| #72 | `markdown:codeblock-in-list-unfenced` | Medium | `src/core/markdown.ts` (`serializeList`-Fallback) | ja (`9122cff` identisch) |
| #73 | `markdown:table-in-list-destroyed` | High | `src/core/markdown.ts` (`serializeList`-Fallback) | ja |
| #74 | `markdown:ordered-list-start-lost` | Medium | `src/core/markdown.ts`, DOCX- (`docxNumbering.ts`) und ODT-Listenwriter | ja |
| #75 | `markdown:para-after-nested-list-merges` | Medium | `src/core/markdown.ts` | ja |
| #76 | `markdown:empty-item-nested-list-breaks` | Low | `src/core/markdown.ts` | ja |
| #77 | `ui:touch-target-task-checkbox` | Medium | `src/styles/touchTargets.css`, `prose.css` | ja |
| #78 | `ui:touch-target-sheet-scale-tablet` | Low | `src/components/WriteSheet.tsx` (Fit-Scale), `touchTargets.css` | ja |

Keiner der Befunde ist eine Regression des #71-Fixes; #72–#76 sind Lücken im selben
`serializeList`-Fallback, den #71 nicht berührt hat.

## Ablauf (5-Stufen Closed-Loop)

1. **Vor-Triage & Querschnitt (Gate S).** Gelesen: Diff `c1db90d` (`markdown.ts`, `qaBatch71.test.ts`)
   und `9122cff` (46 Dateien: `importGuards`, `htmlSanitizer`, `imageBlock`, `sessionHydration`,
   `documentLibrary`, `vite.config.ts`-CSP). Verwender von `jsonToMarkdown`: nur `documentExport.ts`
   (`buildExportFile`); `docCompare` liest Markdown direkt. 16 Round-Trip-Sonden mit den
   Produktionsfunktionen `buildExportFile` + `importMarkdownDocument` + Tiptap; jede Abweichung
   zusätzlich gegen den Stand `9122cff` (vor #71) ausgeführt, um Regression von Altlast zu trennen.
   Gates: `npm test` (125 Dateien, 1375 passed, 2 skipped), `npm run build` (`tsc -b` + Vite),
   `npm run hygiene` (`[ZERO-LEAK-GUARD] PASS`).
2. **Geführter E2E-Workflow.** Produktionsbuild über `vite preview`, Headless-Chromium mit
   `--mute-audio` (`scripts/browser-harness.mjs`). Je Viewport `1920×1080`, `820×1180`, `393×852`,
   `852×393`, Light und Dark (`prefers-color-scheme`), Write-View per `contenteditable="true"`
   asserted: Markdown-Import → DOM-Outline/Tiefe/`ol[start]` → Export Markdown/HTML/DOCX/ODT →
   Find & Replace in verschachtelter Liste (1 Treffer, 1 aktiv) → Document Compare mit Datei +
   `Escape` → Paged Preview (5 Seiten, 0 px Überlauf) → Rückweg Write → Binär-Import als
   Fehlerfall. Ergebnis: 0 Console-/Page-Fehler, 0 externe Netzwerkanfragen, Tier-2
   `localStorage` beim Start leer (nur `openwrite:*`-Flags).
3. **Visuelle & geometrische Prüfung.** 18 Screenshots (`read_file` → gültige PNGs, 1920×1080 /
   820×1180 / 393×852 / 852×393). Die Bild-Modalität war dem Audit-Modell in diesem Lauf nicht
   anzeigbar, daher Ersatz durch zwei voneinander unabhängige Prüfungen: (a) DOM-Geometrie —
   horizontaler Überlauf 0 px auf allen Viewports, `elementFromPoint` trifft das Blatt (kein
   Backdrop), Bounding-Boxes von Blatt/Prose/Band/Checkbox, Touch-Ziele label-bewusst gemessen
   mit `pointer: coarse`; (b) multimodale Zweitmeinung (SubQ Snap, 10 Bilder): AI-Slop-Tells 0,002,
   Blank/Error 0,004, verschachtelte Listen mit sichtbarer Einrückung 0,998, Dark-Text lesbar
   0,96, Bruch/Clipping 0,34 (< 0,5; geometrisch 0 Überlauf), Qualitätsstufe „clean, consistent,
   professional word processor UI" mit 88 %.
4. **Doku- & Issue-Abgleich.** Offene Issues vor dem Audit: nur #70. Geschlossene Issues #3–#71
   auf Duplikate geprüft (#65 betrifft Inhalt in Tabellen-**Zellen**, nicht Tabelle im
   Listenelement; #36/#53/#56/#67 decken die Task-Checkbox im Dokument und den Fit-Scale nicht).
   #72–#78 angelegt, #74 um DOCX/ODT-Scope ergänzt, #70 mit Verifikationsnachweis kommentiert.
5. **Keine blinden Patches.** Alle Befunde sind Issues; der separate Auto-Fixer übernimmt.

## Befunde im Detail

**#72 — CodeBlock im Listeneitem verliert Zaun und Einrückung.** `1. First` + eingezogener
`js`-Codeblock → Export `1. First\n   const a = 1;\nconst b = 2;`; Zeile 2 steht in Spalte 0,
kein ```-Zaun. Ursache: `serializeList`-Fallback `extractPlainText(child)` für jeden Block,
der weder `paragraph` noch in `LINE_BLOCKS` ist.

**#73 — Tabelle im Listenelement wird zu Zelltext.** Import `- First` + eingezogene GFM-Tabelle →
Editor und HTML-Export enthalten `<table>` im `<li>`; Markdown-Export schreibt
`- First\n  H1\nH2\na\nb\n- Second` (Datenverlust nur im Markdown-Writer).

**#74 — `start`-Attribut geht in allen Exportformaten verloren.** Import `5. Five` →
`<ol start="5">`; Export `1. Five`. DOCX: `Ten/Eleven`-Liste auf `abstractNum` mit
`<w:start w:val="1">`, alle 46 `w:startOverride` = 1. ODT: kein `text:start-value`.

**#75 — Absatz nach verschachtelter Liste wird ins innere Item gezogen.** Import
`1. First / - a / (Leerzeile) After` → Editor korrekt (`After` im äußeren Item); Export ohne
Leerzeile → Re-Import liest `After` als Lazy-Continuation von `a`.

**#76 — Leeres Item mit Nested-Liste zerreißt die Liste.** `1. ` (nur Marker) + `   - a` + `2. Second`
→ Re-Import `<p>1. </p><ul>…</ul><ol start="2">`. Nur auf Core-Ebene reproduziert
(dieselben Funktionen wie der UI-Pfad).

**#77 — Task-Checkbox im Dokument unter 44×44 px.** `input` 13×13 px, `label` 20×25,6 px auf
`393×852`/`852×393`; 9×9 / 13,9×17,8 px auf `820×1180`. `touchTargets.css` deckt Modal-,
Comments-Rail- und Export-Toggle-Checkboxen, nicht `ul[data-type='taskList'] li > label`.

**#78 — Tablet-Fit-Scale schrumpft 44-px-Ziele im Blatt.** Sheet-Scale 0,695 (`820×1180`)
bzw. 0,811 (`1180×820`, beide `pointer: coarse`): `.ow-band-half` computed `min-height: 44px`,
gerendert 30,6 bzw. 35,7 px. AT-F46 („phones and tablets") gilt bisher nur für Phones.

## Messwerte (Auszug, `pointer: coarse`)

| Viewport | Sheet-Scale | Überlauf X | Band-Hälfte | Task-Checkbox (Input / Label) | Ziele <44 px |
|---|---|---|---|---|---|
| 393×852 | 1,000 | 0 px | 71,1×44 px | 13×13 / 20×25,6 px | 2 (Task) |
| 852×393 | 1,000 | 0 px | 71,1×44 px | 13×13 / 20×25,6 px | 2 (Task) |
| 820×1180 | 0,695 | 0 px | 49,5×30,6 / 30,6×30,6 px | 9×9 / 13,9×17,8 px | 4 (Band ×2, Task ×2) |
| 1180×820 | 0,811 | 0 px | 57,7×35,7 / 35,7×35,7 px | 10,5×10,5 / 16,2×20,7 px | 4 (Band ×2, Task ×2) |
| 1920×1080 (fein) | 1,000 | 0 px | 18 px (keine Touch-Regel) | 13×13 / 20×25,6 px | — |

## Artefakte

`proof-artifacts/qa-reverify-e1b7f2b/` — `report.json` (32 Checks, 28 PASS; die 4 FAILs sind die
Export-Befunde #72–#75 mit Import-Outline als Beleg), `touch-targets.json`,
`touch-targets-coarse.json`, `export-nested.md`, `export-table-in-list.md`,
`export-code-in-list.md`, `export-para-after-nested.md`, `export-start5.md` sowie 18 PNGs
(Desktop Light/Dark, Compare-Modal, Paged Preview, Tablet, Smartphone Hoch/Quer je Light/Dark,
Nahaufnahmen der Task-Checkbox je Viewport, fein und `pointer: coarse`).

## Hygiene

Audit-Artefakte vor dem Commit auf Platzhalter geprüft (keine absoluten Pfade, Hostnames,
Job-IDs oder `fleet/job-…`-Branch-Namen; Scan ohne Befund), `npm run docs:check-drift` und
`npm run hygiene` (`zero-leak-guard.mjs --worktree --history`) ohne Befunde. Abschließender
Testlauf nach dem letzten Edit: 125 Dateien, 1377 passed, 0 skipped (die 2 im Kaltbaum
übersprungenen Wörterbuch-Tests laufen, nachdem `npm run build` die Wörterbücher geholt hat).
Temporäre Sonden-
und E2E-Skripte wurden vor dem Commit entfernt.
