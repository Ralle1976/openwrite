/**
 * What the help center owes its stylesheets. The dialog once named classes
 * that no stylesheet held, and its tabs were the browser's own buttons; what
 * the styles then do to the page is measured by `npm run proof:help`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const COMPONENT_DIR = path.resolve('src/components/helpCenter');
const components = [
  path.resolve('src/components/HelpModal.tsx'),
  ...fs
    .readdirSync(COMPONENT_DIR)
    .filter((file) => file.endsWith('.tsx'))
    .map((file) => path.join(COMPONENT_DIR, file)),
];
const stylesheets = fs
  .readdirSync(path.resolve('src/styles'))
  .filter((file) => file.endsWith('.css'))
  .map((file) => fs.readFileSync(path.resolve('src/styles', file), 'utf8'))
  .join('\n');

/** The classes a component hands to the DOM: what its `className` attributes say, never an id. */
function classesOf(source: string): string[] {
  const values = source.matchAll(/[cC]lassName=(?:"([^"]*)"|\{`([^`]*)`\})/g);
  return [...values].flatMap(([, plain, template]) =>
    `${plain} ${template}`.match(/\bow-[a-z0-9-]+/g) ?? [],
  );
}

describe('help center styles', () => {
  it('gives every class the help center names a rule', () => {
    const used = new Set(
      components.flatMap((file) => classesOf(fs.readFileSync(file, 'utf8'))),
    );
    const missing = [...used].filter(
      (name) => !new RegExp(`\\.${name}(?![a-z0-9-])`).test(stylesheets),
    );
    expect(used.size).toBeGreaterThan(20);
    expect(missing).toEqual([]);
  });
});
