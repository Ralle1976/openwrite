import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const DOC_PATH = path.resolve('docs/ACCEPTANCE_TESTS.md');
const TESTS_DIR = path.resolve('tests');

interface AcceptanceRow {
  id: string;
  criterion: string;
  verification: string;
}

function parseAcceptanceRows(markdown: string): AcceptanceRow[] {
  const rows: AcceptanceRow[] = [];
  const lineRe = /^\|\s*\*\*(AT-[A-Z]+\d{2})\*\*\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|$/;
  for (const line of markdown.split(/\r?\n/)) {
    const match = line.match(lineRe);
    if (match) {
      rows.push({
        id: match[1],
        criterion: match[2],
        verification: match[3],
      });
    }
  }
  return rows;
}

describe('Acceptance Test Traceability (docs/ACCEPTANCE_TESTS.md)', () => {
  const markdown = fs.readFileSync(DOC_PATH, 'utf8');
  const rows = parseAcceptanceRows(markdown);

  it('defines unique, well-formed AT-<CAT><NN> rows across F, E, U, and H categories', () => {
    expect(rows.length).toBeGreaterThanOrEqual(15);

    const seen = new Set<string>();
    const categories = new Set<string>();
    for (const row of rows) {
      expect(seen.has(row.id), `Duplicate acceptance ID: ${row.id}`).toBe(false);
      seen.add(row.id);
      const cat = row.id.match(/^AT-([A-Z]+)/)?.[1];
      if (cat) categories.add(cat);
      expect(row.criterion.length).toBeGreaterThan(10);
      expect(row.verification.length).toBeGreaterThan(3);
    }

    expect([...categories].sort()).toEqual(['E', 'F', 'H', 'U']);
  });

  it('references existing test and script files on disk', () => {
    const referencedFiles = new Set<string>();
    const pathRe = /`((?:tests|scripts)\/[^`\s]+)`/g;

    for (const row of rows) {
      for (const match of row.verification.matchAll(pathRe)) {
        const rel = match[1];
        referencedFiles.add(rel);
        expect(
          fs.existsSync(path.resolve(rel)),
          `Referenced verification file missing for ${row.id}: ${rel}`,
        ).toBe(true);
      }
    }

    expect(referencedFiles.size).toBeGreaterThanOrEqual(12);
  });

  it('covers every test file in tests/ in docs/ACCEPTANCE_TESTS.md', () => {
    const testFiles = fs
      .readdirSync(TESTS_DIR)
      .filter((name) => name.endsWith('.test.ts'))
      .map((name) => `tests/${name}`);

    for (const rel of testFiles) {
      expect(
        markdown.includes(rel),
        `Test file ${rel} is not traced in docs/ACCEPTANCE_TESTS.md`,
      ).toBe(true);
    }
  });
});
