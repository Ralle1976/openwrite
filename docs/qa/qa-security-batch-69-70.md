# QA-Nachweis: Security Batch #69 & #70 (Sidecar-URL-Hardening & Build-CSP)

Basis: OpenWrite v0.6.0. Behebt die Sicherheitsbefunde `#69` (`sec-key:xss:sidecar-url-scheme-bypass`)
und `#70` (`sec-key:csp:missing-base-uri-form-action`) im gemeinsamen Sicherheits-Slice.

## Behobene Befunde

| Issue | Schlüssel | Maßnahmen | Nachweis |
|---|---|---|---|
| #69 | `sec-key:xss:sidecar-url-scheme-bypass` | Zentrale AST-Bereinigung `sanitizeSidecarDoc` in `src/core/importGuards.ts` (auf Basis von `sanitizeHtmlUrl` und `isSafeSignaturePngDataUrl`) in `readSidecar` (`src/core/documentImport.ts`), `normalizeLibraryEntry` (`src/core/documentLibrary.ts`) und `parseSessionDocument` (`src/core/sessionHydration.ts`). TipTap `Link` via `createLinkExtension()` (`isAllowedUri` + `shouldAutoLink`), `ImageBlock` (`parseHTML`, `renderHTML`, `setImageBlock`), `ImageBlockView`, `PagedPreview` (`sanitizeImportedHtml`) sowie `renderBibliographyListHtml` (`normalizeSourceUrl`) durchgehend abgesichert. `tel:`-Parität in `sanitizeHtmlUrl` bei Link-URLs hergestellt. | `tests/securityHardening.test.ts`, `tests/qaBatch69to70.test.tsx`, `npm run proof:sanitizer` (`hostile.openwrite.json` in Write + Paged Preview) |
| #70 | `sec-key:csp:missing-base-uri-form-action` | Build-CSP-Meta-Tag in `vite.config.ts` um `base-uri 'none'; form-action 'none'; object-src 'none'` erweitert (`default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'`). Alle fünf In-App-`<form>`-Handler (`LibraryModal`, `SourceForm`, `FootnotesTab`, `CommentComposer`, `SignatureModal`) auf `e.preventDefault()` geprüft; `SECURITY.md` synchronisiert. | `tests/securityHardening.test.ts`, `dist/index.html`, `npm run proof:sanitizer` |

## Verifikation (geschlossener Loop)

1. **Unit- & Integrationstests (`npm test`):** 121 Testdateien, 1.297 Tests bestanden, 2 übersprungen (0 Fehler), inklusive negativer Regressionstests für `javascript:`, `vbscript:`, entity-kodierte/whitespace-obfuskierte URLs, `data:text/html` und `data:image/svg+xml` über Sidecar-Import (`.openwrite.json`, `.json`, `.owrite`), Library-Normalisierung & Bundle-Import, Session-Hydration, TipTap `Link`, `ImageBlock`, `ImageBlockView`, `PagedPreview` sowie Build-CSP.
2. **Produktionsbuild & Bundle-Budget (`npm run build`, `npm run proof:bundle`):** TypeScript (`tsc -b`) und Vite-Build fehlerfrei; `dist/index.html` enthält die gehärtete CSP-Richtlinie; Bundle-Gate bestanden (`720.383 B gz` innerhalb Limit `765.631 B gz`).
3. **Browser-Proofs (Headless Chromium mit `--mute-audio`):**
   - `npm run proof:sanitizer`: `63/63` Render-Vektoren inert; 4 Import-Dateien (`hostile.html`, `hostile.md`, `hostile.openwrite.json` in Write & Paged Preview, `legit.html`) sowie Live-CSP-Check bestanden.
   - `npm run proof:imports`, `npm run proof:privacy`, `npm run proof:library`: alle bestanden, 0 externe Netzwerkanfragen, 0 Console-/Page-/CSP-Fehler.
4. **Visuelle Prüfung (Desktop & Smartphone):** Gerenderte Ansichten im gebauten Stand (`1920×1080` Write & Paged Preview, `393×852` Smartphone Hoch, `852×393` Smartphone Quer) aus `<worktree>/dist/` geprüft: unsichere Links (`javascript:`, `vbscript:`, `&#106;avascript:`) auf inertes Textformat reduziert, unsichere Bilder (`data:image/svg+xml`, `javascript:`) entfernt, legitimer `https://`-Link und Raster-PNG unverändert sichtbar, `0 px` horizontaler Überlauf.
5. **Dokumentations- & Zero-Leak-Hygiene:** `npm run docs:check-drift` und `npm run hygiene` (`zero-leak-guard.mjs --worktree --history`) ohne Befunde bestanden.
