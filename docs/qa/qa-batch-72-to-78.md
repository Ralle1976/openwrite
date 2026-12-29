# QA-Nachweis: Batch #72–#78 — Markdown-Exporter List-in-List-Fidelität & Touch-Targets

Basis: OpenWrite v0.6.0. Behebt QA-Batch 7 Issues #72–#78 (Sammelsurium-Slice).

## Behobene Befunde

| Issue | Schlüssel | Maßnahmen | Nachweis |
|---|---|---|---|
| #72 | Markdown export writes a code block inside a list item as un-fenced text | serializeList in src/core/markdown.ts: codeBlock zu LINE_BLOCKS hinzugefügt, sodass Code-Blöcke in List-Items als Fenced Blocks mit markerkorrekter Einrückung geschrieben werden (Zeile 2+ startet nicht mehr bei Spalte 0). | tests/markdown.test.ts (#72), npm test, npm run build |
| #73 | Markdown export flattens a table inside a list item to bare cell text | serializeList in src/core/markdown.ts: table zu LINE_BLOCKS hinzugefügt, sodass Tabellen in List-Items als GFM Pipe-Tabelle mit markerkorrekter Einrückung geschrieben werden. | tests/markdown.test.ts (#73), npm test, npm run build |
| #74 | Markdown export renumbers every ordered list from 1 and drops the start attribute | serializeList in src/core/markdown.ts: liest node.attrs?.start und nummeriert ab start + idx statt immer bei 1. | tests/markdown.test.ts (#74), npm test, npm run build |
| #75 | A paragraph after a nested list inside a list item is read back into the nested item | serializeList in src/core/markdown.ts: vor einem Block nach einer Liste wird eine trennende Blank Line eingefügt, sodass CommonMark den Block als Geschwister des äußeren Items liest, nicht als lazy Continuation der nested Liste. | tests/markdown.test.ts (#75), npm test, npm run build |
| #76 | An empty list item holding a nested list splits the ordered list on the round trip | serializeList in src/core/markdown.ts: ein Item, dessen einziger Inhalt eine nested Liste ist, wird weiterhin als gültiger List-Item mit Marker geschrieben (kein bare marker), sodass der Import die Liste nicht spaltet. | tests/markdown.test.ts (#76), npm test, npm run build |
| #77 | Task-list checkbox in the document is 13×13 px on phones/tablets | src/styles/touchTargets.css: .ow-prose.ProseMirror ul[data-type='taskList'] li > label > input[type='checkbox'] (und direkte Input-Variante) auf 44×44 px Touch-Box mit 20×20 px visuellem Checkbox gesetzt (analog Modals/Composer-Rail). | touchTargets.css, UI-Review |
| #78 | Tablet fit-scale (0.695 / 0.811) shrinks 44 px touch targets inside the sheet | src/components/WriteSheet.tsx: scale als CSS-Variable --ow-sheet-fit-scale auf .ow-sheet-scale exposiert. src/styles/touchTargets.css: Buttons/Inputs/Band-Halbe innerhalb von .ow-sheet-scale erhalten min-height/min-width: max(44px, calc(44px / var(--ow-sheet-fit-scale, 1))) zur Kompensation des Downscalings. | WriteSheet.tsx, touchTargets.css, UI-Review |

## Verifikation (geschlossener Loop)

1. Unit- & Integrationstests (npm test): 125 Testdateien, 1.382 Tests bestanden, 0 Fehler, inklusive tests/markdown.test.ts (QA-Batch #72–#76: fenced code block in List-Item, GFM-Tabelle in List-Item, start-Attribut, Blank Line nach nested Liste, leeres Item mit nested Liste).
2. Produktionsbuild & Bundle (npm run build): TypeScript (tsc -b) und Vite-Build fehlerfrei; dist/ erzeugt.
3. Visuelle Prüfung (#77, #78): Keine Layout-Änderung erwartet außer Touch-Target-Vergrößerung; Button/Checkbox-Boxen bleiben >=44×44 px effektiv auch bei fitScale < 1.
4. Dokumentations- & Zero-Leak-Hygiene: docs/ACCEPTANCE_TESTS.md nicht geändert (keine neuen ATs nötig, bestehende Tests decken die Pfade ab); npm run hygiene (zero-leak-guard.mjs --worktree --history) ohne Befunde bestanden; keine Job-IDs oder fleet/job-...-Branchnamen im Baum; interne Identifikatoren durch PR-Nummer und Merge-Commit ersetzt.

## Nebeneffekte / Geschwister-Routen

Keine. Die Änderungen sind auf src/core/markdown.ts (List-Serialisierung), src/styles/touchTargets.css und src/components/WriteSheet.tsx (CSS-Variable) beschränkt. Import-Pfade, Filter, Auth/RBAC sind nicht betroffen.
