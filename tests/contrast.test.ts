import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS_PATH = path.resolve('src/styles/tokens.css');

function parseCssCustomProperties(css: string): Record<string, string> {
  const rootMatch = css.match(/:root\s*\{([\s\S]*?)\}/);
  if (!rootMatch) {
    throw new Error('Could not find :root block in src/styles/tokens.css');
  }
  const vars: Record<string, string> = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  for (const match of rootMatch[1].matchAll(re)) {
    vars[match[1].trim()] = match[2].trim();
  }
  return vars;
}

function parseDarkModeVars(css: string): Record<string, string> {
  const darkMatch = css.match(
    /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([\s\S]*?)\}\s*\}/,
  );
  if (!darkMatch) {
    throw new Error(
      'Could not find :root block inside @media (prefers-color-scheme: dark) in src/styles/tokens.css',
    );
  }
  const vars: Record<string, string> = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  for (const match of darkMatch[1].matchAll(re)) {
    vars[match[1].trim()] = match[2].trim();
  }
  return vars;
}

function resolveTokenColor(vars: Record<string, string>, name: string, depth = 0): string {
  if (depth > 8) {
    throw new Error(`Circular CSS variable reference for ${name}`);
  }
  const raw = vars[name];
  if (!raw) {
    throw new Error(`Missing CSS custom property ${name}`);
  }
  const varMatch = raw.match(/^var\((--[a-z0-9-]+)\)$/i);
  if (varMatch) {
    return resolveTokenColor(vars, varMatch[1], depth + 1);
  }
  return raw;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Expected 6-digit hex color, got "${hex}"`);
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Warm-Stone --os-* tokens & WCAG 2.1 contrast', () => {
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const vars = parseCssCustomProperties(css);

  it('defines semantic --os-* suite tokens with --os-accent: #1f5e4b and aliases --ow-*', () => {
    expect(vars['--os-accent']).toBe('#1f5e4b');
    const requiredOsTokens = [
      '--os-canvas',
      '--os-paper',
      '--os-chrome',
      '--os-chrome-hover',
      '--os-border',
      '--os-border-strong',
      '--os-text',
      '--os-text-muted',
      '--os-accent',
      '--os-accent-hover',
      '--os-accent-soft',
      '--os-warning',
      '--os-danger',
      '--os-info',
      '--os-font-ui',
      '--os-font-serif',
      '--os-font-mono',
    ];

    for (const token of requiredOsTokens) {
      expect(vars[token], `Missing ${token}`).toBeTruthy();
      const owToken = token.replace('--os-', '--ow-');
      expect(vars[owToken], `Expected ${owToken} to alias ${token}`).toBe(`var(${token})`);
    }
  });

  it('meets WCAG 2.1 AA (>= 4.5:1) for all normal text pairings across Paper, Chrome, Outline, Comments, and Command Palette', () => {
    const text = resolveTokenColor(vars, '--os-text');
    const textMuted = resolveTokenColor(vars, '--os-text-muted');
    const paper = resolveTokenColor(vars, '--os-paper');
    const canvas = resolveTokenColor(vars, '--os-canvas');
    const chrome = resolveTokenColor(vars, '--os-chrome');
    const chromeHover = resolveTokenColor(vars, '--os-chrome-hover');
    const accent = resolveTokenColor(vars, '--os-accent');
    const onAccent = resolveTokenColor(vars, '--os-on-accent');
    const accentHover = resolveTokenColor(vars, '--os-accent-hover');
    const accentSoft = resolveTokenColor(vars, '--os-accent-soft');
    const warning = resolveTokenColor(vars, '--os-warning');
    const danger = resolveTokenColor(vars, '--os-danger');
    const onDanger = resolveTokenColor(vars, '--os-on-danger');
    const info = resolveTokenColor(vars, '--os-info');

    const normalTextPairs: Array<{ label: string; fg: string; bg: string }> = [
      // Paper & Canvas
      { label: 'Primary text on Paper', fg: text, bg: paper },
      { label: 'Muted text on Paper', fg: textMuted, bg: paper },
      { label: 'Primary text on Canvas', fg: text, bg: canvas },
      { label: 'Muted text on Canvas', fg: textMuted, bg: canvas },
      // Chrome (TopBar, StatusBar, Outline Rail, Comments Rail, Modal Header/Footer)
      { label: 'Primary text on Chrome', fg: text, bg: chrome },
      { label: 'Muted text on Chrome', fg: textMuted, bg: chrome },
      { label: 'Primary text on Chrome Hover', fg: text, bg: chromeHover },
      // Accent / On-Accent buttons (TopBar primary, brand mark, badge, drag tip)
      { label: 'On-accent text on Accent', fg: onAccent, bg: accent },
      { label: 'White text on Accent Button', fg: '#ffffff', bg: accent },
      { label: 'White text on Accent Hover Button', fg: '#ffffff', bg: accentHover },
      { label: 'Accent text on Accent Soft (Outline & Palette active)', fg: accent, bg: accentSoft },
      { label: 'Primary text on Accent Soft', fg: text, bg: accentSoft },
      // On-danger buttons
      { label: 'On-danger text on Danger', fg: onDanger, bg: danger },
      // Semantic Status (Warning / Danger on Paper, Chrome, Danger subtle hover)
      { label: 'Danger text on Paper', fg: danger, bg: paper },
      { label: 'Danger text on Chrome', fg: danger, bg: chrome },
      { label: 'Danger text on Danger Subtle (#fef2f2)', fg: danger, bg: '#fef2f2' },
      { label: 'Warning text on Paper', fg: warning, bg: paper },
      { label: 'Warning text on Chrome', fg: warning, bg: chrome },
      { label: 'Confusable text on Paper', fg: info, bg: paper },
      { label: 'Confusable text on Chrome', fg: info, bg: chrome },
      // Blockquote surface (dark mode): muted text on chrome surface
      { label: 'Muted text on Chrome (blockquote surface)', fg: textMuted, bg: chrome },
    ];

    for (const pair of normalTextPairs) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      expect(
        ratio,
        `${pair.label} (${pair.fg} on ${pair.bg}) contrast ${ratio.toFixed(2)}:1 < 4.5:1`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('meets WCAG 2.1 AA (>= 3.0:1) for non-text UI elements and focus outlines', () => {
    const paper = resolveTokenColor(vars, '--os-paper');
    const chrome = resolveTokenColor(vars, '--os-chrome');
    const accent = resolveTokenColor(vars, '--os-accent');
    const danger = resolveTokenColor(vars, '--os-danger');
    const warning = resolveTokenColor(vars, '--os-warning');
    const info = resolveTokenColor(vars, '--os-info');

    const uiPairs: Array<{ label: string; fg: string; bg: string }> = [
      { label: 'Accent focus ring on Paper', fg: accent, bg: paper },
      { label: 'Accent focus ring on Chrome', fg: accent, bg: chrome },
      { label: 'Image selection outline (#ea580c) on Paper', fg: '#ea580c', bg: paper },
      { label: 'Danger indicator on Paper', fg: danger, bg: paper },
      { label: 'Warning indicator on Chrome', fg: warning, bg: chrome },
      { label: 'Confusable underline on Paper', fg: info, bg: paper },
    ];

    for (const pair of uiPairs) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      expect(
        ratio,
        `${pair.label} (${pair.fg} on ${pair.bg}) contrast ${ratio.toFixed(2)}:1 < 3.0:1`,
      ).toBeGreaterThanOrEqual(3.0);
    }
  });
});

describe('Dark-mode --os-* tokens & WCAG 2.1 contrast', () => {
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const vars = parseDarkModeVars(css);

  it('defines dark semantic --os-* suite tokens', () => {
    /* Farb-Tokens wechseln zwischen Light und Dark; Font-Tokens bleiben identisch
       und werden im :root Light-Block bereits abgedeckt. */
    const requiredOsTokens = [
      '--os-canvas',
      '--os-paper',
      '--os-chrome',
      '--os-chrome-hover',
      '--os-border',
      '--os-border-strong',
      '--os-text',
      '--os-text-muted',
      '--os-accent',
      '--os-accent-hover',
      '--os-accent-soft',
      '--os-warning',
      '--os-danger',
      '--os-info',
    ];

    for (const token of requiredOsTokens) {
      expect(vars[token], `Missing dark ${token}`).toBeTruthy();
    }
  });

  it('meets WCAG 2.1 AA (>= 4.5:1) for all normal text pairings in dark mode', () => {
    const text = resolveTokenColor(vars, '--os-text');
    const textMuted = resolveTokenColor(vars, '--os-text-muted');
    const paper = resolveTokenColor(vars, '--os-paper');
    const canvas = resolveTokenColor(vars, '--os-canvas');
    const chrome = resolveTokenColor(vars, '--os-chrome');
    const chromeHover = resolveTokenColor(vars, '--os-chrome-hover');
    const accent = resolveTokenColor(vars, '--os-accent');
    const onAccent = resolveTokenColor(vars, '--os-on-accent');
    const accentSoft = resolveTokenColor(vars, '--os-accent-soft');
    const warning = resolveTokenColor(vars, '--os-warning');
    const danger = resolveTokenColor(vars, '--os-danger');
    const onDanger = resolveTokenColor(vars, '--os-on-danger');
    const info = resolveTokenColor(vars, '--os-info');

    const normalTextPairs: Array<{ label: string; fg: string; bg: string }> = [
      // Paper & Canvas
      { label: 'Primary text on Paper', fg: text, bg: paper },
      { label: 'Muted text on Paper', fg: textMuted, bg: paper },
      { label: 'Primary text on Canvas', fg: text, bg: canvas },
      { label: 'Muted text on Canvas', fg: textMuted, bg: canvas },
      // Chrome (TopBar, StatusBar, Outline Rail, Comments Rail, Modal Header/Footer)
      { label: 'Primary text on Chrome', fg: text, bg: chrome },
      { label: 'Muted text on Chrome', fg: textMuted, bg: chrome },
      { label: 'Primary text on Chrome Hover', fg: text, bg: chromeHover },
      // Accent / On-Accent buttons (TopBar primary, brand mark, badge, drag tip)
      { label: 'On-accent text on Accent', fg: onAccent, bg: accent },
      { label: 'Accent text on Accent Soft', fg: accent, bg: accentSoft },
      { label: 'Primary text on Accent Soft', fg: text, bg: accentSoft },
      // On-danger buttons
      { label: 'On-danger text on Danger', fg: onDanger, bg: danger },
      // Semantic Status
      { label: 'Danger text on Paper', fg: danger, bg: paper },
      { label: 'Warning text on Paper', fg: warning, bg: paper },
      { label: 'Confusable text on Paper', fg: info, bg: paper },
      { label: 'Confusable text on Chrome', fg: info, bg: chrome },
      // Blockquote surface: muted text on chrome surface
      { label: 'Muted text on Chrome (blockquote surface)', fg: textMuted, bg: chrome },
    ];

    for (const pair of normalTextPairs) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      expect(
        ratio,
        `${pair.label} (${pair.fg} on ${pair.bg}) contrast ${ratio.toFixed(2)}:1 < 4.5:1`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('meets WCAG 2.1 AA (>= 3.0:1) for non-text UI elements and focus outlines in dark mode', () => {
    const paper = resolveTokenColor(vars, '--os-paper');
    const chrome = resolveTokenColor(vars, '--os-chrome');
    const accent = resolveTokenColor(vars, '--os-accent');
    const danger = resolveTokenColor(vars, '--os-danger');
    const warning = resolveTokenColor(vars, '--os-warning');
    const info = resolveTokenColor(vars, '--os-info');

    const uiPairs: Array<{ label: string; fg: string; bg: string }> = [
      { label: 'Accent focus ring on Paper', fg: accent, bg: paper },
      { label: 'Accent focus ring on Chrome', fg: accent, bg: chrome },
      { label: 'Danger indicator on Paper', fg: danger, bg: paper },
      { label: 'Warning indicator on Chrome', fg: warning, bg: chrome },
      { label: 'Confusable underline on Paper', fg: info, bg: paper },
    ];

    for (const pair of uiPairs) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      expect(
        ratio,
        `${pair.label} (${pair.fg} on ${pair.bg}) contrast ${ratio.toFixed(2)}:1 < 3.0:1`,
      ).toBeGreaterThanOrEqual(3.0);
    }
  });
});
