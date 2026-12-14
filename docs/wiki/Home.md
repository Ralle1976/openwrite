# OpenWrite Wiki

**Fast, local-first document authoring with Markdown fluency, `.docx`/`.odt` round-trip, standalone HTML export, and a deterministic paged print preview — zero cloud lock-in, zero telemetry.**

🌐 **Live demo: [openwrite.ralle1976.cloud](https://openwrite.ralle1976.cloud/)** — the production build of `main` as a fully static site. Everything runs in your browser; nothing leaves the machine.

---

## At a Glance

| Capability | What you get |
| :--- | :--- |
| **Local-first & private** | 100% client-side: no account, no runtime network calls, no telemetry. Starts cleanly on an empty sheet with opt-in keeping. |
| **Examples & templates** | Instant quick-start strip & 10-template gallery: DIN 5008 letterhead business letter, invoice, review-mode contract, executive CV, mail merge + sample CSV, technical handbook + TOC, report, RFC, minutes. |
| **Formats** | Import/export `.docx`, `.odt`, `.md`, standalone `.html`, client-side PDF, `.openwrite.json`/`.owrite` sidecar. Clean Export mode strips tracked deletions/notes. |
| **Typography** | Font, size, text & highlight colour, alignment, line spacing per selection — round-tripped through every format. |
| **Change tracking** | TopBar & Review toggle with author/timestamp tooltips, dedicated Review Cards sidebar (Accept / Reject / Accept All / Reject All), Clean Export toggle, and `.docx`/`.odt` round-trip. |
| **Table of Contents** | One-click `Insert -> Table of Contents` (H1–H3) with jump links and 2-pass computed page numbers in Write, Paged Preview, HTML, and clickable PDF `/GoTo` links. |
| **References, Citations & Bibliography** | Unified `References` rail for Footnotes/Endnotes and Bibliography Sources Manager, inline `[key]` citation chips, live Bibliography block, and full `.docx`/`.odt`/PDF/HTML/MD export parity. |
| **Proofing & Live Quickfix** | Live status bar counter + 1-click Quickfix pill & popover, browser dictionary + curated context rules (`das`/`dass`, `its`/`it's`, …), lazy `nspell` dictionary engine tier, and personal dictionary JSON. |
| **Mail merge** | Write once with `{{field}}` placeholders; load CSV, TSV/OpenGrid clipboard paste, JSON, or built-in sample recipients; browse `1 / N` live preview; export single files, Combined PDF (`Sammel-PDF`), or individual DOCX ZIP. |
| **Images & statistics** | Paste/drop/insert PNG/JPEG, drag 4 corner handles to resize proportionally, align Left/Center/Right/Inline, and inspect reading time, readability, selection words, and structure counts in the Statistics drawer. |
| **Page setup, ruler & PDF** | A4/A5/Letter portrait or landscape, interactive margin ruler, click/double-click header & footer with `{{page}}`/`{{pages}}`/`{{date}}`/`{title}`/`{author}`, different first/even pages, deterministic paged preview, selectable PDF export (`/Link`, `/Outlines`, `/Dest`). |
| **Comments** | Word/ODT comment threads round-trip; the comment rail lists them beside the text. |
| **Styles & tables** | Tabbed Word-style Ribbon with visual Style gallery (`Normal`, `Title`, `Subtitle`, `H1`–`H3`, `Quote`, `Code Block`, `Clear Formatting`), contextual Table Layout tab & context bar with 1-click **Table AutoFormat** presets (`Classic Grid`, `Forest Accent`, `Zebra Slate`, `Minimalist`), shading gallery, borders, merge/split, and column widths. |
| **DE/EN interface** | Every chrome surface translated; language switch in the top bar. |

---

## Screenshots

Generated deterministically by the Playwright proofs against the production build
(`npm run proof` and friends); the assertions live in
[docs/ACCEPTANCE_TESTS.md](../ACCEPTANCE_TESTS.md).

| View | Artifact |
| :--- | :--- |
| **Editor + outline + find & replace** | ![Editor](../../proof-artifacts/01-editor-outline-find.png) |
| **Template picker** | ![Templates](../../proof-artifacts/02-template-picker-modal.png) |
| **Page setup with header/footer tokens** | ![Page setup](../../proof-artifacts/03-page-setup-modal.png) |
| **Deterministic paged preview** | ![Paged preview](../../proof-artifacts/04-paged-preview.png) |
| **Typography bar in action** | ![Typography](../../proof-artifacts/09-typography-bar.png) |
| **Tracked changes panel** | ![Track changes](../../proof-artifacts/15-track-changes-1280x800.png) |
| **Proofing panel with a finding replaced** | ![Proofing](../../proof-artifacts/16-proofing-1280x800.png) |
| **Mobile editor (390×844)** | ![Mobile](../../proof-artifacts/05-mobile-editor.png) |
| **Wave 2: Sources Manager, Citations & Bibliography** | ![Wave 2 References](../../proof-artifacts/60-wave2-references-sources-1440x900.png) |
| **Wave 2: Paged Preview with Bibliography & Footnotes** | ![Wave 2 Paged Preview](../../proof-artifacts/61-wave2-paged-bibliography-footnotes-1440x900.png) |
| **Wave 2: Table AutoFormat (Forest Accent)** | ![Wave 2 Table AutoFormat](../../proof-artifacts/62-wave2-table-autoformat-1440x900.png) |
| **Wave 2: Live Spellcheck Statusbar + Quickfix** | ![Wave 2 Quickfix](../../proof-artifacts/63-wave2-statusbar-quickfix-1440x900.png) |
| **Wave 2: Mobile References Drawer (390×844)** | ![Wave 2 Mobile](../../proof-artifacts/64-wave2-mobile-references-390x844.png) |

---

## Quick Start

```bash
npm install
npm run dev
```

Requirements: Node.js >= 20 (CI runs on Node 22) and `npm`.

### Verification

```bash
npm run healthcheck              # CI-parity gates (no browser needed)
npm run healthcheck -- --browser # adds the Playwright proofs
npm run hygiene                  # zero-leak guard (worktree + history)
```

### Build Configuration

All deployment-specific values come from Vite env vars — nothing is hardcoded:

| Variable | Effect |
| :--- | :--- |
| `VITE_DEFAULT_LOCALE` | `auto` (default), `de` or `en` |
| `VITE_LEGAL_IMPRINT_URL` | Imprint link in the status bar; empty hides the link |
| `VITE_LEGAL_PRIVACY_URL` | Privacy-policy link in the status bar; empty hides the link |
| `VITE_HUB_URL` | Suite hub link in the status bar; empty hides the link |

```bash
VITE_DEFAULT_LOCALE=de npm run build
```

---

## Documentation Map

| Document | Content |
| :--- | :--- |
| [CHANGELOG.md](../../CHANGELOG.md) | Release notes per version |
| [Pro-Workflows.md](./Pro-Workflows.md) | Step-by-step guide: Templates, Track Changes, Mail Merge, TOC, Images & Stats |
| [docs/ACCEPTANCE_TESTS.md](../ACCEPTANCE_TESTS.md) | Deterministic acceptance criteria (`AT-*`) |
| [docs/SPEC_WALL.md](../SPEC_WALL.md) | Clean-room functional spec & non-goals |
| [docs/RELEASE_CHECKLIST.md](../RELEASE_CHECKLIST.md) | Release-readiness checklist & go/no-go |
| [DESIGN.md](../../DESIGN.md) | Visual design tokens and layout rules |
| [ROADMAP.md](../../ROADMAP.md) | Planned milestones |
| [CONTRIBUTING.md](../../CONTRIBUTING.md) | DCO sign-off, issue-first workflow, tests |
| [SECURITY.md](../../SECURITY.md) | Private vulnerability reporting |

---

## Development Notes

- **Source layout**: `src/core/` (document model, codecs, pagination, proofing engine), `src/components/` (React chrome), `src/hooks/` (view models), `scripts/` (proof harnesses & gates), `tests/` (Vitest unit suite).
- **The proofs are the verification**: unit tests cover the logic; the Playwright proof scripts (`npm run proof*`) prove the browser paths — export a file in the browser and read it back.
- **Zero-leak discipline**: `npm run hygiene` scans the worktree *and* the whole history for secrets, absolute machine paths, private IPs and AI/agent artifacts. Keep it green on every change.
- **Session privacy**: nothing is stored before the writer opts in; an old session is swept at startup unless the keeping switch is on (`AT-P0`, `npm run proof:privacy`).
