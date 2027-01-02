# Release checklist — OpenWrite

Verification and release gate checklist for OpenWrite.

## 1. Automated Verification Gates

| Gate | Command | Purpose |
| :--- | :--- | :--- |
| Typecheck | `npx tsc --noEmit` | Strict TypeScript check across source and tests |
| Unit & DOM tests | `npm test` | Vitest suite including format round-trips & traceability |
| Production build | `npm run build` | Fetches pinned dictionaries and builds static `dist/` |
| Bundle budget | `npm run proof:bundle` | Ensures initial JS stays within recorded baseline |
| Delivery headers | `npm run proof:headers` | Walks the built app under the headers of `deploy/nginx/` and `dist/_headers`: export, help films, full screen |
| Zero-leak hygiene | `npm run hygiene` | Scans worktree, artifacts, and full Git history |
| Full healthcheck | `npm run healthcheck -- --browser` | Runs CI checks plus all Playwright browser proofs |

## 2. Pre-Tag Checks

- [ ] `git status` is clean and CI (`.github/workflows/ci.yml`) is green
- [ ] Local hooks are armed: `git config core.hooksPath .githooks`
- [ ] Every commit carries a DCO sign-off (`git commit -s`)
- [ ] `tests/acceptanceCoverage.test.ts` passes with 100% traceability against `docs/ACCEPTANCE_TESTS.md`

## 3. Deployment Headers (nginx)

Production nginx is configured outside the repository and does not read `_headers`. When `deploy/nginx/` changes (values: [SECURITY.md](../SECURITY.md#http-security-headers)):

- [ ] In the nginx configuration directory, copy `csp-map.conf` to `conf.d/` and `security-headers.conf` to `snippets/openwrite/`
- [ ] Include the snippet in the `server` block (`openwrite.conf.example`) and in every `location` that has an `add_header` of its own
- [ ] Remove the header lines that the server block **and every `location`** set before (hashed assets usually have one for `Cache-Control`), so that no header is sent twice or lost
- [ ] `nginx -t`, then reload
- [ ] `node scripts/security-headers-proof.mjs --live https://openwrite.ralle1976.cloud` passes (it reads the pages, a hashed asset and a film)

## 4. Privacy & Security Guarantees

- Zero external network requests during normal usage; all dictionaries and codecs load from same-origin assets.
- Zero persistent storage until the writer explicitly enables session keeping (`AT-P0`, verified via `npm run proof:privacy`).
- See [SECURITY.md](../SECURITY.md) for sanitizer bounds and threat model.
