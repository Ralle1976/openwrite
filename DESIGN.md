# DESIGN.md — OpenWrite

## Aesthetic Direction
- **Domain & Visual Reference**: Desktop Word Processor & Editorial Workbench — inspired by Microsoft Word, LibreOffice Writer, and crisp `1px` structural hairline chrome.
- **Surface Mode**: Calm Neutral Desk (`#E8EBF0` workbench desk canvas, `#FFFFFF` crisp A4/Letter paper sheet with realistic paper shadow `0 1px 3px rgba(15,23,42,0.08), 0 8px 24px rgba(15,23,42,0.06)`, `#F4F5F7` application chrome/rail surface).

## Tokens
- **Canvas / Paper / Chrome**: `#E8EBF0` / `#FFFFFF` / `#F4F5F7`
- **Border (Hairline 1px)**: `#D5DBE4` (strong `#BCC5D3`; paper edge `#CBD5E1`)
- **Text Primary / Muted**: `#1C1917` / `#525866`
- **Single Domain Accent**: `#1F5E4B` (Deep Forest Ink; hover `#174839`; soft active tint `#EAF3EF`) — used ONLY for primary CTA, active mode/tab toggle, and focus rings.
- **Signals (Status Only)**: Success `#1F5E4B` | Warning `#A14908` | Danger `#B91C1C` | Info `#1D4ED8`

### Dark Mode (`prefers-color-scheme: dark`)
- **Canvas / Paper / Chrome**: `#121216` / `#1C1C22` / `#26262E`
- **Border (Hairline 1px)**: `#444450` (strong `#666672`)
- **Text Primary / Muted**: `#EAEAEE` / `#C8C8D0`
- **Single Domain Accent**: `#4CC9A0` (hover `#6EE2B7`; soft active tint `#102B22`)
- **Signals (Status Only)**: Success `#4CC9A0` | Warning `#D9A242` | Danger `#EF7A7A` | Info `#6FA3EF`
- Dark tokens live in `@media (prefers-color-scheme: dark) { :root { … } }` in `src/styles/tokens.css` and override the same `--os-*` / `--ow-*` names, so no component changes are required.

## Typography
- **Document Headings**: `'Georgia', 'Cambria', serif`, weight `600–700`, tracking `-0.02em`
- **UI Chrome**: `'Segoe UI', system-ui, -apple-system, sans-serif`, `12px–13px`, crisp weights `400/500/600`
- **Document Body**: `'Segoe UI', system-ui, sans-serif`, `15.5px`, line-height `1.65`
- **Data / Code / Metrics / Ruler**: `'Cascadia Code', 'Consolas', monospace`, `font-variant-numeric: tabular-nums`

## Layout & Elevation
- **Structure**:
  1. **Quick-Access Title Bar** (`min-height: 42px`): Outline toggle, Brand mark (`W`) + OpenWrite, Editable Document Title, `Write / Paged Preview` mode switch, `DE | EN` locale switch, Quick Undo/Redo, New, Import, Export, Quick Print, Help (`?`), Keep toggle, and Clear (`<= 9` action buttons).
  2. **Tabbed Desktop Ribbon** (`Home | Insert | Layout | Review | View`): Tab strip (`30px`) with status pills and collapse toggle + labeled Ribbon Groups separated by `1px` vertical dividers (`Clipboard`, `Font`, `Paragraph`, `Styles`, `Editing` on `Home`; `Pages`, `Tables`, `Media & Links`, `Header & Footer`, `Mail Merge` on `Insert`; `Page Setup`, `Margins & Size` on `Layout`; `Proofing`, `Comments`, `Track Changes` on `Review`; `Views`, `Panels`, `Zoom` on `View`).
  3. **Split Workbench**: `228px` collapsible left `Outline` pane + centered desk canvas (`#E8EBF0`) with **Horizontal Margin Ruler** (`22px`, shaded left/right margins + `cm` ticks) directly above the crisp white paper sheet + `268px` collapsible right `Margin Notes` pane.
  4. **Word-Style Status Bar** (`min-height: 30px`, wrapping): `Page X of Y`, Words, Chars, Paragraphs, Reading Time, Proofing status chip, `Local in browser` badge, transient status note, `Write / Paged Preview` switcher, Zoom controls (`90%–125%`), and Build Version badge.
- **Borders & Radii**: Crisp `1px solid` borders; `4px` on toolbar/ribbon buttons, `6px` on inputs/dialogs, `2px` on paper sheet.
- **Header & Footer Bands on the Page**: At rest the band is the resolved text; a pointer over it draws a `1px` hairline frame in `--ow-border-strong` with no fill and no size change; an open band draws a `1px` accent outline, its fields keep the band's own type size and take the primary text colour, and the document text is dimmed to `50%` without a transition. Fields, row, ruler, and dimming are never printed.
- **Motion**: `transition-colors duration-150` only; respects `prefers-reduced-motion`.

## Forbidden in This Repo
- Zero blue/purple/indigo gradients, zero ambient glow orbs, zero Sparkle-Hero + 3-card clones, zero `rounded-2xl` shadow mush, zero `transition-all`, zero blocking startup modals on initial document load.
