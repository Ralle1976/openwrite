# QA-Nachweis: Re-Verify & Full-Workflow-Audit (Merge-Commit `034a59a`, PR #55)

Basis: OpenWrite v0.6.0, Merge-Commit `034a59a` (PR #55). Geprüfter Stand: `main` nach dem
Batch #44–#53 und dem Mobile-Band-/Find-Bar-Fix. Der Audit hat **keinen Produktivcode
geändert**; jeder bestätigte neue Befund ist als GitHub-Issue mit dem Label `qa-audit`
dokumentiert.

## Umfang

### Verifizierte Fixes aus PR #55 (#44–#53 & Mobile-Overlap)

| Issue / Fix | Schlüssel | Ergebnis | Nachweis |
|---|---|---|---|
| #44 | `table:formula-group-separator-en` | **PASS** | `1,234` + `2,345` → `SUM` = `3579` in EN-Oberfläche |
| #45 | `qa:duplicate-acceptance-id` | **PASS** | `npm test`: 118 Dateien, 1274 passed, 2 skipped (`acceptanceCoverage.test.ts` grün) |
| #46 | `table:paged-preview-overflow` | **PASS** | 10-Spalten-Tabelle in Paged Preview: `641 px` in `794 px` Seitenkarte (`overflowRight: -76.6 px`) |
| #47 | `ui:ribbon-formula-menu-open` | **PASS** | Formelmenü im Ribbon initial geschlossen (`0`), öffnet per Klick, schließt nach Auswahl |
| #48 | `export:markdown-frontmatter-yaml` | **PASS** | Titel `*Q4 Report*` wird als `title: "*Q4 Report*"` zitiert |
| #49 | `export:markdown-code-span-backtick` | **PASS** | ``use `cmd` here`` wird als `` ``use `cmd` here`` `` exportiert |
| #50 | `export:markdown-relative-image-dropped` | **PASS** | `![Chart](img.png)` bleibt im Markdown-Export erhalten |
| #51 | `ui:compare-markdown-frontmatter` | **PASS** | Document Compare zeigt `title: AlphaReport` nicht als Überschrift (`1 Unchanged`) |
| #52 | `ui:ribbon-formula-focus` | **PASS** | Nach `SUM` im Ribbon-Tab kehrt der Fokus in `.ow-prose` zurück |
| #53 | `ui:touch-targets-band-status` | **PASS** | Auf Smartphone (`393×852`) initial 0 Touch-Ziele unter `44×44 px` |
| #55 | Mobile Band vs. Find-/Merge-Bar | **PASS** | `0 px²` Überlappung auf `393×852` (Find + Band, Mail-Merge + Band) und `852×393` |

### Neue Befunde

| Issue | Schlüssel | Priorität | Modul |
|---|---|---|---|
| #56 | `ui:find-bar-duplicate-buttons` | Medium | `src/components/SuiteFindOptions.tsx`, `src/components/SuiteFindBar.tsx` |
| #57 | `ui:touch-targets-find-ribbon` | Medium | `src/styles/touchTargets.css`, `src/styles/phone.css` |
| #58 | `a11y:compare-modal-escape` | Low | `src/components/CompareDocsModal.tsx`, `src/components/SuiteModal.tsx` |

## Ablauf

1. **Vor-Triage & Querschnitt (Gate S).** Der Diff von `034a59a` wurde gegen alle
   Nachbar-Module gelesen (`tableCalc.ts`, `TableTab.tsx`, `TableContextBar.tsx`,
   `markdown.ts`, `markdownEscape.ts`, `htmlSanitizer.ts`, `docCompare.ts`,
   `SuiteFindBar.tsx`, `SuiteFindOptions.tsx`, `touchTargets.css`, `phone.css`,
   `responsive.css`). Zudem liefen `npm test` (1274 passed, 2 skipped), `npm run build`
   und `npm run hygiene` (`[ZERO-LEAK-GUARD] PASS`).
2. **Geführter E2E-Workflow.** Der Produktionsbuild (`npm run build`) wurde über den
   Preview-Server im Chromium-Browser (Playwright, `--mute-audio`) durchgespielt:
   Tabellenformel, 10-Spalten-Tabelle in Paged Preview, Markdown-Import/-Export,
   DOCX-/ODT-Export, Document Compare, Find & Replace, Mail-Merge-Leiste, Header-Band,
   Clear-All-Zurücksetzen und Tier-2-Datenschutzprüfung (`localStorage` initial leer,
   0 externe Netzwerkanfragen, 0 Console-/Page-Errors).
3. **Visuelle & Geometrische Prüfung.** Screenshots und DOM-Bounding-Boxes wurden auf
   Desktop (`1920×1080`), Tablet (`820×1180`, `1180×820`) sowie Smartphone Hoch (`393×852`)
   und Quer (`852×393`) geprüft (`read_file` + Overflow-/Overlap-/Touch-Target-Messung).
4. **Doku- und Issue-Abgleich.** Vor dem Anlegen neuer Befunde wurden alle offenen
   Issues (`#5`–`#10`) geprüft; die neuen Befunde `#56`–`#58` wurden sauber mit
   `qa-audit` angelegt.

## Befunde im Detail

**#56 — Doppelte Replace/All-Schaltflächen und toter Schließen-Button in der Suchleiste.**
`SuiteFindBar.tsx` übergibt `onReplace` und `onReplaceAll` an `SuiteFindOptions.tsx`,
das daraufhin englische Schaltflächen (`Replace`, `All`) sowie einen `X`-Button mit
leerem Handler (`onClick={() => {}}`) rendert. Direkt danach rendert `SuiteFindBar.tsx`
nochmals lokalisierte `Replace`-/ `All`- und `✕`-Schaltflächen.

**#57 — Touch-Ziele unter 44×44 px in Suchleiste und geöffnetem Ribbon.**
Auf Smartphone (`393×852`) messen `.ow-find-bar .ow-btn` (`Replace` `62.2 × 28 px`,
`All` `34.3 × 28 px`) unter `44×44 px`. Auf Tablet (`820×1180`, Ribbon standardmäßig
geöffnet) bleiben 47 sichtbare Bedienelemente unter `44×44 px` (u. a.
`.ow-ribbon .ow-tool-btn` `28 × 26 px`, `.ow-ribbon-collapse-btn` `32 × 26 px`,
`.ow-typography-select` `h = 26 px`, `.ow-color-input` `26 × 24 px`,
`.ow-title-input` `h = 28 px`).

**#58 — Document-Compare-Modal schließt nicht per `Escape`.**
Nach Auswahl einer Vergleichsdatei in `CompareDocsModal` schließt `Escape` das Modal
nicht; `.ow-modal-backdrop` bleibt geöffnet und blockiert Klicks auf die Oberfläche.
