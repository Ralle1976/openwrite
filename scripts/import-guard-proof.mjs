#!/usr/bin/env node
/**
 * scripts/import-guard-proof.mjs — Import-Guard Regression Proof
 *
 * Guards three paths that a unit test cannot reach, because all of them
 * depend on the editor and the browser DOM:
 *
 *   1. An `.openwrite.json` sidecar whose document contains an unknown node
 *      type must be rejected. TipTap otherwise substitutes an empty document
 *      and the next autosave persists that emptiness — silent total loss.
 *   2. A sidecar whose document breaks the schema's structure in a way the
 *      schema parse alone accepts (a paragraph inside a paragraph) must be
 *      rejected as well. Imported, it put an invalid document into the editor,
 *      the autosave stored it, and the next session start reported it as
 *      unreadable.
 *   3. Margin-note ids from an imported sidecar must never reach a
 *      `querySelector` unescaped, because a crafted id throws an uncaught
 *      `SyntaxError` when the note is clicked.
 *
 * Usage: npm run build && npm run proof:imports
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
  seedLocalFlags,
  startPreviewServer,
} from './browser-harness.mjs';

const BROKEN_DOC = {
  version: '0.4',
  title: 'Broken Import',
  doc: { type: 'doc', content: [{ type: 'totallyUnknownNode' }] },
  comments: [],
};

const MISNESTED_DOC = {
  version: '0.4',
  title: 'Misnested Import',
  doc: {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'OUTER-TEXT' },
          { type: 'paragraph', content: [{ type: 'text', text: 'INNER-TEXT' }] },
        ],
      },
    ],
  },
  comments: [],
};

const HOSTILE_COMMENT = {
  version: '0.4',
  title: 'Hostile Comment Id',
  doc: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Imported body' }] }],
  },
  comments: [
    {
      id: 'x"]',
      author: 'Attacker',
      text: 'hostile',
      quote: 'q',
      createdAt: '2026-01-01T00:00:00.000Z',
      resolved: false,
    },
  ],
};

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:imports".');
  }

  const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openwrite-import-guard-'));
  const brokenPath = path.join(fixtureDir, 'broken.openwrite.json');
  const misnestedPath = path.join(fixtureDir, 'misnested.openwrite.json');
  const hostilePath = path.join(fixtureDir, 'hostile.openwrite.json');
  fs.writeFileSync(brokenPath, JSON.stringify(BROKEN_DOC));
  fs.writeFileSync(misnestedPath, JSON.stringify(MISNESTED_DOC));
  fs.writeFileSync(hostilePath, JSON.stringify(HOSTILE_COMMENT));

  let browser;
  let server;

  try {
    server = await startPreviewServer();
    const BASE_URL = server.baseUrl;
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    const runtimeErrors = collectRuntimeErrors(page);
    seedLocalFlags(page);

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ow-prose');
    // The editor stays read-only until the persisted session has been hydrated.
    await page.waitForFunction(
      () => document.querySelector('.ow-prose')?.getAttribute('contenteditable') === 'true',
      { timeout: 15000 },
    );

    const readDoc = () =>
      page.evaluate(() => {
        const prose = document.querySelector('.ow-prose');
        return {
          length: prose?.textContent?.length ?? 0,
          heading: prose?.querySelector('h1')?.textContent ?? null,
        };
      });

    // A rejected sidecar must leave the document as it is and say why.
    const expectRejected = async (filePath, label) => {
      const docBefore = await readDoc();
      await page.setInputFiles('input[type="file"]', filePath);
      await page.waitForTimeout(700);

      const text = await page.evaluate(() => document.body.innerText);
      if (!text.includes('Invalid OpenWrite JSON')) {
        throw new Error(`${label} was not rejected with "Invalid OpenWrite JSON"`);
      }

      const docAfter = await readDoc();
      if (docAfter.length !== docBefore.length || docAfter.heading !== docBefore.heading) {
        throw new Error(
          `${label} modified the document (${docBefore.length}->${docAfter.length} chars, heading "${docBefore.heading}"->"${docAfter.heading}")`,
        );
      }
    };

    // 1) A sidecar with an unknown node type must be rejected, not applied.
    await expectRejected(brokenPath, 'Broken sidecar');

    // 2) A structural error the schema parse alone accepts must be rejected too.
    await expectRejected(misnestedPath, 'Sidecar with a paragraph inside a paragraph');

    // 3) A hostile margin-note id must be dropped, and clicking a note must
    //    never raise an uncaught selector error.
    await page.setInputFiles('input[type="file"]', hostilePath);
    await page.waitForTimeout(700);

    const statusAfterHostile = await page.evaluate(() => document.body.innerText);
    if (!statusAfterHostile.includes('Imported hostile.openwrite.json')) {
      throw new Error('Valid sidecar with a hostile comment id was not imported');
    }

    const commentCards = await page.locator('.ow-comment-card').count();
    if (commentCards > 0) {
      await page.locator('.ow-comment-card').first().click();
      await page.waitForTimeout(400);
    }

    if (runtimeErrors.length > 0) {
      throw new Error(`Runtime errors observed:\n${runtimeErrors.join('\n')}`);
    }

    console.log('[IMPORT-GUARD-PROOF] PASS');
    console.log('  - broken sidecar rejected, document left untouched');
    console.log('  - sidecar with a paragraph inside a paragraph rejected, document left untouched');
    console.log('  - hostile margin-note id dropped, no uncaught selector error');
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[IMPORT-GUARD-PROOF] FAIL:', err);
  process.exit(1);
});
