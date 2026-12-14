# Contributing to OpenWrite

Thank you for your interest in contributing. We keep this repository focused, verifiable, and free of unverified bloat.

## Ground Rules

1. **One Issue = One Focused PR:** Open or claim an issue before submitting non-trivial changes. Keep pull requests scoped to a single issue.
2. **DCO Sign-Off Required:** Sign every commit with `git commit -s` (Developer Certificate of Origin).
3. **Clean-Room Standard:** Never submit proprietary code, copied binaries, trademarks, or copyrighted third-party assets.
4. **Tests & Reproduction Required:** Include automated Vitest tests and reproducible verification steps for every fix or feature.
5. **Code Style:** Follow existing TypeScript strictness (`npx tsc --noEmit`), keep functions small and modular, and update `docs/` when behavior changes.
6. **Zero-Leak Hygiene Gate:** Run `node scripts/zero-leak-guard.mjs --worktree --history` locally before opening a PR. All CI checks must pass before review/merge.

## Local Verification Checklist

```bash
npx tsc --noEmit
npm test
npm run build
npm run hygiene
```
