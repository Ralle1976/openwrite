/**
 * scripts/help-title-card.mjs — the title card of a walkthrough film
 *
 * A film opens with a still that names what is shown: a card in the design of
 * the app, dressed in the tokens of src/styles/tokens.css, the one place they
 * are written. The card is German like the film; `viewport` is the film's, and
 * the card fills it to the pixel.
 */
import fs from 'node:fs';
import path from 'node:path';
import { walkthroughDuration } from '../src/core/helpContent.mjs';

/** The design tokens the title card dresses in, read from the one place they are written. */
export function designTokens() {
  const css = fs.readFileSync(path.resolve('src/styles/tokens.css'), 'utf8');
  const wanted = new Set([
    'os-paper',
    'os-border',
    'os-text',
    'os-text-muted',
    'os-accent',
    'os-font-ui',
    'os-font-serif',
  ]);
  return [...css.matchAll(/--(os-[\w-]+):\s*([^;]+);/g)]
    .filter(([, name]) => wanted.has(name))
    .map(([, name, value]) => `--${name}: ${value.trim()};`)
    .join('\n');
}

export function titleCardHtml(walkthrough, { locale, viewport }) {
  const steps = walkthrough.steps.length;
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<style>
:root {
${designTokens()}
}
html, body { width: ${viewport.width}px; height: ${viewport.height}px; margin: 0; }
body {
  display: flex;
  flex-direction: column;
  padding: 40px 72px 48px;
  background: var(--os-paper);
  color: var(--os-text);
  font-family: var(--os-font-ui);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--os-border);
  font-size: 13px;
  font-weight: 600;
}
.brand { display: inline-flex; align-items: center; gap: 7px; }
.mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 4px;
  background: var(--os-accent);
  color: #ffffff;
  font-family: var(--os-font-serif);
  font-size: 13px;
  font-weight: 700;
}
.kicker {
  color: var(--os-text-muted);
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
main { display: flex; flex: 1; flex-direction: column; justify-content: center; }
h1 {
  max-width: 960px;
  margin: 0 0 14px;
  font-family: var(--os-font-serif);
  font-size: 44px;
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.01em;
}
p {
  max-width: 760px;
  margin: 0;
  color: var(--os-text-muted);
  font-size: 19px;
  line-height: 1.5;
}
footer { color: var(--os-text-muted); font-size: 13px; }
</style>
</head>
<body>
<header>
  <span class="brand"><span class="mark">W</span>OpenWrite</span>
  <span class="kicker">Walkthrough</span>
</header>
<main>
  <h1>${walkthrough[locale].title}</h1>
  <p>${walkthrough[locale].summary}</p>
</main>
<footer>${steps} Schritte · ${walkthroughDuration(walkthrough)} Sekunden · Stummer Film mit Untertiteln</footer>
</body>
</html>
`;
}
