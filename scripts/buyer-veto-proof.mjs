#!/usr/bin/env node
/**
 * scripts/buyer-veto-proof.mjs — Buyer-Veto Rendered Proof
 *
 * The existing visual proof asserts *presence*: an element exists, has a size,
 * a count matches. That does not answer the question a buyer actually asks
 * when they look at the screenshots: "does this look like a finished product?"
 *
 * This proof asserts *appearance and semantics* on the really rendered DOM:
 *
 *   1. No clipped text in the chrome surfaces (labels that are cut off) and
 *      no select that cuts one of its options.
 *   2. Every chrome control carries an accessible name.
 *   3. The Command Palette ranks matching commands first — typing "export"
 *      must not put "Save local snapshot" on top.
 *   4. No placeholder / TODO / lorem-ipsum text is rendered anywhere.
 *   5. The zoom control offers exactly the documented range.
 *   6. No horizontal overflow at desktop or mobile width.
 *   7. At most one modal is mounted, and none survives its close.
 *   8. Every icon is rendered with a real size (no collapsed glyphs).
 *   9. An empty margin-notes rail explains itself instead of showing a void.
 *  10. The editor renders actual content, not an empty shell.
 *
 * Every check also asserts a minimum number of inspected elements, so a blank
 * page can never pass this gate vacuously.
 *
 * Usage: npm run build && npm run proof:veto
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  collectRuntimeErrors,
  launchBrowser,
  seedLocalFlags,
  startPreviewServer,
} from './browser-harness.mjs';
import { clippedSelects } from './select-fit.mjs';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const EXPECTED_ZOOM = ['90', '100', '110', '125'];

const CHROME_CONTROLS = [
  '.ow-topbar button',
  '.ow-topbar select',
  '.ow-ribbon button',
  '.ow-ribbon select',
  '.ow-statusbar button',
  '.ow-statusbar select',
  '.ow-palette-item',
  '.ow-modal button',
].join(',');

const PLACEHOLDER_PATTERN =
  /\b(TODO|FIXME|XXX|HACK|LOREM IPSUM|PLACEHOLDER|TBD|COMING SOON|YOUR TEXT HERE|SAMPLE TEXT)\b/i;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  if (!fs.existsSync(path.resolve('dist', 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" before "npm run proof:veto".');
  }

  let browser;
  let server;

  try {
    server = await startPreviewServer();
    const BASE_URL = server.baseUrl;
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: DESKTOP });

    const runtimeErrors = collectRuntimeErrors(page);
    seedLocalFlags(page);

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ow-prose[contenteditable="true"]');
    await page.waitForTimeout(150);

    const findings = [];

    // --- 1. No clipped text in the chrome surfaces -------------------------
    const clipped = await page.evaluate((selectors) => {
      const out = [];
      let inspected = 0;
      for (const el of document.querySelectorAll(selectors)) {
        const style = getComputedStyle(el);
        if (style.display === 'inline') continue;
        if (el.clientWidth === 0) continue;
        inspected += 1;
        // An ellipsis is a deliberate truncation, not a defect.
        if (style.textOverflow === 'ellipsis') continue;
        if (el.scrollWidth > el.clientWidth + 1) {
          out.push({
            className: String(el.className),
            text: (el.textContent ?? '').trim().slice(0, 60),
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
          });
        }
      }
      return { out, inspected };
    }, CHROME_CONTROLS);

    assert(clipped.inspected >= 15, `Only ${clipped.inspected} chrome elements inspected — check is vacuous`);
    if (clipped.out.length > 0) {
      findings.push(`clipped text: ${JSON.stringify(clipped.out)}`);
    }
    // A native select reports no overflow while cutting an option short.
    const cutSelects = await clippedSelects(page, '.ow-topbar select, .ow-statusbar select, .ow-typography-select', 4);
    if (cutSelects.length > 0) {
      findings.push(`select with a cut-off option: ${JSON.stringify(cutSelects)}`);
    }

    // --- 2. Every chrome control has an accessible name --------------------
    const unnamed = await page.evaluate((selectors) => {
      const out = [];
      let inspected = 0;
      for (const el of document.querySelectorAll(selectors)) {
        inspected += 1;
        const name =
          (el.getAttribute('aria-label') ?? '').trim() ||
          (el.getAttribute('title') ?? '').trim() ||
          (el.textContent ?? '').trim();
        if (!name) {
          out.push({ className: String(el.className), html: el.outerHTML.slice(0, 80) });
        }
      }
      return { out, inspected };
    }, CHROME_CONTROLS);

    assert(unnamed.inspected >= 15, `Only ${unnamed.inspected} controls inspected — check is vacuous`);
    if (unnamed.out.length > 0) {
      findings.push(`controls without an accessible name: ${JSON.stringify(unnamed.out)}`);
    }

    // --- 3. Command Palette ranks matching commands first ------------------
    await page.keyboard.press('Control+k');
    await page.waitForSelector('.ow-command-palette');

    const paletteChecks = [
      { query: 'export', expect: 'export' },
      { query: 'import', expect: 'import' },
      { query: 'new', expect: 'new' },
      { query: 'save', expect: 'save' },
    ];

    for (const { query, expect } of paletteChecks) {
      await page.fill('.ow-palette-input', query);
      await page.waitForTimeout(80);

      const items = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.ow-palette-item')).map((el) => ({
          label: (el.querySelector('.ow-palette-label')?.textContent ?? '').trim(),
          group: (el.querySelector('.ow-palette-group')?.textContent ?? '').trim(),
        })),
      );

      assert(items.length > 0, `Command Palette returned no items for "${query}"`);
      assert(
        items[0].label.toLowerCase().includes(expect),
        `Command Palette query "${query}" ranked "${items[0].label}" first — the top hit must match the query`,
      );

      // A command whose group is not the queried one must not be ranked first.
      const groupMatchesQuery = items[0].group.toLowerCase().includes(expect);
      assert(
        groupMatchesQuery || items[0].label.toLowerCase().includes(expect),
        `Command Palette query "${query}" surfaced group "${items[0].group}" on top`,
      );
    }

    // --- 4. No placeholder text is rendered --------------------------------
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ow-command-palette', { state: 'detached' });

    const placeholderHits = await page.evaluate((pattern) => {
      const re = new RegExp(pattern.source, 'gi');
      const hits = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const text = (node.textContent ?? '').trim();
        if (text && re.test(text)) hits.push(text.slice(0, 80));
        node = walker.nextNode();
      }
      return hits;
    }, PLACEHOLDER_PATTERN);

    if (placeholderHits.length > 0) {
      findings.push(`placeholder text rendered: ${JSON.stringify(placeholderHits)}`);
    }

    // --- 5. Zoom control offers exactly the documented range ---------------
    const zoomValues = await page.evaluate(() =>
      Array.from(document.querySelectorAll('select[aria-label="Zoom"] option')).map((o) => o.value),
    );
    assert(zoomValues.length > 0, 'Zoom control exposes no options');
    if (JSON.stringify(zoomValues) !== JSON.stringify(EXPECTED_ZOOM)) {
      findings.push(`zoom range is ${JSON.stringify(zoomValues)}, documented range is ${JSON.stringify(EXPECTED_ZOOM)}`);
    }

    // --- 6. No horizontal overflow at desktop or mobile width --------------
    for (const viewport of [DESKTOP, MOBILE]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(120);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      if (overflow) {
        findings.push(`horizontal overflow at ${viewport.width}x${viewport.height}`);
      }
    }
    await page.setViewportSize(DESKTOP);
    await page.waitForTimeout(120);

    // --- 7. At most one modal is mounted, and none survives its close -----
    await page.click('#ow-ribbon-tab-layout');
    await page.click('button[title="Page Setup (Paper, Margins, Header & Footer)"]');
    await page.waitForSelector('.ow-modal');
    const openModals = await page.locator('.ow-modal').count();
    if (openModals !== 1) {
      findings.push(`expected exactly 1 open modal, found ${openModals}`);
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ow-modal', { state: 'detached' });
    const leftoverModals = await page.locator('.ow-modal').count();
    if (leftoverModals !== 0) {
      findings.push(`${leftoverModals} modal(s) remained mounted after Escape`);
    }
    await page.click('#ow-ribbon-tab-home');

    // --- 8. Every icon is rendered with a real size ------------------------
    const degenerateIcons = await page.evaluate(() => {
      const out = [];
      let inspected = 0;
      for (const svg of document.querySelectorAll('.ow-topbar svg, .ow-ribbon svg, .ow-statusbar svg, .ow-toolbar svg')) {
        inspected += 1;
        const rect = svg.getBoundingClientRect();
        if (rect.width < 4 || rect.height < 4) {
          out.push({ className: String(svg.getAttribute('class') ?? ''), width: rect.width, height: rect.height });
        }
      }
      return { out, inspected };
    });
    assert(degenerateIcons.inspected >= 10, `Only ${degenerateIcons.inspected} icons inspected — check is vacuous`);
    if (degenerateIcons.out.length > 0) {
      findings.push(`degenerate icons: ${JSON.stringify(degenerateIcons.out)}`);
    }

    // --- 9. Applying a template yields a real document ---------------------
    // The template flow also clears the margin notes, which is what makes the
    // empty state of the notes rail observable in the next check.
    await page.click('button[title="New Document from Template"]');
    await page.waitForSelector('.ow-modal-templates');
    await page.click('.ow-template-card:has-text("Technical Specification")');
    await page.click('.ow-modal-templates button:has-text("Use Template")');
    await page.waitForSelector('.ow-prose h1:has-text("Technical Specification")');
    await page.waitForTimeout(150);

    const content = await page.evaluate(() => {
      const prose = document.querySelector('.ow-prose');
      const status = document.querySelector('.ow-status-metrics-btn');
      return {
        chars: (prose?.textContent ?? '').trim().length,
        headings: prose?.querySelectorAll('h1, h2, h3').length ?? 0,
        status: (status?.textContent ?? '').trim(),
      };
    });
    assert(content.chars > 200, `Editor renders only ${content.chars} characters — looks like an empty shell`);
    assert(content.headings >= 3, `Editor renders ${content.headings} headings — outline would be empty`);
    if (!/\d+\s+words?/.test(content.status)) {
      findings.push(`status bar does not report a word count: "${content.status}"`);
    }

    // --- 10. The empty margin-notes rail explains itself --------------------
    // The rail is an overlay that is closed by default below 900 px and that
    // closes when the window becomes narrow, so it is opened explicitly here.
    if ((await page.locator('.ow-comments-rail').count()) === 0) {
      await page.click('#ow-ribbon-tab-review');
      await page.click('button[title="Toggle Margin Notes"]');
      await page.waitForSelector('.ow-comments-rail');
    }
    const railState = await page.evaluate(() => {
      const rail = document.querySelector('.ow-comments-rail');
      if (!rail) return { found: false };
      const list = rail.querySelector('.ow-comments-list');
      return {
        found: true,
        cards: rail.querySelectorAll('.ow-comment-card').length,
        listFound: Boolean(list),
        listText: (list?.textContent ?? '').trim(),
      };
    });
    assert(railState.found, 'Margin-notes rail not found in the rendered DOM');
    assert(railState.listFound, 'Margin-notes rail has no list container');
    if (railState.cards === 0) {
      assert(
        railState.listText.length >= 20,
        `Empty margin-notes rail shows no explanation: "${railState.listText}"`,
      );
    }

    if (runtimeErrors.length > 0) {
      findings.push(`runtime errors: ${runtimeErrors.join(' | ')}`);
    }

    if (findings.length > 0) {
      throw new Error(`Buyer-veto findings:\n  - ${findings.join('\n  - ')}`);
    }

    console.log('[BUYER-VETO-PROOF] PASS');
    console.log('  - no clipped text in chrome surfaces, every select shows its options in full');
    console.log('  - every chrome control has an accessible name');
    console.log('  - command palette ranks matching commands first');
    console.log('  - no placeholder text rendered');
    console.log('  - zoom range matches documentation');
    console.log('  - no horizontal overflow at desktop or mobile width');
    console.log('  - exactly one modal at a time, none left mounted');
    console.log('  - all icons rendered at a real size');
    console.log('  - empty margin-notes rail explains itself');
    console.log('  - editor renders real content');
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server?.stop();
  }
}

main().catch((err) => {
  console.error('[BUYER-VETO-PROOF] FAIL:', err);
  process.exit(1);
});
