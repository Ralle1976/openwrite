# QA-Nachweis: Batch #80 — Fehlende Referrer-Policy und Permissions-Policy in `public/_headers`

Basis: OpenWrite v0.6.0. Behebt Security-Audit-Befund #80 (Defense-in-Depth, niedrig): `public/_headers` setzte bereits `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` und `Strict-Transport-Security`, enthielt jedoch noch keine `Referrer-Policy` und keine `Permissions-Policy`.

## Behobene Befunde

| Issue | Schlüssel | Maßnahmen | Nachweis |
|---|---|---|---|
| #80 | `sec-key:headers:missing-referrer-permissions-policy` | `public/_headers` um `Referrer-Policy: no-referrer` und `Permissions-Policy: camera=(), microphone=(), geolocation=()` für alle Pfade (`/*`) ergänzt. Der Vite-Build übernimmt `public/_headers` unverändert nach `dist/_headers`. | `public/_headers`, `tests/securityHeaders.test.ts`, `docs/ACCEPTANCE_TESTS.md`, `npm test`, `npm run build` |

## Verifikation (geschlossener Loop)

1. **Unit- & Integrationstests (`npm test`):** alle Tests bestanden, inklusive `tests/securityHeaders.test.ts` (`AT-F54`), das `Referrer-Policy: no-referrer` sowie `Permissions-Policy` (`camera=()`, `microphone=()`, `geolocation=()`) in `public/_headers` und nach dem Build in `dist/_headers` prüft.
2. **Produktionsbuild (`npm run build`):** `tsc -b` und Vite-Build fehlerfrei; `dist/_headers` wird mit den ergänzten Headern erzeugt.
3. **Visuelle Prüfung:** Keine UI-/Layout-Änderung (nur HTTP-Response-Header-Konfiguration der statischen Auslieferung).
4. **Dokumentations- & Zero-Leak-Hygiene:** `docs/qa/qa-batch-80.md` enthält keine lokalen Pfade, IPs, Secrets, Job-IDs oder internen Branch-Namen; `npm run docs:check-drift` und `npm run hygiene` (`zero-leak-guard.mjs --worktree --history`) ohne Befunde bestanden.

Behebt Issue #80. PR-Nummer und Merge-Commit werden dem Merge-Commit zugeordnet.
