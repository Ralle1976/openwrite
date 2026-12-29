# QA-Nachweis: Batch #79 — Fehlende HTTP-Sicherheitsheader (HSTS, X-Frame-Options, nosniff)

Basis: OpenWrite v0.6.0. Behebt Security-Audit-Befund #79 (Defense-in-Depth, niedrig): die ausgelieferte Antwort trägt keine HTTP-Sicherheitsheader, und es existierte keine Server-Header-Konfiguration (kein _headers, kein netlify.toml, kein vercel.json).

## Behobene Befunde

| Issue | Schlüssel | Maßnahmen | Nachweis |
|---|---|---|---|
| #79 | Missing HTTP security headers (HSTS, X-Frame-Options, nosniff) | `public/_headers` ergänzt mit `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` und `Strict-Transport-Security: max-age=31536000; includeSubDomains` für alle Pfade (`/*`). Der Vite-Build kopiert `public/` unverändert in `dist/`, sodass die Auslieferungsplattform (Netlify `_headers`-Konvention) die Header mit jeder Antwort sendet. | `public/_headers`, `tests/securityHardening.test.ts`, `npm test`, `npm run build` |

## Verifikation (geschlossener Loop)

1. **Unit- & Integrationstests (`npm test`):** alle Tests bestanden, inklusive neuer Fälle in `tests/securityHardening.test.ts`, die das Vorhandensein der drei Header in `public/_headers` (und `dist/_headers` nach dem Build) prüfen.
2. **Produktionsbuild & Bundle (`npm run build`):** `tsc -b` und Vite-Build fehlerfrei; `dist/_headers` wird erzeugt.
3. **Visuelle Prüfung:** Keine UI-/Layout-Änderung (nur Header-Konfiguration der statischen Auslieferung); keine Ansicht geprüft.
4. **Dokumentations- & Zero-Leak-Hygiene:** `docs/qa/qa-batch-79.md` enthält keine lokalen Pfade, IPs, Secrets, Job-IDs oder `fleet/job-...`-Branchnamen; stattdessen PR-Nummer und Merge-Commit. `npm run hygiene` (`zero-leak-guard.mjs --worktree --history`) ohne Befunde bestanden.

Behebt Issue #79. PR-Nummer und Merge-Commit werden dem Merge-Commit zugeordnet (keine internen Job-IDs im Baum).
