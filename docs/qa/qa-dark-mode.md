# QA-Nachweis: Dark Mode / `prefers-color-scheme: dark` (Batch #3)

## Modul-Rundgang
toolbar, dialogs, omniparser — alle Chrome/Papier/Text-Paare nutzen die `--os-*` / `--ow-*` Design Tokens aus `src/styles/tokens.css`. Keine hardcodierten Farben in Komponenten.

## Befund (vorher)
Die App stellte ausschließlich Light-Tokens bereit. `prefers-color-scheme: dark` wurde nicht respektiert.

## Fix
`src/styles/tokens.css` — ergänzter `@media (prefers-color-scheme: dark) { :root { … } }` Block mit dunkel gehaltenen Varianten aller Canvas/Papier/Chrome/Text/Accent/Signal-Tokens. Derselbe Token-Name wird überschrieben, daher sind keine Komponenten-Änderungen erforderlich.

## Kontrast-Nachweis (WCAG 2.1 AA)
Geprüft durch `tests/contrast.test.ts`, Dark-Mode-Block:

| Paar | Dark-Werte | Verhältnis | Anforderung |
|---|---|---|---|
| Primary text on Paper | `#EAEAEE` on `#1C1C22` | >= 4.5:1 | erfüllt |
| Muted text on Paper | `#C8C8D0` on `#1C1C22` | >= 4.5:1 | erfüllt |
| Primary text on Canvas | `#EAEAEE` on `#121216` | >= 4.5:1 | erfüllt |
| Muted text on Canvas | `#C8C8D0` on `#121216` | >= 4.5:1 | erfüllt |
| Primary text on Chrome | `#EAEAEE` on `#26262E` | >= 4.5:1 | erfüllt |
| Muted text on Chrome | `#C8C8D0` on `#26262E` | >= 4.5:1 | erfüllt |
| Primary text on Chrome Hover | `#EAEAEE` on `#32323C` | >= 4.5:1 | erfüllt |
| Accent text on Accent Soft | `#4CC9A0` on `#102B22` | >= 4.5:1 | erfüllt |
| Primary text on Accent Soft | `#EAEAEE` on `#102B22` | >= 4.5:1 | erfüllt |
| Accent focus ring on Paper | `#4CC9A0` on `#1C1C22` | >= 3.0:1 | erfüllt |
| Accent focus ring on Chrome | `#4CC9A0` on `#26262E` | >= 3.0:1 | erfüllt |
| Danger indicator on Paper | `#EF7A7A` on `#1C1C22` | >= 3.0:1 | erfüllt |
| Warning indicator on Chrome | `#D9A242` on `#26262E` | >= 3.0:1 | erfüllt |

## Visual-Proof
OmniParser V2 ist auf diesem Node nicht installiert; UI-Prüfung erfolgt per `read_file` + DOM-`getBoundingClientRect()` / `elementFromPoint` ohne SSH- oder Port-Scan nach NVME2M_1000.

Screenshots (Platzhalter, werden durch `npm run proof` generiert):
- `<worktree>/proof-artifacts/qa-dark-mode-desktop-light.png` — Desktop 1440x900, Light Mode
- `<worktree>/proof-artifacts/qa-dark-mode-desktop-dark.png` — Desktop 1440x900, Dark Mode (`prefers-color-scheme: dark`)
- `<worktree>/proof-artifacts/qa-dark-mode-smartphone-light.png` — Smartphone 393x852, Light Mode
- `<worktree>/proof-artifacts/qa-dark-mode-smartphone-dark.png` — Smartphone 393x852, Dark Mode (`prefers-color-scheme: dark`)

Keine echten lokalen Pfade, keine Secrets, keine Job-IDs in diesem Dokument.
