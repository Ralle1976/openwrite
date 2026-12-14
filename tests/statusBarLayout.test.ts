import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS_PATH = path.resolve('src/styles/statusbar.css');

function readRuleBody(selector: string): Record<string, string> {
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const match = css.match(new RegExp(`${selector}\\s*\\{([^}]*)\\}`));
  if (!match) {
    throw new Error(`Could not find the ${selector} rule in src/styles/statusbar.css`);
  }
  // Comments are legal inside a rule body; drop them before parsing so a
  // colon inside a comment is never read as a declaration separator.
  const body = match[1].replace(/\/\*[\s\S]*?\*\//g, '');
  const declarations: Record<string, string> = {};
  for (const declaration of body.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon === -1) continue;
    declarations[declaration.slice(0, colon).trim()] = declaration.slice(colon + 1).trim();
  }
  return declarations;
}

describe('status bar layout', () => {
  // A fixed height once clipped the legal links: with imprint/privacy/hub
  // injected, the middle group dropped "OpenWrite Suite" to a second line
  // that hung ~6px below the 30px bar at 1280-1440.
  it('grows with its content and wraps groups instead of clipping them', () => {
    const declarations = readRuleBody('\\.ow-statusbar');
    expect(declarations.height).toBeUndefined();
    expect(declarations['min-height']).toBe('30px');
    expect(declarations['flex-wrap']).toBe('wrap');
  });
});
