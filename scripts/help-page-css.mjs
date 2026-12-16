/**
 * scripts/help-page-css.mjs — the look of an offline help page
 *
 * The page carries its stylesheet inside, because a page that opens from a USB
 * stick cannot ask for a file. The values are the tokens of the app
 * (src/styles/tokens.css), written out: the page has no build step to read
 * them from.
 */

/** The stylesheet of the offline help pages, to go inside a <style> element. */
export const HELP_PAGE_CSS = `
  :root {
    --accent: #1f5e4b;
    --paper: #fff;
    --chrome: #f4f5f7;
    --border: #d5dbe4;
    --border-strong: #bcc5d3;
    --text: #1c1917;
    --muted: #525866;
    --accent-soft: #eaf3ef;
    --font-ui: system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    --font-mono: ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, monospace;
    color-scheme: light;
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    background: var(--chrome);
    color: var(--text);
    font: 16px/1.6 var(--font-ui);
    -webkit-text-size-adjust: 100%;
  }
  code, kbd { font-family: var(--font-mono); font-size: 0.9em; }
  code { background: var(--accent-soft); padding: 0.1em 0.35em; border-radius: 4px; }
  kbd {
    background: var(--paper);
    border: 1px solid var(--border-strong);
    border-bottom-width: 2px;
    border-radius: 4px;
    padding: 0.05em 0.4em;
    white-space: nowrap;
  }
  a { color: var(--accent); text-overflow: ellipsis; }
  :focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .vh {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }
  .skip { position: absolute; left: -999px; top: 0.5rem; background: var(--paper); padding: 0.5rem 1rem; z-index: 2; }
  .skip:focus { left: 0.5rem; }
  header.top { background: var(--paper); border-bottom: 1px solid var(--border); }
  .top-inner { max-width: 72rem; margin: 0 auto; padding: 1.25rem 1.25rem 1rem; }
  .top-inner h1 { margin: 0.25rem 0 0; font: 700 1.75rem/1.2 var(--font-ui); letter-spacing: -0.01em; }
  .brand { margin: 0; color: var(--muted); font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.12em; }
  .switch { display: flex; flex-wrap: wrap; gap: 0.5rem 1.25rem; margin: 0.75rem 0 0; font-size: 0.95rem; }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1.5rem;
    max-width: 72rem;
    margin: 0 auto;
    padding: 1.25rem 1.25rem 4rem;
    overflow-wrap: anywhere;
  }
  .toc { background: var(--paper); border: 1px solid var(--border); border-radius: 10px; padding: 1rem 1.25rem; }
  .toc h2 { margin: 0 0 0.5rem; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.1em; color: var(--muted); }
  .toc ol { margin: 0; padding-left: 1.25rem; }
  .toc li { margin: 0.2rem 0; }
  main { min-width: 0; }
  section, article { background: var(--paper); border: 1px solid var(--border); border-radius: 10px; padding: 1.25rem 1.5rem; margin-bottom: 1.25rem; }
  section > h2 { margin: 0 0 0.5rem; font-size: 1.35rem; line-height: 1.25; }
  section > h2, article > h3 { letter-spacing: -0.01em; }
  .intro { margin: 0 0 0.75rem; color: var(--muted); }
  .onpage { margin: 0 0 1rem; font-size: 0.92rem; }
  .onpage p { margin: 0 0 0.25rem; color: var(--muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.1em; }
  .onpage ul { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; margin: 0; padding: 0; list-style: none; }
  article { padding: 1.25rem 0 0.5rem; border: 0; border-top: 1px solid var(--border); border-radius: 0; margin: 0; }
  article > h3 { margin: 0 0 0.35rem; font-size: 1.12rem; line-height: 1.3; }
  article > :last-child { margin-bottom: 0.75rem; }
  .where { margin: 0 0 0.6rem; color: var(--muted); font-size: 0.95rem; }
  .where-label { color: var(--text); font-weight: 600; }
  .summary { margin: 0 0 0.6rem; }
  .steps { margin: 0 0 0.6rem; padding-left: 1.4rem; }
  .steps li { margin: 0.3rem 0; }
  .tip { margin: 0.75rem 0 0; padding: 0.6rem 0.9rem; background: var(--accent-soft); border-left: 3px solid var(--accent); border-radius: 0 6px 6px 0; }
  table { width: 100%; border-collapse: collapse; margin: 0.75rem 0 0; font-size: 0.95rem; }
  caption { text-align: left; }
  th, td { text-align: left; vertical-align: top; padding: 0.45rem 0.6rem; border-bottom: 1px solid var(--border); }
  thead th { color: var(--muted); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.08em; }
  tr.group th { background: var(--chrome); font-weight: 600; }
  td:first-child { width: 42%; }
  video { display: block; width: 100%; max-width: 40rem; height: auto; aspect-ratio: 16 / 10; background: var(--chrome); border: 1px solid var(--border); border-radius: 8px; margin: 0.75rem 0 0.5rem; }
  .film-meta { margin: 0; color: var(--muted); font-size: 0.92rem; }
  /* In full screen the black of the browser shows around a film, without a frame. */
  video:fullscreen { border: 0; border-radius: 0; background: transparent; }
  .film > h3 { margin: 0; }
  .film .chapters { margin: 0.75rem 0 0; font-size: 0.92rem; line-height: 1.4; font-weight: 600; }
  @media (min-width: 70rem) {
    .layout { grid-template-columns: 16rem minmax(0, 1fr); gap: 2rem; }
    .toc { position: sticky; top: 1.25rem; align-self: start; max-height: calc(100vh - 2.5rem); overflow-y: auto; }
  }
  @media (max-width: 30rem) {
    section { padding: 1rem; }
    .steps { padding-left: 1.2rem; }
    th, td { padding: 0.4rem 0.4rem; }
    /* The browser scales a caption with its film, and the film is small on a phone: the caption is 11 px. */
    video:not(:fullscreen)::cue { font-size: 11px; }
  }
  /* Full screen keeps the size the browser gives a caption, except on a phone held upright: the film stays as small, and the caption has the width of the screen to itself: 13 px. */
  @media (orientation: portrait) and (max-width: 30rem) {
    video:fullscreen::cue { font-size: 13px; }
  }
  @media (prefers-reduced-motion: reduce) {
    html { scroll-behavior: auto; }
  }
  @media print {
    body { background: var(--paper); }
    .skip, .toc, .switch, video { display: none; }
    .layout { display: block; padding: 0; }
    section, article { border: 0; padding: 0; }
    article { break-inside: avoid; }
    a { color: inherit; }
  }
`;
