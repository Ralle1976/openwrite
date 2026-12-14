# Release checklist — OpenWrite

Verification and release gate checklist for OpenWrite.

## 1. Automated Verification Gates

| Gate | Command | Purpose |
| :--- | :--- | :--- |
| Typecheck | `npx tsc --noEmit` | Strict TypeScript check across source and tests |
| Unit & DOM tests | `npm test` | Vitest suite including format round-trips & traceability |
| Production build | `npm run build` | Fetches pinned dictionaries and builds static `dist/` |
| Bundle budget | `npm run proof:bundle` | Ensures initial JS stays within recorded baseline |
| Zero-leak hygiene | `npm run hygiene` | Scans worktree, artifacts, and full Git history |
| Full healthcheck | `npm run healthcheck -- --browser` | Runs CI checks plus all Playwright browser proofs |

## 2. Pre-Tag Checks

- [ ] `git status` is clean and CI (`.github/workflows/ci.yml`) is green
- [ ] Local hooks are armed: `git config core.hooksPath .githooks`
- [ ] Every commit carries a DCO sign-off (`git commit -s`)
- [ ] `tests/acceptanceCoverage.test.ts` passes with 100% traceability against `docs/ACCEPTANCE_TESTS.md`

## 3. Privacy & Security Guarantees

- Zero external network requests during normal usage; all dictionaries and codecs load from same-origin assets.
- Zero persistent storage until the writer explicitly enables session keeping (`AT-P0`, verified via `npm run proof:privacy`).
- See [SECURITY.md](../SECURITY.md) for sanitizer bounds and threat model.
