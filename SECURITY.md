# Security Policy

## Threat Model & Architecture

OpenWrite is a **local-first, client-side document processor**. Documents never leave the browser unless the user explicitly exports or prints them locally:

- **Zero network runtime**: Opening, editing, spellchecking, paginating, and exporting `.docx`, `.odt`, `.pdf`, `.html`, `.md`, or `.openwrite.json` run entirely inside the browser tab with zero analytics, cloud sync, or third-party endpoints.
- **Session persistence & opt-in keeping**: By default, session data stays in volatile tab memory and is swept on load when persistence is off (`Keep` switch disabled). Enabling `Keep` persists to origin-local IndexedDB; `Clear` deletes stored session documents, titles, page setup, tracking logs, comments, and custom dictionary words immediately.
- **Delivery Headers**: Every response carries `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `Referrer-Policy: strict-origin-when-cross-origin` and a `Permissions-Policy` that switches camera, microphone, geolocation and payment off. The declaration lives in `public/_headers` and is copied into the build artifact unchanged; the editor uses none of the switched-off browser features.
- **Content Security Policy (CSP)**: Builds ship strict CSP directives (`default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'`) preventing remote script execution, `<base>` hijacking, native form exfiltration, or plugin embedding.
- **HTML / Markdown / Sidecar JSON Sanitization**: `src/core/htmlSanitizer.ts`, `src/core/htmlPolicy.ts`, and `src/core/importGuards.ts` strip `<script>`, inline event handlers, foreign `<svg>`/`<math>` subtrees, CSS `url()`/expression loaders, and unsafe URL schemes (decoded HTML entity / whitespace obfuscated `javascript:`, `vbscript:`, non-raster-image `data:`) across HTML, Markdown, `.openwrite.json`/`.json`/`.owrite` sidecars, local library entries, session hydration, editor extensions, and paged preview.
- **Archive & XML Zip-Bomb Guards**: `src/core/zipGuards.ts` enforces entry count caps, total uncompressed byte limits, and compression ratio guards on `.docx` and `.odt` imports before parsing XML.
- **Offline Dictionary Integrity**: Built-in `nspell` dictionaries (`en_US`, `de_DE_frami`) are fetched at build time from hash-pinned manifests and served strictly from the application's own origin.

## Supported Versions

Security fixes land on the `main` branch and in current releases.

## Reporting a Vulnerability

Please report security issues privately via **GitHub Security Advisories** for `Ralle1976/openwrite` instead of opening a public issue.

Include:
- Affected component and version or commit SHA
- Minimal reproduction steps (and sanitized sample payload if input-parsing related)
- Impact assessment

We will acknowledge receipt promptly, coordinate verification and remediation, and publish an advisory once a fix is landed.
