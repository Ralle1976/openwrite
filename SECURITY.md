# Security Policy

## Threat Model & Architecture

OpenWrite is a **local-first, client-side document processor**. Documents never leave the browser unless the user explicitly exports or prints them locally:

- **Zero network runtime**: Opening, editing, spellchecking, paginating, and exporting `.docx`, `.odt`, `.pdf`, `.html`, `.md`, or `.openwrite.json` run entirely inside the browser tab with zero analytics, cloud sync, or third-party endpoints.
- **Session persistence & opt-in keeping**: By default, session data stays in volatile tab memory and is swept on load when persistence is off (`Keep` switch disabled). Enabling `Keep` persists to origin-local IndexedDB; `Clear` deletes stored session documents, titles, page setup, tracking logs, comments, and custom dictionary words immediately.
- **Content Security Policy (CSP)**: Builds ship strict CSP directives (`default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'`) preventing remote script execution, `<base>` hijacking, native form exfiltration, or plugin embedding.
- **HTML / Markdown / Sidecar JSON Sanitization**: `src/core/htmlSanitizer.ts`, `src/core/htmlPolicy.ts`, and `src/core/importGuards.ts` strip `<script>`, inline event handlers, foreign `<svg>`/`<math>` subtrees, CSS `url()`/expression loaders, and unsafe URL schemes (decoded HTML entity / whitespace obfuscated `javascript:`, `vbscript:`, non-raster-image `data:`) across HTML, Markdown, `.openwrite.json`/`.json`/`.owrite` sidecars, local library entries, session hydration, editor extensions, and paged preview.
- **Archive & XML Zip-Bomb Guards**: `src/core/zipGuards.ts` enforces entry count caps, total uncompressed byte limits, and compression ratio guards on `.docx` and `.odt` imports before parsing XML.
- **Offline Dictionary Integrity**: Built-in `nspell` dictionaries (`en_US`, `de_DE_frami`) are fetched at build time from hash-pinned manifests and served strictly from the application's own origin.

## HTTP Security Headers

The build is static, so the server that delivers it sets the headers. The values live in the repository:

| Header | Value |
| :--- | :--- |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `no-referrer` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), local-fonts=()` |
| `Content-Security-Policy` | one for the app, one for `help.html` / `hilfe.html` (their captions are `data:` tracks) |

- **nginx** (the layer of `openwrite.ralle1976.cloud`): [`deploy/nginx/security-headers.conf`](deploy/nginx/security-headers.conf) and [`deploy/nginx/csp-map.conf`](deploy/nginx/csp-map.conf) are the source of truth. nginx does **not** read `_headers`, and a merge does not change the server: the operator copies the two files to it (see [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md)).
- **Hosts that read `_headers`** (Netlify, Cloudflare Pages): [`public/_headers`](public/_headers) mirrors the same values and is copied into `dist/`. It sets the CSP on the pages only (`/`, `index.html`, the help pages), while nginx sends it with every response.
- `tests/securityHeaders.test.ts` fails when the two disagree on a page or when the policy switches off a feature the app uses (`fullscreen`, clipboard); `npm run proof:headers` walks the built app under both header sets in a browser.

The CSP `<meta>` tag of the build (above) applies on every host on top of these headers.

## Supported Versions

Security fixes land on the `main` branch and in current releases.

## Reporting a Vulnerability

Please report security issues privately via **GitHub Security Advisories** for `Ralle1976/openwrite` instead of opening a public issue.

Include:
- Affected component and version or commit SHA
- Minimal reproduction steps (and sanitized sample payload if input-parsing related)
- Impact assessment

We will acknowledge receipt promptly, coordinate verification and remediation, and publish an advisory once a fix is landed.
