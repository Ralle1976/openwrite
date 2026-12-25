# OpenWrite

**Fast, local-first document authoring with Markdown fluency, OOXML (`.docx`) and OpenDocument Text (`.odt`) round-trip, standalone HTML export, and deterministic paged print preview — zero cloud lock-in, zero telemetry.**

OpenWrite is built in a clean-room React, TypeScript, and TipTap (ProseMirror) architecture for writers and engineers who want calm editorial typography without heavy desktop suites or cloud-only note apps.

## Live Demo

**[openwrite.ralle1976.cloud](https://openwrite.ralle1976.cloud/)** — the production build of `main`, served as a fully static site. Everything runs in your browser: no account, no runtime network calls, no telemetry. Close the tab and nothing of the session remains unless you opted in to session keeping.

---

## Why OpenWrite vs. Alternatives?

| Capability | **OpenWrite (v0.6)** | **Microsoft Word** | **LibreOffice Writer** | **Craft Docs** | **Bare TipTap Starter** |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Local-First & 0 Telemetry** | **Yes (0 network calls)** | No (Cloud / Telemetry) | Yes (Desktop) | No (Cloud-first) | Host-dependent |
| **Footprint & Startup** | **≈ 1.27 MB bundle (≈ 243 KB gzip initial load)** | > 2 GB / Subscription | > 800 MB desktop | Cloud app / Subscription | Widget only |
| **OOXML (`.docx`) Import/Export** | **Yes (Client-side)** | Native | Yes | Limited export | No |
| **OpenDocument (`.odt`) Import/Export** | **Native (Client-side)** | Import/Export | Native | No | No |
| **Markdown (`.md`) Import/Export** | **Native + Round-trip** | Limited | Limited | Yes | Basic shortcuts |
| **Standalone HTML (`.html`)** | **Self-contained I/O** | Legacy HTML | Legacy HTML | No | No |
| **Deterministic Paged Preview** | **A4 / Letter + Tokens** | Yes | Yes | Limited | No |
| **Live Outline & Margin Notes** | **1-Click Scroll + Notes** | Heavy pane | Navigator | Yes | No |

---

## Key Features (v0.6)

- **Desktop Ribbon, Margin Ruler & Styles Gallery**: Tabbed Office-style Ribbon (`Home | Insert | Layout | Review | View`, plus contextual `Table Layout` inside tables), interactive centimeter horizontal margin ruler with draggable handles, visual Style gallery (`Normal`, `Title`, `Subtitle`, `H1`–`H3`, `Quote`, `Code Block`, `Clear Formatting`), and clean blank startup with a non-blocking quick-start strip.
- **Structured Rich-Text Editor & Footnotes**: Headings (`H1`–`H3`), bold, italic, underline, strikethrough, inline code, hyperlinks, bullet/ordered/task lists, blockquotes, code blocks, horizontal rules, tables, local image embed with **4-corner proportional resize handles** & alignment, automatic clickable **Table of Contents (`H1`–`H3`)**, structured **Footnotes & Endnotes**, and margin notes with `IndexedDB` persistence (automatic one-time migration from legacy `localStorage`, with `localStorage` as graceful fallback).
- **Sources Manager, Inline Citations & Live Bibliography**: Unified `References` sidebar (`Insert -> Sources & Notes`) to manage footnotes/endnotes and bibliographic sources (`author`, `title`, `year`, `citationKey`, `publisher`, `url`), insert `[key]` citation chips inline, embed a live updating Bibliography block, and export consistently to `.docx`, `.odt`, `.pdf`, `.html`, `.md`, and `.openwrite.json`.
- **Typography Bar**: font family, font size, text colour and highlight colour for the selected text; alignment (left, centre, right, justify) and line spacing for every paragraph and heading inside the selection. The bar reads the whole selection: a list — or the strip under a colour icon, drawn hatched — shows "Mixed" when the selection carries more than one font, size or colour, changing one property leaves every other property of every run untouched, and "Default" or the eraser next to a colour resets only that setting. It behaves like a toolbar should while you write: a list served with the keyboard keeps the focus so the arrow keys go on picking, a list opened with the pointer and every button hand the focus back to the document, the colour dialog colours the text live while it is open, and each control is offered only where it can show — inline code and code blocks keep their fixed font and colour, a code block or a selected divider has no layout. "Align left" on an unformatted paragraph writes nothing into the document and pushes no undo step, and the bar is not printed. A value the lists do not offer — a pasted 14.5 pt, an imported font — stays visible and selectable. Each list is as wide as its longest entry, so no value is cut short, and the bar wraps onto another row whenever the row is full — on a phone (three rows) as well as in a narrow desktop window — so that every control stays readable and reachable. Every value is checked against a fixed vocabulary (named font families, hex colours, 6–72 pt, 0.8–3 line height) before it enters the document, so an imported file cannot smuggle in CSS. The formatting is written to and read back from `.docx`, `.odt` and standalone HTML and travels in the JSON sidecar; Markdown has no font formatting and drops it.
- **Change Tracking, Review Cards (`ChangesRail`) & Clean Export**: the recording is switched on with the **TopBar (`Track`)**, **Review** ribbon tab, or `Ctrl+Shift+E`. While it is on, typed text is underlined with author/timestamp tooltips and deleted text stays struck through; **Review -> Review Cards** opens `ChangesRail` for per-card Jump / Accept / Reject / Accept All / Reject All (including header/footer band revisions). **Export -> Clean export (no review markup)** applies insertions and strips deletions/notes across `.docx`, `.odt`, `.html`, `.md`, `.pdf`, and Print. A recorded paragraph break survives `.docx`/`.odt` round-trips and keeps heading styles (`AT-E29`, `AT-E30`, `AT-E33`, `AT-E39`).
- **Live Spellcheck Statusbar, Quickfix & Proofing**: the status bar reports live issue counts (`Proofing: N (EN/DE)`) with a 1-click **Quickfix** pill and popover right above the status bar, while `F7` or the Review ribbon opens the full 3-tier proofing panel (browser dictionary with `lang`, curated EN/DE context rules `das`/`dass`, `seit`/`seid`, `its`/`it's`, `to`/`too`, lazy `nspell` dictionary tier with `"Did you mean"` chips, and personal JSON dictionary). Word lists (`en_US` BSD/MIT-style, `de_DE_frami` `GPL-2.0-only OR GPL-3.0-only`) are fetched at build time and served from the app origin (`AT-E42`).
- **Table AutoFormat, Shading, Borders & Column Widths**: a contextual **Table Layout** ribbon tab and floating table bar provide 1-click **Table AutoFormat** presets (`Classic Grid`, `Forest Accent`, `Zebra Slate`, `Minimalist`), row/column add/delete, merge/split, header row repeat, 12-colour shading gallery, border line/thickness/colour/padding controls, and proportional column width drag (`w:gridCol`, `table:table-column`, `<colgroup>`, PDF).
- **Find & Replace with Inline Highlight**: `Ctrl+F` / `Ctrl+H` with case-sensitivity toggle (`Aa`), live match counter, active-match ProseMirror highlight, next/previous navigation, and single/bulk replacement.
- **Live Outline & Document Metrics**: left outline rail (`H1`–`H3`) with click-to-scroll, toggleable from the top bar; bottom status bar with word, character, and paragraph counts, reading time, estimated page count, and zoom (`90%`–`125%`). The far-right version badge (`v<version> · <build>`) shows the exact build at a glance (tooltip: build date); it is baked in at build time and needs no network.
- **Command Palette (`Ctrl+K`)**: One keyboard surface for the global actions — import (`.docx`, `.odt`, `.md`, `.html`, `.json`), a mail merge source (`.csv`, `.json`), export (`.docx`, `.odt`, `.md`, standalone `.html`, `.openwrite.json`), print/PDF, Page Setup, navigation, undo/redo, and the common block and inline formatting commands. Type to filter, `ArrowDown`/`Enter` to run, `Esc` to dismiss.
- **Page Setup, Paged Preview & Print**: Configure paper size (`A4`, `A5`, `Letter`), orientation (`Portrait`, `Landscape`), margins (`Normal`, `Narrow`, `Wide`, or custom mm), and running headers/footers with tokens (`{title}`, `{page}`, `{total}`, `{size}`, `{date}`, `{author}`); `{author}` shows the author named in the panel of the recorded changes and nothing while none is named. In `Write` mode the header and footer are edited directly on the page: click a half of the band and it turns into an input bound to the raw template, so the tokens stay tokens — `Enter` saves, `Esc` discards, and an unchanged edit writes nothing. Switch between `Write` and `Paged Preview`, or print/save to PDF via `@media print`. The exported `.docx` and `.odt` carry the same head and foot: the page number, the page count and the author are live fields, so the file shows the page it is on instead of a frozen "Page 1 of 1", and the right half of a band sits at the right margin. The title page may carry a head and a foot of its own (*Different first page*) while every other page shows the running ones — the Word file writes `w:titlePg` with a band part for the first page, the OpenDocument file writes `style:header-first` on the master page, and both files hand the bands back on open. The even pages may carry a head and a foot of their own as well (*Different even pages* — Word's *different odd and even pages*) for a document printed on both sides of the sheet: the paged preview, the print output and the PDF show every even page its own bands and every odd page the running ones, a click on the head of an even page edits that band, the Word file writes the switch `w:evenAndOddHeaders` into `word/settings.xml` with a band part for the even pages, the OpenDocument file writes `style:header-left`/`style:footer-left`, and both files hand the bands back on open.
- **Mail Merge (Serienbrief)**: a letter to many recipients is written once with `{{field}}` placeholders and filled from a source. *Mail merge source…* stands in the Import menu and in the Command Palette; it loads a CSV file (RFC 4180, comma separated) or a JSON array of records, read in the browser — nothing leaves the machine, which the proof checks against a network ledger. The fields of the source stand as chips in the record navigator, and a click writes the placeholder at the caret as plain text. The navigator follows the find bar (*previous*, *next*, `Record x of y`, *close*): it walks the records as a projection that never touches the template — the Write sheet keeps its placeholders and an open header or footer is still edited as the template, while the paged preview and the counts of the status bar describe the record on show. A field no record fills renders empty and is named once before an export. *Export record* writes the filled copy of the record on show, *Export all* writes every record in sequence through the one export pipeline — `.docx`, `.odt`, PDF, standalone `.html` or `.md` — each file named after the document title and its record (`{title}-{record}.docx`). German and English, and on a phone the navigator stands above the page in three lines (`AT-F34`, `AT-U28`).
- **Manual Page Break (`Ctrl+Enter`)**: the toolbar button or the Command Palette does the same. The break is a block of the document — a dashed, selectable line labelled *Page break* / *Seitenumbruch* — and the text behind the caret starts on the next page. The paged preview and the print output start a real new page there and never print the marker as a line; `Backspace` on the selected marker (or its remove button) deletes it. The break round-trips through `.docx` (page-break run), `.odt` (`break-before` paragraph style) and standalone HTML; Markdown drops it. A break inside a list, a quote or a table cell is stored and exported, but the deterministic paginator does not split those blocks, and a break at the end of the document adds no blank page.
- **10 Word-Ready Templates & Examples**: `Blank Document`, `Business Letter (DIN 5008)`, `Invoice & Services`, `Consulting Proposal (Review Mode)`, `Executive Resume (CV)`, `Mail Merge + Sample CSV`, `Technical Handbook + TOC`, `Quarterly Project Report`, `Technical Specification (RFC)`, and `Meeting Minutes`.
- **Client-Side PDF, Combined Mail Merge PDF & DOCX ZIP**: Export genuine selectable-text PDFs with clickable `/URI` links, `/Outlines` bookmarks, internal TOC `/GoTo` `/Dest` links, footnotes, and bibliography. Mail Merge supports CSV, TSV/OpenGrid clipboard paste, JSON, built-in 4-record sample recipients, live preview, Combined PDF (`Sammel-PDF`), and DOCX ZIP export.
- **Statistics Drawer & `build-meta.json`**: Live word, character, selection-word, sentence, reading/speaking time, Amstad readability, and structure counts (`View -> Statistics` or status bar click), plus static `build-meta.json` emitted at build time.
- **German & English Interface (DE/EN)**: every chrome surface — top bar, formatting ribbon, typography bar, outline rail, margin notes, Page Setup, paged preview, template picker, command palette, find & replace, mail merge, status bar — is translated. A compact `DE | EN` switch in the top bar switches the language at runtime, the choice is remembered in `localStorage`, and `<html lang>` follows. The German Page Setup is named *Seitenlayout, Kopf- & Fußzeilen* and explains the `{title}` / `{page}` / `{total}` header and footer tokens inline, and names every placeholder a band knows beside the fields.
- **Onboarding Tour & Permanent Help**: a skippable three-step first-run tour (shown once per device) and a `?` button in the top bar that opens the help center — a quick start, every feature with its steps and its keys, the keyboard shortcuts and the walkthrough films with captions and chapters — and restarts the tour at any time. The same help lies beside the app as one offline page (`hilfe.html`, `help.html`) that opens from disk. *Print* is the last item of the `Export` menu, behind the file formats: nine buttons are the budget of the top bar, and it stays on one row at 1280 px.
- **Deployment Configuration Without Hardcoded Hosts**: the initial language (`VITE_DEFAULT_LOCALE`), the imprint (`VITE_LEGAL_IMPRINT_URL`), the privacy policy (`VITE_LEGAL_PRIVACY_URL`) and the suite hub (`VITE_HUB_URL`) come from build env vars only. An unset URL hides its link — no domain or IP is ever baked into the source tree.
- **100% Client-Side Interoperability**:
  - Import `.docx` (`mammoth`, with the typography of the file's named styles under its paragraphs), `.odt` (native ODF ZIP/XML parser), `.md` (`marked`), `.html`, and `.json` sidecars. A file of any other type — a legacy `.doc`, a spreadsheet, a PDF, an image — is turned away with the name of its type, and the open document stays as it is.
  - Export `.docx` (`docx`), `.odt` (native ODF ZIP/XML generator), `.md`, standalone `.html`, and `.json`.
- **Wave W4 Word Pro Parity**: 1–3 column page layouts, diagonal watermarks, page borders/tints (live across Write mode, Paged Preview, Print, PDF, `.docx`, and `.odt`), Format Painter, Subscript/Superscript, Change Case, reactive Formatting Marks (`¶`), Paragraph Spacing & Indents, `Ctrl+G` Go To page/heading navigation, offline Symbol Picker, local Document Comparison (with atomic tracked-change diff insertion), Table Sort & `ABOVE` formulas, and offline LaTeX Equations rendered locally as crisp raster blocks.

---

## Visual Proof

All screenshots below are generated deterministically by Playwright against the production build — `npm run proof` for the editor views, `npm run proof:version` and `npm run proof:i18n` for the badge and the language shots. The PNGs are committed so the gallery works in a fresh clone. The proofs are deterministic in content — every assertion runs on the same build and the same data — but the pixels of a re-run can drift with the fonts of the machine that rendered them, so a commit carries only the shots a change really touched. Each capture fast-forwards CSS transitions to their end state first, and the paged preview waits until the app's smooth scrolling has come to rest, so nothing that is still in motion can leak into the evidence:

| View | Artifact |
| :--- | :--- |
| **Desktop Editor + Outline + Find/Replace + Margin Notes** | `proof-artifacts/01-editor-outline-find.png` |
| **Clean-Room Template Picker Modal** | `proof-artifacts/02-template-picker-modal.png` |
| **Page Setup Modal (A4/Letter, Margins, Header/Footer Tokens)** | `proof-artifacts/03-page-setup-modal.png` |
| **Deterministic Paged Print Preview** | `proof-artifacts/04-paged-preview.png` |
| **Responsive Mobile Editor (390×844)** | `proof-artifacts/05-mobile-editor.png` |
| **Command Palette (`Ctrl+K`) filtered to export actions** | `proof-artifacts/06-command-palette.png` |
| **Typography bar with an applied font, size, colour, highlight, alignment and line spacing** | `proof-artifacts/09-typography-bar.png` |
| **Manual page break (`Ctrl+Enter`) with its selectable marker** | `proof-artifacts/10-page-break.png` |
| **Header edited directly on the page, with the token row open** | `proof-artifacts/11-header-footer-edit.png` |
| **Header editing and token row on a phone (390×844)** | `proof-artifacts/12-header-footer-mobile-390x844.png` |
| **Version badge at desktop width (1327×900)** | `proof-artifacts/07-version-badge-desktop.png` |
| **Version badge on mobile (390×844)** | `proof-artifacts/08-version-badge-mobile.png` |
| **German interface at 1327×900 — title never clipped by the action buttons** | `proof-artifacts/i18n-de-1327x900.png` |
| **German interface at 1280×800** | `proof-artifacts/i18n-de-1280x800.png` |
| **German interface on mobile (390×844)** | `proof-artifacts/i18n-de-390x844.png` |
| **English interface at 1327×900** | `proof-artifacts/i18n-en-1327x900.png` |
| **First-run tour (skippable, 3 steps)** | `proof-artifacts/i18n-de-tour.png` |
| **Export menu with every format behind one button (1280×800)** | `proof-artifacts/egm-export-menu-1280x800.png` |
| **Floating table context bar inside a table (1280×800)** | `proof-artifacts/egm-table-bar-1280x800.png` |
| **Cell shading gallery of the table bar (1280×800)** | `proof-artifacts/13-table-shading-gallery-1280x800.png` |
| **Cell border panel of the table bar (1280×800)** | `proof-artifacts/14-table-border-panel-1280x800.png` |
| **A column of a table dragged narrower by its border (1280×800)** | `proof-artifacts/19-table-column-width-1280x800.png` |
| **Tracked changes listed in the review panel (1280×800)** | `proof-artifacts/15-track-changes-1280x800.png` |
| **Proofing panel with a finding replaced (1280×800)** | `proof-artifacts/16-proofing-1280x800.png` |
| **Proofing panel on a phone (390×844)** | `proof-artifacts/17-proofing-mobile-390x844.png` |
| **Personal dictionary in the proofing panel (1280×800)** | `proof-artifacts/25-proofing-dictionary-1280x800.png` |
| **Changes panel on a phone (390×844)** | `proof-artifacts/18-track-changes-mobile-390x844.png` |
| **A paragraph break recorded as a change, struck through while pending (1280×800)** | `proof-artifacts/20-paragraph-mark-1280x800.png` |
| **Link editor panel under the ribbon button (1280×800)** | `proof-artifacts/egm-link-panel-1280x800.png` |
| **Margin notes as a modal overlay on a phone (390×844)** | `proof-artifacts/egm-mobile-drawer-390x844.png` |
| **Find & Replace fully visible on a phone (390×844)** | `proof-artifacts/egm-mobile-find-390x844.png` |
| **Page Setup with the even pages switched on and their head and foot named (1280×800)** | `proof-artifacts/24-page-setup-even-pages-1280x800.png` |
| **Even pages with a head of their own in the paged preview, odd pages with the running bands (1440×1400)** | `proof-artifacts/22-even-odd-bands-1440x1400.png` |
| **Head of an even page edited in the preview; the row of the band stays at the top of the work area (1440×900)** | `proof-artifacts/23-even-odd-bands-edit-1440x900.png` |
| **A Word file with named styles imported: a red heading of a German style, a centered purple quote, an accented run (1440×900)** | `proof-artifacts/25-style-import-editor-1440x900.png` |
| **Mail merge source modal: a CSV source read locally, its records and fields named (1280×800)** | `proof-artifacts/20-merge-source-modal-1280x800.png` |
| **Record navigator over the paged preview of a projected record (1280×800)** | `proof-artifacts/21-merge-preview-record-1280x800.png` |
| **Record navigator above the page on a phone (390×844)** | `proof-artifacts/22-merge-bar-mobile-390x844.png` |
| **Mail merge in German (1280×800)** | `proof-artifacts/23-merge-german-1280x800.png` |
| **Source modal on a phone (390×844)** | `proof-artifacts/27-merge-source-modal-390x844.png` |
| **Record navigator beside an open header on a phone (390×844)** | `proof-artifacts/42-merge-band-open-390x844.png` |
| **A5 page in the paged preview, a link in the text and a section heading in the outline (1440×900)** | `proof-artifacts/45-pdf-a5-preview-1440x900.png` |
| **Help center, quick start: the offline help before the online documentation (1440×900)** | `proof-artifacts/help-center/de-desktop-quickStart.png` |
| **Help center, Features: a feature unfolded, with its steps and its keys (1440×900)** | `proof-artifacts/help-center/de-desktop-features-open.png` |
| **Help center, Videos: four films resting on their posters, a button on each to start them (1440×900)** | `proof-artifacts/help-center/de-desktop-videos.png` |
| **Help center, Videos: a film playing with its captions, the chapters open under the next (1440×900)** | `proof-artifacts/help-center/de-desktop-videos-chapter.png` |
| **Help center on a phone (390×844), English: the tab strip stays while a tab scrolls** | `proof-artifacts/help-center/en-mobile-features-open.png` |
| **The offline help page (1440×900)** | `proof-artifacts/help-center/de-desktop-offline.png` |
| **The offline help page from disk: a film plays without a server (1440×900)** | `proof-artifacts/help-center/en-desktop-offline-from-disk.png` |

The assertions behind these shots are listed in [`docs/ACCEPTANCE_TESTS.md`](docs/ACCEPTANCE_TESTS.md).

---

## Quick Start

```bash
npm install
npm run dev
```

Requirements: Node.js `>= 20` (CI runs on Node `22`) and `npm`.

### Build Configuration

All deployment-specific values are read from Vite env vars — nothing is hardcoded:

| Variable | Effect |
| :--- | :--- |
| `VITE_DEFAULT_LOCALE` | `auto` (default, follows the browser language), `de` or `en` |
| `VITE_LEGAL_IMPRINT_URL` | Imprint link in the status bar; empty hides the link |
| `VITE_LEGAL_PRIVACY_URL` | Privacy-policy link in the status bar; empty hides the link |
| `VITE_HUB_URL` | Suite hub link in the status bar; empty hides the link |

```bash
VITE_DEFAULT_LOCALE=de VITE_LEGAL_IMPRINT_URL=/imprint.html npm run build
```

---

## Verification & Quality Gates

```bash
npx tsc --noEmit
npm test
npm run build
npm run proof:bundle
npm run proof
npm run proof:imports
npm run proof:sanitizer
npm run proof:break
npm run proof:band
npm run proof:session
npm run proof:privacy
npm run proof:veto
npm run proof:help
npm run proof:egm
npm run proof:version
npm run proof:i18n
npm run proof:office
npm run proof:changes
npm run proof:headingmark
npm run proof:finaltext
npm run proof:proofing
npm run proof:confusable
npm run proof:pagesetup
npm run proof:styles
npm run proof:evenodd
npm run proof:table
npm run proof:width
npm run proof:merge
npm run proof:mergesurface
npm run proof:mergeband
npm run proof:pdf
npm run hygiene
```

Or run the whole chain in one command and get a summary table with a non-zero exit code on failure:

```bash
npm run healthcheck              # CI-parity gates (no browser required)
npm run healthcheck -- --browser # additionally the Playwright proofs (needs Chrome/Edge)
```

- `npx tsc --noEmit`: Strict TypeScript check.
- `npm test`: Runs the Vitest unit test suite (`tests/`).
- `npm run build`: Builds the production bundle (`dist/`).
- `npm run proof:bundle`: Bundle budget gate — rebuilds and compares the gzip size of every chunk with `scripts/bundle-baseline.json`; a chunk or the whole bundle that grows more than 10 % over the recorded baseline fails the gate, and the heavy codecs have to stay chunks of their own.
- `npm run proof`: Runs the Playwright visual-proof harness against `vite preview` and writes screenshots to `proof-artifacts/`. It also asserts that the typography bar really changes the document: after picking a font, a size, a colour, a highlight, an alignment and a line spacing, the rendered text carries exactly those computed styles. It then drives the bar the way a user does across two words with different fonts — the bar reports "Mixed", changing the colour keeps both fonts, "Default" and the eraser reset only their setting, typed text takes the style at the caret, a pasted 14.5 pt stays visible —, checks that no list cuts an option short, and checks that every control of the bar lies inside a 390 px viewport and an 800 px viewport because the bar wraps. Last it checks how the bar behaves as a toolbar on a wide page: "Align left" on an unformatted paragraph writes nothing and pushes no undo step, the bar is not printed, the colour fields show a focus ring, a list served with the keyboard keeps the focus while one opened with the pointer hands it back, the colour dialog colours live and refocuses the document when it closes, a mixed colour is announced and drawn hatched, alignment and line spacing reach a heading and a paragraph in one selection, and the controls are disabled in inline code, in a code block and on a selected divider.
- `npm run proof:imports`: Replay-proof for the import guards — a sidecar with an unknown node type and one with a structural error the schema parse alone accepts (a paragraph inside a paragraph) must be rejected without touching the document, and a hostile margin-note id must be dropped without raising a selector error.
- `npm run proof:sanitizer`: Sanitizer proof — a corpus of hostile markup (`scripts/sanitizer-corpus.mjs`: SMIL elements that write a URL or an event handler onto their parent, `url()` and its relatives in a style attribute in every encoding, a quote inside an unquoted value, raw-text elements, comments that close early, adjacent URL paths) is sanitized and then opened in a real browser twice: written into a page without a Content-Security-Policy and imported into the built app. No vector may run script, request another origin or leave executable markup, the paragraph after every vector must survive, an unsanitized control must be caught, and legitimate markup must arrive unchanged.
- `npm run proof:break`: Page-break proof — `Ctrl+Enter` in front of a heading inserts exactly one visible marker with `role="separator"` and the language's label; the paged preview grows by exactly one page, the heading is the first content of the new page, and no marker appears inside a page card; inside a paragraph the block splits at the caret and one `Ctrl+Z` restores it; print goes through the same paginated stack and hides the write-mode sheet; the Command Palette offers and inserts the same break; the German interface labels it *Seitenumbruch*; `Backspace` on the selected marker removes it and drops the page.
- `npm run proof:band`: Header/footer proof — each at-rest half shows the resolved text and takes a click; the open band holds the raw templates of both halves, so the tokens stay tokens; the token row offers the six placeholders, a live preview and the return button; `Enter`, `Escape`, the button and a click into the document close the band and keep the text; a token lands at the caret and keeps the caret behind it; the band is edited on a page of the paged preview while every page follows; print hides the fields and the row and shows the finished band, and a print-media round trip that leaves the focus on the body still lets `Escape` close the band and hand the focus back to its half — alone, so a menu open beside the band keeps the next `Escape`; the Command Palette opens the header by name; a committed template survives a reload; and the row wraps inside a 390×844 viewport without horizontal overflow.
- `npm run proof:evenodd`: Even/odd bands proof — Page Setup switches the even pages on and names their head and their foot; the paged preview shows the running bands on the odd pages and the own head without a foot on an even page; a click on the head of an even page opens exactly that band (the row names it, the edit reaches every even page with its own page number and no odd page, and the row stays at the top of the work area while the second page passes under it), and a click on an odd page still opens the running head; the bands travel through the `.docx` and the `.odt` round trip and back into a reloaded session, and Page Setup shows the even pages as switched on afterwards; the group with the *Done* button lies inside the dialog at 1280×800. The bands section of `npm run proof:office` opens the exported Word and OpenDocument files in LibreOffice and checks that the head of the title page and the head of the even pages survive.
- `npm run proof:styles`: Named style import proof — a Word file is built around an export of the editor itself, carrying a German heading style with an outline level and a colour, a quote style of its own and a character style, and the import shows the file the way Word would: the German heading comes back a heading in the colour its style carries, the quote paragraph sits centered in the quote style's colour, the run under the character style keeps the accent, and a plain paragraph follows the file's default style without taking the quote's alignment. A paragraph that carries its outline level directly — no style that names one — comes back a heading too, while the quote keeps its quote; a paragraph that carries its own level next to a style that names another arrives as the heading of its own level, the way Word shows it.
- `npm run proof:pagesetup`: Page-setup import proof — an exported `.odt` comes back with its paper, its margins and its running header and footer, the page number of the footer still a live field; a Word file with a header of its own comes back with that header on the page; what a file carries that OpenWrite cannot show is named in a notice instead of being dropped in silence; and the status bar says that the page setup was taken over.
- `npm run proof:session`: Replay-proof for session persistence in six scenarios — the editor and the format toolbar are released only after the stored session is applied; the editor then holds the focus and starts at the beginning of the document, and a typed edit survives a full page reload; the undo history starts at the persisted document; a stored value the editor cannot read is announced by a notice that hands the stored session out as a download; editing stays locked when no recovery copy can be kept; and `Ctrl+S` in the loading window leaves the stored document untouched.
- `npm run proof:privacy`: Privacy opt-in proof — in a real browser a profile that was never asked keeps nothing: the switch stands off, a typed text writes no entry into the local storage or into IndexedDB, and a reload loses it; a session an earlier version left behind is swept when the app starts; switching the keeping on stores a typed text and survives a reload; and *Clear* asks in a modal of its own before it takes the document, the title, the margin notes, the page setup, the recorded changes and the words of the proofing out of the browser, and says so (`AT-P0`).
- `npm run proof:egm`: Proves the EGM rescue wave in a real browser against the production build: the top bar stays on one row at 1280x800 — in English and in German — and the title never overlaps the action buttons, the export menu lists every format and the print behind one button and gives the focus back to that button after a choice, the help dialog opens the keyboard shortcuts, the sheet fits the canvas when the outline rail and the margin notes rail are open at the same time, the margin notes are a modal overlay of at most 70 % of a phone screen that starts closed and can be dismissed again, the Find & Replace bar stays inside the viewport of a phone, the export menu lists every format behind one button, the floating table context bar appears inside a table, and the exported file is a real PDF — read back with an independent parser that follows the cross reference table and finds the A4 page box and the document text.
- `npm run proof:help`: Help center proof — on 1440x900 and on 390x844, in German and in English, against the production build: every tab of the help dialog opens without a console error and without a failed request, every text inside reaches 4.5:1, is 11 px or larger and is set in the font of the interface, nothing reaches past the dialog, on a phone every tab and the button that closes the dialog are targets of 44 px, the tab strip keeps its place while the reader switches and while a tab scrolls, the link to the offline help is in the dialog before the reader scrolls, and no backtick of the help registry reaches a tab. A film rests on its poster and nothing turns on it until the reader starts it; started, it plays as H.264 of 1280x800, as long as its storyboard says, with the captions of the page's language, and a chapter starts it at its step with the caption of that step alone on the film; the server answers all sixteen film files. The offline help page opens from the server and from disk, legible, in the font of the interface and without a backtick, and its film plays there — the proof reads its own screenshot back to see the picture of a film and not an empty box.
- `npm run proof:office`: Office round-trip proof — exports a document with a running head and foot, opens the result in LibreOffice and checks that the bands survived: the text, the live page number and page count, and the tab stop that carries the right half of a band to the margin. It needs a LibreOffice binary; without one it says so and is no failure, and `npm run healthcheck` reports it as `SKIP`.
- `npm run proof:table`: Table style proof — the shading gallery of the table bar opens inside the viewport, shows twelve colours and a way back to no background, marks the colour the cell carries, and a colour reaches the cell as an attribute and as the colour the page draws; the border panel writes the line, the thickness and the colour into the cell; and the shading and the border survive the export into Word (`w:fill`, `w:val="dashed"`) and into OpenDocument (`fo:background-color`, `fo:border`).
- `npm run proof:width`: Table column width proof — the handle of a column sits at the edge of its cell, a drag makes the column narrower, the editor writes the width into the table, and the exported Word and OpenDocument files keep the proportions of the columns (`w:gridCol`, `style:column-width`).
- `npm run proof:merge`: Mail merge proof — the merge opens from the Command Palette and the source modal rides the single-modal trap: the focus stays inside and closing hands it back; a CSV source is read locally, the field list inserts `{{field}}` at the caret as plain text, and the record navigator walks `Record x of y` while the paged preview and the metrics describe the projected record and the template keeps its placeholders; a field no record fills renders empty and is named once before an export; the export writes `{title}-{record}.docx` for one record and for the batch in sequence, and a network ledger proves that nothing leaves the machine — no call out of the page, no request beyond the app's own files (`AT-F34`).
- `npm run proof:mergesurface`: Mail merge surface proof — the source modal and the record navigator render at 390×844 and at 1280×800, in English and in German, without a horizontal overflow, a control outside the viewport or text cut off; the modal never covers more than 70 % of a phone however long the field list grows, with its last field still reachable; the navigator of a phone reads as three lines — the fields, the steps and the exports; and closing a surface hands the focus back to the control that opened it (`AT-U28`, `AT-U29`).
- `npm run proof:mergeband`: Mail merge beside an open band proof — at 1280×800 and at 390×844: while a record stands projected, an open header edits the template and not the projection (a merge chip writes its placeholder into the open half, and the half at rest shows the record again); the navigator hides no part of the header of the first page, and the navigator and the find bar never cover the tools of an open band — both stand under them, and a click on either leaves the band open; one `Escape` closes one surface — in the field of the find bar it closes the bar and leaves the band, with the focus fallen onto the body it closes the band and leaves the bar; `Escape` out of the band brings the focus back to its half and keeps the navigator; and without the navigator the bands show the template with its placeholders.
- `npm run proof:pdf`: PDF export proof — a link in the document is written into the exported file as a link annotation that carries its URI and lies inside the page, every heading gets one outline entry in document order with a destination, the A5 paper chosen in Page Setup reaches every page card of the paged preview and every page of the exported file as the page box, and the file downloads under the document's title (`AT-F32`, `AT-F33`).
- `npm run proof:changes`: Change-tracking proof — the recording of the changes can be switched on and off with the button of the toolbar; a typed text is underlined and marked as an insertion; a deleted text stays in the document and is struck through; the panel of the toolbar lists the open changes, shows their number on its button, accepts an insertion and rejects a deletion, and the text follows the decision; the change travels into the exported Word file with its author; and a text that is typed with the recording off is ordinary text.
- `npm run proof:headingmark`: Heading-mark proof — a heading whose break is a tracked change survives the Word import with the style it names: the panel lists the break like any other change, and accepting it folds the paragraph behind the heading into it — the heading keeps what it is.
- `npm run proof:finaltext`: Final-text proof — a break recorded as a tracked deletion no longer splits the printed page: the two paragraphs print as one, and the gone break leaves no pilcrow and no empty line behind.
- `npm run proof:proofing`: Proofing proof — the language of the check stands on the editor surface, so the browser dictionary checks the document in that language; the findings are marked and listed, a finding is replaced or ignored, and an ignored word and the words of the personal dictionary survive a reload; a misspelling of the dictionary carries the *Did you mean:* chips, one click replaces the word and keeps the focus in the panel, a curated finding carries neither chips nor caption, and the German interface captions the same chips *Meinten Sie:*; the panel with its chips fits a phone at 390×844 (`AT-U26`).
- `npm run proof:confusable`: Confusable-words proof — a word that is spelled correctly and wrong in its context (`its`/`it's`, `das`/`dass`) is marked and listed with a kind of its own, the correction replaces the word and leaves the rest of the sentence alone, the readings the rules must leave alone stay unmarked, and the finding never reaches an export.
- `npm run proof:veto`: Buyer-veto proof — asserts appearance and semantics on the rendered DOM: no clipped chrome text, no select that cuts an option short, accessible names on every control, the Command Palette ranks matching commands first, no placeholder text, the documented zoom range, no horizontal overflow, single-modal exclusivity, intact icons, a self-explaining empty notes rail, and real editor content.
- `npm run proof:i18n`: DE/EN proof — for every locale and viewport (`1327x900`, `1280x800`, `390x844`) it proves that the document title is never overlapped or clipped by the action buttons, that every select shows each of its options in full (the German "Standard" is longer than the English "Default"), that the language switch really switches, that the legal footer shows the local-first notice plus the injected links, and that the links disappear when the build injects no URL.
- `npm run proof:version`: Badge proof — the status-bar version chip shows the version and build that were injected at build time and wraps without overlapping its neighbours at desktop and mobile width.
- `npm run hygiene`: Runs `node scripts/zero-leak-guard.mjs --worktree --history` to verify zero secrets, absolute local paths, private IPs, or workspace artifacts. The hook scripts in `.githooks/` run the same guard on the stage and on commit messages; a clone activates them once with `git config core.hooksPath .githooks`; CI runs the guard as the first check of its `verify` job. A clone that was written before the hooks were pinned to LF keeps its CRLF copies until the files are checked out anew (`rm .githooks/* && git checkout -- .githooks`); `tests/gitHooks.test.ts` names that cause when it fails.
- `npm run healthcheck`: Runs the gates above in order and prints one summary table; exits `1` as soon as a gate fails.

---

## Documentation & Clean-Room Artifacts

- [CHANGELOG.md](CHANGELOG.md) — Release notes for every published version
- [RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) — Compact release-readiness checklist and go/no-go decision
- [SPEC_WALL.md](docs/SPEC_WALL.md) — Clean-room functional specification and non-goals
- [ACCEPTANCE_TESTS.md](docs/ACCEPTANCE_TESTS.md) — Deterministic acceptance criteria (`AT-F*`, `AT-E*`, `AT-U*`, `AT-H*`)
- [DESIGN.md](DESIGN.md) — Visual design tokens and layout rules
- [workbench-wireframe.html](docs/mockups/workbench-wireframe.html) — Standalone HTML workbench wireframe
- [ROADMAP.md](ROADMAP.md) — Planned milestones

---

## Contributing & Security

- See [CONTRIBUTING.md](CONTRIBUTING.md) for DCO sign-off (`git commit -s`), issue-first workflow (`1 Issue = 1 PR`), and test requirements.
- See [SECURITY.md](SECURITY.md) for private vulnerability reporting.

## License

MIT — see [LICENSE](LICENSE).
