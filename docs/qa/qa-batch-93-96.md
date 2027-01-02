# QA-Nachweis: Batch #93–#96 — HTTP-Sicherheitsheader

Basis: OpenWrite v0.6.0, Merge-Commit `e9749c7` (PR #91). Audit dazu: `qa-reverify-e9749c7.md`.

## Gemeinsame Ursache

`public/_headers` galt als Auslieferungs-Konfiguration. Die Produktion läuft aber auf nginx, das die
Datei nicht liest. Deshalb blieben eine Änderung daran wirkungslos (#93), eine schädliche Direktive
unbemerkt (#94), der Test auf den Dateitext beschränkt (#95) und die Doku falsch (#96).

## Behobene Befunde

| Issue | Maßnahme | Nachweis |
|---|---|---|
| #93 | nginx-Konfiguration als Quelle der Wahrheit (`deploy/nginx/`); `_headers` spiegelt sie; Betriebsschritte in `docs/RELEASE_CHECKLIST.md`; Drift-Prüfung `--live` | `tests/securityHeaders.test.ts`, `scripts/security-headers-proof.mjs` |
| #94 | `fullscreen=()` entfernt; `localfonts` → `local-fonts`; `battery=()` entfernt (Chromium meldet „Unrecognized feature") | Browser-Lauf: Film in App und Offline-Hilfe geht in den Vollbildmodus |
| #95 | Alle Header mit vollem Wert und `/*`-Geltung geprüft; `dist/_headers` Byte für Byte verglichen, ohne Build sichtbar übersprungen; Direktiven gegen genutzte Features geprüft | 15 Fälle in `tests/securityHeaders.test.ts` |
| #96 | `qa-batch-79.md`, `AT-F53`, `CHANGELOG.md`, `SECURITY.md`, QA-Index korrigiert; Nachweise zu `e1b7f2b` und `e9749c7` aufgenommen | `docs/qa/`; `AT-F53` gegen `tests/acceptanceCoverage.test.ts` |

## Verifikation

1. **Reproduktion vor dem Fix:** Mit der Policy von `e9749c7` meldet Chromium
   `allowsFeature('fullscreen') === false` sowie `Unrecognized feature: 'battery'` und `'localfonts'`.
2. **Gegenprobe (Tests schlagen an):** `fullscreen=()`, `localfonts=()` und `clipboard-read=()` lassen
   den Unit-Test fehlschlagen. In `dist/_headers` lässt `fullscreen=()` den Browser-Proof mit 14 von
   74 Checks fehlschlagen, eine `media-src` ohne `data:` auf den Hilfeseiten mit 8 von 74.
3. **Geführter Workflow (`npm run proof:headers`, 74 Checks):** Desktop 1440×900 (EN) und Phone
   393×852 (DE), je unter den nginx-Headern und unter den Regeln von `dist/_headers`: Text tippen →
   PDF-Export (Desktop) → Help Center → Film mit Untertiteln → Vollbild → Offline-Hilfe → Vollbild;
   keine Konsolen- oder Policy-Fehler, kein horizontaler Überlauf, Einbetten in ein `iframe` abgewiesen.
4. **Echter Server:** Container `nginx:1.24` mit den Dateien aus `deploy/nginx/` und `dist/`:
   `nginx -t` erfolgreich, derselbe Workflow mit `--base` (37 Checks) und `--live` (13 Checks: vier Seiten, ein gehashtes Asset, ein Film) grün.
5. **Visuell:** `proof-artifacts/security-headers/` (Tab *Videos*, Desktop und Phone) gelesen; Filme
   spielen mit Untertiteln, kein Clipping. Keine UI-Änderung.

## Offen für den Betrieb

- **Produktion noch unverändert.** `--live https://openwrite.ralle1976.cloud` meldet vor dem
  Ausrollen auf allen sechs geprüften Antworten (vier Seiten, ein Asset, ein Film) nur eine Abweichung:
  die `Permissions-Policy` ohne `payment` und `local-fonts`. Assets haben dort eine eigene `location`.
  HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy` und beide CSP-Varianten stimmen mit dem Repo
  überein. Die Änderung am Server ist freigabepflichtig und wurde nicht vorgenommen.
- **Kein Netlify-/Cloudflare-Deployment bekannt.** `_headers` bleibt als getesteter Spiegel für
  solche Hosts erhalten.
- **Nicht gemergter Commit `9e96786` (#92)** hängt `Referrer-Policy: strict-origin-when-cross-origin`
  und eine zweite `Permissions-Policy` an `_headers` an. Nach diesem Batch nicht mergen: ein Host würde
  beide Werte verbinden, und der Unit-Test schlägt an. #92 ist ein Duplikat von #80.
