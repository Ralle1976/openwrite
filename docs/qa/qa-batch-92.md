# QA-Nachweis: Batch #92 — Fehlende Datenschutz-Header (Referrer-Policy, Permissions-Policy)

Basis: OpenWrite v0.6.0. Behebt Security-Audit-Befund #92 (`sec-key:headers:missing-referrer-permissions-policy`, niedrig): die ausgelieferte Antwort trug keine Datenschutz-Header — weder `Referrer-Policy` noch `Permissions-Policy`. Damit blieb der Referrer des Besuchers (Ursprung plus Pfad bei fremden Zielen) an Dritte weitergegeben, und Browser-Funktionen wie Kamera, Mikrofon, Geolokalisierung oder Zahlungen blieben im Kontext der App verfügbar.

## Behobene Befunde

| Issue | Schlüssel | Maßnahmen | Nachweis |
|---|---|---|---|
| #92 | `sec-key:headers:missing-referrer-permissions-policy` | `public/_headers` um `Referrer-Policy: strict-origin-when-cross-origin` und `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()` ergänzt; beide greifen für alle Pfade (`/*`). Der Vite-Build kopiert `public/` unverändert in `dist/`, sodass die Auslieferungsplattform die Deklaration unverändert übernimmt. | `public/_headers`, `tests/securityHeaders.test.ts`, `npm test`, `npm run build` |

## Prüfung auf Nebenwirkungen (Gate S)

- **Nutzung der abgeschalteten Funktionen:** `src/` ruft weder `getUserMedia`/`mediaDevices` noch `geolocation` noch `PaymentRequest` auf. Der Test `uses no browser API that the switched-off features would deny` prüft das über alle Quelltextdateien, damit eine später hinzugefügte Funktion die Abschaltung nicht unbemerkt bricht.
- **Medien im Hilfebereich:** Die Videos unter `public/help/videos/` liegen Same-Origin; `Permissions-Policy` betrifft Kamerazeugriff, Mikrofon, Geolokalisierung und Zahlungen, nicht die Wiedergabe von Medien.
- **Export und Druck:** Der HTML-Export (`jsonToStandaloneHtml`) erzeugt eine eigenständige Datei außerhalb der Auslieferung; die Header der ausgelieferten Antwort gelten für die App, nicht für exportierte Dokumente — das bleibt unverändert.
- **Referrer-Policy:** Die App liest keinen Referrer aus und nutzt ihn an keiner Stelle; `strict-origin-when-cross-origin` ist die verbreitete Standardrichtlinie und für Links auf fremde Ziele ausreichend.
- **Einheitlichkeit der Konfiguration:** `public/_headers` ist die einzige Header-Konfiguration im Repository — es gibt keine zweite Datei (`netlify.toml`, `vercel.json`, nginx-Konfiguration), die dieselben Header anders setzen würde.

## Auslieferung in der Produktion

Die live ausgelieferte Antwort setzt die Sicherheits- und Datenschutz-Header bereits serverseitig (Webserver, nicht Browsermetadaten). Die Deklaration in `public/_headers` ist die plattformunabhängige Fassung, die der Build unverändert in das Artefakt übernimmt und die jede Auslieferungsplattform anwendet, die diese Konvention liest. Die serverseitige Liste der Datenschutz-Header ist gegenüber dem Repository um `payment=()` unvollständig — das gehört in die Deployment-Konfiguration der Auslieferung und ist mit diesem Batch nicht Teil des Repositorys.

## Verifikation (geschlossener Loop)

1. **Unit- & Integrationstests (`npm test`):** alle Tests bestanden, inklusive der neuen Fälle in `tests/securityHeaders.test.ts` (Referrer-Policy gesetzt, alle vier Features abgeschaltet, `dist/_headers` identisch zu `public/_headers`, keine Nutzung der abgeschalteten Browser-APIs).
2. **Produktionsbuild & Bundle (`npm run build`):** TypeScript (`tsc -b`) und Vite-Build fehlerfrei; `dist/_headers` wird erzeugt und stimmt mit `public/_headers` überein.
3. **Visuelle Prüfung:** Keine UI-Änderung (nur die Header-Konfiguration der statischen Auslieferung); keine Ansicht geprüft.
4. **Dokumentations- & Zero-Leak-Hygiene:** `docs/ACCEPTANCE_TESTS.md` um AT-F54 ergänzt, `SECURITY.md` um die Auslieferungs-Header erweitert; `npm run hygiene` (`zero-leak-guard.mjs --worktree --history`) ohne Befunde bestanden; keine lokalen Pfade, IPs, Secrets, Job-IDs oder `fleet/job-...`-Branchnamen im Baum.

Behebt Issue #92. PR-Nummer und Merge-Commit sind dem Merge-Commit zugeordnet (keine internen Job-IDs im Baum).
