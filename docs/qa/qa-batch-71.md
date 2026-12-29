# QA-Nachweis: Batch #71 — Nested ordered lists indent by marker width + drop unused indent param

Basis: OpenWrite v0.6.0. Behebt die beiden non-blocking Follow-ups aus dem Claude Opus 5.6 blind review von #69 (R7 PASS, squash-merged cleanly mit DCO).

## Behobene Befunde

| Issue | Schlüssel | Maßnahmen | Nachweis |
|---|---|---|---|
| #71 | nested ordered-list indent & dead `indent` param | `serializeList` in `src/core/markdown.ts` indented was lies inside an item by `marker.length` (`prefix.length`) instead of a fixed 2 spaces, so nested lists inside ordered items (`1. ` = 3 chars, `10. ` = 4 chars) no longer escape to top-level on Markdown round-trip (pre-existing on `main`). The unused `indent` parameter of `serializeBlock`/`serializeList` (always `''`) and its threaded-through call sites are removed; doc comment updated. | `tests/qaBatch71.test.ts`, `npm test`, `npm run build` |

## Verifikation (geschlossener Loop)

1. **Unit- & Integrationstests (`npm test`):** 125 Testdateien, 1.377 Tests bestanden, 2 übersprungen (0 Fehler), inklusive `tests/qaBatch71.test.ts` (11 Tests: Marker-Width-Indent für bullet-in-ordered, bullet-in-9th/10th-ordered, ordered-in-ordered-in-bullet, bullet-in-ordered-in-blockquote, bullet-in-task-item sowie hostile-inline-Content-Regression) und `tests/qaBatch69R6.test.ts` (Image-Caption-Einrückung angepasst auf 3 Leerzeichen für `1. `).
2. **Produktionsbuild & Bundle (`npm run build`):** TypeScript (`tsc -b`) und Vite-Build fehlerfrei; `dist/` erzeugt.
3. **Visuelle Prüfung:** Keine UI-Änderung erwartet (nur Markdown-Serialisierung); keine Ansicht geprüft.
4. **Dokumentations- & Zero-Leak-Hygiene:** `docs/ACCEPTANCE_TESTS.md` um AT-F52 ergänzt; `npm run hygiene` (`zero-leak-guard.mjs --worktree --history`) ohne Befunde bestanden; keine Job-IDs oder `fleet/job-...`-Branchnamen im Baum.
