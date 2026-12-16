#!/usr/bin/env node
/**
 * scripts/docs-check-drift.mjs — Auto-Drift-Prüfung für die Wiki-Dokumentation
 *
 * Prüft, dass alle Help-Features, Walkthroughs und Seiten auch als Wiki-Seiten
 * unter docs/wiki/ existieren und aktuell sind.
 *
 *   npm run docs:check-drift
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HELP_FEATURES,
  HELP_PAGES,
  HELP_WALKTHROUGHS,
  featuresOfPage,
} from '../src/core/helpContent.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIKI_DIR = path.join(root, 'docs/wiki');

/** Expected wiki files based on HELP_PAGES (without .md extension). */
const expectedWikiFiles = HELP_PAGES.map((p) => `${p.file}.md`);
/** Narrative pages that are hand-written. */
const narrativePages = ['Home.md', 'Pro-Workflows.md'];

/**
 * Check if a wiki file exists.
 */
function checkWikiFile(file) {
  const filePath = path.join(WIKI_DIR, file);
  return fs.existsSync(filePath);
}

/**
 * Check if a wiki file contains anchors for all features on that page.
 */
function checkFeatureAnchors(page) {
  const filePath = path.join(WIKI_DIR, `${page.file}.md`);
  if (!fs.existsSync(filePath)) return { missing: [], exists: false };

  const content = fs.readFileSync(filePath, 'utf8');
  const features = featuresOfPage(page.id);
  const missing = [];

  for (const feature of features) {
    const anchor = `#f-${feature.id}`;
    if (!content.includes(anchor)) {
      missing.push({ featureId: feature.id, anchor });
    }
  }

  return { missing, exists: true };
}

/**
 * Check if all walkthroughs have corresponding video files in public/help/videos/
 */
function checkWalkthroughFiles() {
  const videoDir = path.join(root, 'public/help/videos');
  const missing = [];

  for (const walkthrough of HELP_WALKTHROUGHS) {
    const files = [
      `${walkthrough.id}.mp4`,
      `${walkthrough.id}.png`,
      `${walkthrough.id}.vtt`,
    ];

    for (const file of files) {
      const filePath = path.join(videoDir, file);
      if (!fs.existsSync(filePath)) {
        missing.push({ walkthroughId: walkthrough.id, file });
      }
    }
  }

  return missing;
}

/**
 * Check if help center exports match the registry (build parity).
 */
function checkHelpPagesParity() {
  const publicDir = path.join(root, 'public');
  const missing = [];

  for (const [locale, file] of Object.entries({ de: 'hilfe.html', en: 'help.html' })) {
    const filePath = path.join(publicDir, file);
    if (!fs.existsSync(filePath)) {
      missing.push({ locale, file });
    }
  }

  return missing;
}

/**
 * Main drift check function.
 */
function main() {
  let hasErrors = false;
  let hasWarnings = false;

  console.log('[docs:check-drift] Starting drift check...\n');

  // 1. Check all expected wiki files exist
  console.log('1. Checking wiki page files...');
  for (const file of expectedWikiFiles) {
    if (!checkWikiFile(file)) {
      console.error(`  ✗ MISSING: ${file}`);
      hasErrors = true;
    } else {
      console.log(`  ✓ ${file}`);
    }
  }

  // 2. Check narrative pages
  console.log('\n2. Checking narrative pages...');
  for (const file of narrativePages) {
    if (!checkWikiFile(file)) {
      console.error(`  ✗ MISSING: ${file}`);
      hasErrors = true;
    } else {
      console.log(`  ✓ ${file}`);
    }
  }

  // 3. Check feature anchors in wiki pages
  console.log('\n3. Checking feature anchors in wiki pages...');
  for (const page of HELP_PAGES) {
    const result = checkFeatureAnchors(page);
    if (!result.exists) {
      console.error(`  ✗ Page file missing: ${page.file}.md`);
      hasErrors = true;
    } else if (result.missing.length > 0) {
      for (const m of result.missing) {
        console.error(`  ✗ MISSING ANCHOR in ${page.file}.md: ${m.anchor} (feature: ${m.featureId})`);
        hasErrors = true;
      }
    } else {
      console.log(`  ✓ ${page.file}.md - all ${featuresOfPage(page.id).length} feature anchors present`);
    }
  }

  // 4. Check walkthrough video files
  console.log('\n4. Checking walkthrough video files...');
  const missingVideos = checkWalkthroughFiles();
  if (missingVideos.length > 0) {
    console.log('  ⚠ Missing walkthrough video files (expected if no video generation available):');
    for (const m of missingVideos) {
      console.log(`    - ${m.walkthroughId}/${m.file}`);
    }
    hasWarnings = true;
  } else {
    console.log('  ✓ All walkthrough video files present');
  }

  // 5. Check help pages parity
  console.log('\n5. Checking offline help pages parity...');
  const missingHelpPages = checkHelpPagesParity();
  if (missingHelpPages.length > 0) {
    for (const m of missingHelpPages) {
      console.error(`  ✗ MISSING: public/${m.file} (${m.locale})`);
      hasErrors = true;
    }
  } else {
    console.log('  ✓ Both offline help pages present');
  }

  // 6. Check for extra wiki files not in registry
  console.log('\n6. Checking for unregistered wiki files...');
  const wikiFiles = fs.readdirSync(WIKI_DIR).filter((f) => f.endsWith('.md'));
  const registeredFiles = [...expectedWikiFiles, ...narrativePages];
  for (const file of wikiFiles) {
    if (!registeredFiles.includes(file)) {
      console.log(`  ⚠ UNREGISTERED: ${file} (not in HELP_PAGES or narrative pages)`);
      hasWarnings = true;
    }
  }

  console.log('\n' + '='.repeat(60));
  if (hasErrors) {
    console.error('❌ DRIFT CHECK FAILED — documentation is out of sync with registry');
    process.exit(1);
  } else if (hasWarnings) {
    console.warn('⚠ DRIFT CHECK PASSED WITH WARNINGS — see above');
    process.exit(0);
  } else {
    console.log('✅ DRIFT CHECK PASSED — all documentation in sync');
    process.exit(0);
  }
}

main();