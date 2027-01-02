# QA-Nachweis: Re-Verify & Cross-Audit (Merge-Commit `e9749c7`, PR #91)

Basis: OpenWrite v0.6.0, Merge-Commit `e9749c7` (PR #91: HTTP-Sicherheitsheader in
`public/_headers`, `Referrer-Policy`/`Permissions-Policy`, `ws` 8.23.2 → 8.23.4, neue Tests
und regenerierte Privacy-Screenshots). Der Audit hat **keinen Produktivcode geändert**; jeder
bestätigte Befund ist als GitHub-Issue mit dem Label `qa-audit` dokumentiert.

## Umfang

| Issue | Schlüssel | Priorität | Modul |
|---|---|---|---|
| #93 | `headers:platform-noop-nginx` | Medium | `public/_headers`, `tests/securityHeaders.test.ts`, Auslieferung |
| #94 | `permissions-policy:fullscreen-blocks-help-films` | High | `public/_headers`, `src/components/helpCenter/VideosTab.tsx`, `public/help.html` |
| #95 | `test:security-headers-test-gaps` | Medium | `tests/securityHeaders.test.ts` |
| #96 | `docs:security-headers-docs-drift` | Low | `docs/qa/qa-batch-79.md`, `docs/ACCEPTANCE_TESTS.md`, `CHANGELOG.md`, `SECURITY.md` |

## Ablauf

1. **Vor-Triage & Querschnitt (Gate S).** Der Diff von `e9749c7` (11 Dateien) wurde gegen alle
   Nachbar-Module gelesen: `vite.config.ts` (Build-CSP), `src/components/helpCenter/*` und
   `HelpModal.tsx` (Filme, Tabs), `public/help.html`/`hilfe.html` (eigene Meta-CSP, eingebettete
   Untertitel), `src/styles/helpCenterTabs.css`, `.github/workflows/ci.yml` (Reihenfolge Build →
   Test), `package-lock.json`. Jede Direktive der `Permissions-Policy` wurde gegen die
   tatsächlich genutzten Browser-APIs geprüft (`requestFullscreen`, `mediaDevices`,
   `geolocation`, `PaymentRequest`, `getBattery`, `queryLocalFonts`), ebenso `iframe`-Nutzung und
   `document.referrer` gegen `X-Frame-Options: DENY` und `Referrer-Policy`. Zusätzlich wurde die
   **ausgelieferte Antwort der Produktion** gelesen (`curl -I` auf `/`, `/index.html`,
   `/help.html`, `/hilfe.html`, `/_headers`, `/build-meta.json`), weil `AT-F53` den Versand der
   Header mit der Antwort behauptet.
2. **Geführter E2E-Workflow.** `npm ci` → `npm test` → `npm run build` → `npm test`. Der
   Produktionsbuild wurde gegen einen eigenen statischen Server in **drei Modi** durchgespielt:
   *headers-file* (`dist/` mit den Regeln aus `dist/_headers` — ein Host, der die
   Netlify/Cloudflare-Konvention befolgt), *nginx-live* (`dist/` mit dem Header-Satz, den der
   Produktions-nginx heute sendet, einschließlich seiner pfadspezifischen CSP) und *none* (ohne
   Zusatz-Header, wie `vite preview`). Workflow je Lauf: Editor öffnen → Text tippen → `?`
   (Help Center) → Tab *Videos* → Film starten → Fullscreen ansprechen → `Escape` →
   Offline-Hilfe `help.html`. Acht Läufe: Desktop 1440×900 hell/dunkel, FHD 1920×1080 hell,
   Tablet 820×1180 hell und 1180×820 dunkel, Phone 393×852 hell/dunkel und 852×393 hell.
   Fehler- und Sonderfälle: Fullscreen unter Policy, `nosniff` gegen alle Ressourcentypen,
   Konsolen-/CSP-Verstöße, Netzwerk-Ledger (nur Same-Origin), `Escape` schließt den Dialog.
3. **Visuelle Prüfung.** OmniParser V2 stand auf diesem Rechner nicht zur Verfügung; die
   Screenshots wurden per `read_file` gelesen und ergänzend im DOM vermessen: Bounding-Boxes der
   Dialog-, Tab-, Play- und Footer-Elemente, `elementFromPoint` auf den Play-Button,
   paarweise Tab-Überlappung, horizontaler Überlauf (`scrollWidth − innerWidth`), Dialog und Film
   innerhalb des Viewports, Touch-Ziele ≥ 44 px auf Tablet und Phone. Der Fullscreen-Button des
   nativen Control-Bars wurde zusätzlich als 2×-Zoom im A/B aufgenommen und per Canvas
   pixel-gemessen. Unabhängige Gegenprüfung per SubQ (Savant über die geänderten Dateien, Snap
   über fünf Screenshots).
4. **Doku- und Issue-Abgleich.** `gh issue list --state open` wurde vor dem Anlegen geprüft
   (offen: #70, #72–#78, #80–#85, #92). Die vier neuen Befunde wurden als #93–#96 angelegt; die
   betroffenen offenen Issues #80, #85 und #92 erhielten einen Re-Verify-Kommentar.
5. **Keine Productiveingriffe.** Kein Code-Patch; die bei `npm run proof:privacy` neu
   geschriebenen Galerie-Screenshots wurden mit `git checkout --` auf den committeden Stand
   zurückgesetzt.

## Befunde

**#93 — `public/_headers` wirkt in der Produktion nicht.** Die Auslieferung läuft unter
`nginx/1.24.0`; nginx liest keine `_headers`-Dateien, `GET /_headers` fällt auf den SPA-Fallback
zurück. Die Live-Antwort trägt die Header aus einer nginx-Konfiguration, die nicht im Repo liegt.
Beleg für die Drift: Live-`Permissions-Policy` hat **3** Direktiven
(`camera, microphone, geolocation`), die Datei **7** — die für #80 ergänzten `payment`, `battery`,
`localfonts` werden nicht ausgeliefert. Der nginx sendet zudem eine CSP in **zwei** pfadspezifischen
Varianten (Hilfeseiten: `media-src 'self' data:; form-action 'none'`; App: `media-src 'self'`),
die die Datei mit ihrer einen `/*`-Regel nicht spiegelt. `tests/securityHeaders.test.ts` liest nur
den Dateitext und bleibt grün, egal was ein Server sendet; `docs/qa/qa-batch-79.md` nennt die
Plattform „Netlify". Schweregrad Medium: heute keine Lücke (nginx sendet HSTS, XFO, `nosniff`,
`Referrer-Policy` und CSP), aber undokumentiert, ungetestet und bei jeder Änderung an `_headers`
wirkungslos — genau so erging es #80 in PR #91.

**#94 — `fullscreen=()` schaltet den Fullscreen der Hilfe-Filme ab.** Die Walkthrough-Filme sind
`<video controls>` und hängen am nativen Fullscreen; der App-Text unter jedem Film lautet „Full
screen on a large display makes the text readable" (`help.fullScreen`), `helpCenterTabs.css`
formatiert `video:fullscreen::cue`. Mit den Regeln der Datei in **8 von 8** Läufen:
`document.featurePolicy.allowsFeature('fullscreen')` → `false`, `document.fullscreenEnabled` →
`false`, `video.requestFullscreen()` → `TypeError: Disallowed by permissions policy`, Konsole
`Permissions policy violation: fullscreen is not allowed in this document.` — in der App und auf
`help.html`. Der Zoom-A/B des Control-Bars zeigt nur das Fullscreen-Icon verändert: maximale
Luminanz **255 → 181**, helle Pixel **482 → 264**; Mute- (240/240) und `⋮`-Icon (144/144) sind
identisch. Kontrollläufe mit dem Live-nginx-Satz und ohne Header bestehen vollständig. Heute
latent (nginx wendet die Datei nicht an), live auf jedem `_headers`-Host und sobald nginx aus der
Datei synchronisiert wird. #80 hatte `fullscreen` nicht empfohlen. Zweiter Fehler in derselben
Zeile: `localfonts=()` ist kein Permissions-Policy-Feature (korrekt `local-fonts`); gemessen bleibt
`allowsFeature('local-fonts')` → `true`, die Direktive ist wirkungslos.

**#95 — der Test deckt die Änderung nicht ab.** `assertSecurityHeaders` prüft nur `X-Frame-Options`,
`X-Content-Type-Options` und das `max-age`-Präfix von HSTS; **`Referrer-Policy` und
`Permissions-Policy` sind ungetestet** (#80 hatte genau diese Assertions verlangt). `includeSubDomains`
und der Geltungsbereich `/*` sind ebenfalls ungetestet, obwohl die Doku sie nennt. Der zweite Test
steht in `if (fs.existsSync('dist/_headers'))` und besteht ohne Build, ohne etwas zu prüfen; sein
Titel („serves the same headers") wird nicht eingelöst — es wird nie verglichen. Kein Test bindet die
Policy-Direktiven an die vom App genutzten Features; so kam `fullscreen=()` durch.

**#96 — die Doku der Änderung ist teils falsch, teils fehlend.** `docs/qa/qa-batch-79.md` nennt
`tests/securityHardening.test.ts` als Träger der neuen Fälle — dort gibt es keine Header-Assertions;
sie liegen in `tests/securityHeaders.test.ts`. Dieselbe Datei nennt „Netlify" und deckt nur
HSTS/XFO/`nosniff`; `Referrer-Policy`, `Permissions-Policy` und der `ws`-Bump (#85) sind nirgends
dokumentiert. `AT-F53` behauptet den Versand mit der Antwort, den der zitierte Test nicht prüft,
und ist die einzige deutsche Zeile einer englischen Tabelle. `CHANGELOG.md` hat unter
`[Unreleased] → Security` keinen Eintrag, `SECURITY.md` erwähnt HTTP-Header gar nicht. Der
QA-Index `docs/qa/README.md` fehlen `qa-reverify-034a59a.md`, `qa-batch-71.md` und
`qa-batch-79.md`. Der Kommentar auf #70, der die Umsetzung meldet, zitiert
`docs/qa/qa-reverify-e1b7f2b.md` und
`proof-artifacts/qa-reverify-e1b7f2b/` — beides existiert nicht auf `main`; #70 ist deshalb weiter
offen.

## Gegengeprüft und nicht gemeldet

- **„Produktions-CSP blockiert die Untertitel der Offline-Hilfe"** — mit dem Header-Satz von `/`
  auf `help.html` gemessen: 4 Verstöße gegen `media-src 'self'`. Gegen die **Live-URL** geprüft,
  zeigte sich eine pfadspezifische CSP: Hilfeseiten erhalten `media-src 'self' data:`. Live-Probe:
  0 Verstöße, alle 8 `data:text/vtt`-Tracks geladen (5–6 Cues je Film). **Simulationsartefakt,
  verworfen**, nicht gemeldet.
- **`fetch('/build-meta.json')` schlägt auf `help.html` fehl** — die Seite trägt ein eigenes
  Meta-CSP `default-src 'none'`; das ist gewollt („Seite ohne Script und ohne Request").
- **`X-Frame-Options: DENY` und `Referrer-Policy: no-referrer`** — keine `iframe`-Nutzung, kein
  `document.referrer`, externe Links tragen bereits `rel="noopener noreferrer"`. Kein Bruch.
- **`X-Content-Type-Options: nosniff`** — im *headers-file*-Modus wurde keine Ressource blockiert
  (0 `ERR_BLOCKED_BY_RESPONSE`), alle Medientypen werden korrekt ausgeliefert.
- **Templates-Auswahl nach „Clear all" auf dem Phone** (`36-privacy-cleared-390x844.png`) — die
  Vorgängerversion zeigt denselben Zustand; vorbestehend, nicht durch PR #91 verursacht.
- **Regenerierte Privacy-Screenshots** — `npm run proof:privacy` PASS; ein Lauf auf diesem
  Rechner erzeugt bei identischen Maßen 67–92 Bytes andere Dateien (Plattform-Jitter), die
  committeden Fassungen zeigen Build `f24df9d` und den erwarteten Inhalt.
- **Dark-Variante der Offline-Hilfe sieht aus wie Hell** — `help.html` und `hilfe.html` setzen
  ausdrücklich `color-scheme: light` und kennen keine `prefers-color-scheme`-Regel; die
  Dark-Läufe rendern byte-identisch zur Hell-Variante (gleicher SHA-256, Desktop und Phone).
  Gewollt für die eigenständige Seite, vor PR #91 so, kein Befund.
- **Kontrollläufe *nginx-live* und *none* sind byte-identisch** — der heute live gesendete
  Header-Satz ändert gegenüber „keine Header" nichts Sichtbares (beide 23/23 bestanden,
  Fullscreen `ok: true`). Der einzige sichtbare Unterschied über alle Läufe ist das
  abgedunkelte Fullscreen-Icon im *headers-file*-Modus.
- **SubQ Snap zum abgedunkelten Fullscreen-Icon** — unentschieden (0,49); deshalb durch die
  Pixel-Messung ersetzt. Die übrigen Snap-Urteile: Dark Mode konsistent (0,99), keine Überlappung
  oder Clipping (0,94), UI-Qualität „polished" (≈ 8/10).

## Issue-Abgleich

| Issue | Stand nach `e9749c7` |
|---|---|
| #79 | geschlossen; Header-Datei vorhanden, Versand aber nur über nginx (#93) |
| #80 | **teilweise**: Header in `_headers` eingetragen, keine Test-Assertions, nicht live, `fullscreen=()` mitgebracht → #93, #94, #95 |
| #85 | **behoben** (`ws` 8.23.4, `npm audit` 0 Befunde), noch offen — Schließen empfohlen |
| #92 | **Duplikat** von #80 (gleicher sec-key); Body nennt `strict-origin-when-cross-origin` und 4 Direktiven — stimmt nicht mit der committeden Datei überein; die zitierten GHSA-Advisories existieren nicht. Schließen, Werte **nicht** umsetzen |

## Nachweise

Bilder und Messwerte liegen unter `proof-artifacts/qa-reverify-e9749c7/`:

| Datei | Inhalt |
|---|---|
| `report.json` | 230 Checks: *headers-file* 184 (32 Fehlschläge, alle Fullscreen), *nginx-live* 23/0, *none* 23/0; je Lauf DOM-Messung und Fullscreen-Signale |
| `controls-zoom-headers-file.png`, `controls-zoom-nginx-live.png`, `controls-zoom.json` | 2×-Zoom des Control-Bars im A/B; Policy-Signale beider Modi |
| `nginx-live-desktop-1440x900-light-help-video-playing.png`, `none-desktop-1440x900-light-help-video-playing.png` | Kontrollläufe: Fullscreen-Button normal; beide Dateien byte-identisch (gleicher SHA-256) |
| `live-probe.json`, `live-help-tracks.png` | Live-Probe der Produktions-`help.html`: CSP-Varianten, 0 Verstöße, geladene Untertitel |
| `<viewport>-<schema>-editor.png` | Editor nach Texteingabe, hell/dunkel, Desktop/FHD/Tablet/Phone |
| `<viewport>-<schema>-help-videos.png`, `…-help-video-playing.png` | Help Center, Tab *Videos*, vor und nach dem Start des Films |
| `<viewport>-<schema>-offline-help.png` | Offline-Hilfe auf Desktop und Phone; die Dark-Variante ist byte-identisch zur Hell-Variante (siehe oben) |

Gates: `npm test` 126 Dateien / **1379 Tests grün, 0 übersprungen** (nach dem Build);
`npm run build` fehlerfrei (`dist/_headers` vorhanden); `npm audit` 0 Schwachstellen;
`npm run proof:privacy` PASS; `npm run docs:check-drift` PASS; `npm run hygiene` ohne Befunde.

## Hinweis für den Betrieb (kein Issue)

Die Produktion zeigt `build-meta.json` → `sha: 350a565` (2026-12-22) und liegt damit **17 Commits
hinter `main`** — einschließlich der Import-Härtungen `abc7854` (#5–#10) und `9122cff` (#69) sowie
der hier geprüften Änderung. Ein Deployment von `main` ist freigabepflichtig und wurde nicht
ausgelöst.
