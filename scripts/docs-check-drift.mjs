#!/usr/bin/env node
/**
 * scripts/docs-check-drift.mjs — Auto-Drift-Prüfung für die Wiki-Dokumentation
 *
 * Prüft, dass alle Help-Features, Walkthroughs und Seiten auch als Wiki-Seiten
 * unter docs/wiki/ existieren und aktuell sind — und dass die Offline-Hilfeseiten
 * und die Walkthrough-Dateien (Poster, Film, beide Untertitelspuren) dem
 * Registry entsprechen.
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
import { HELP_PAGE_FILES, renderHelpPage } from './build-help-pages.mjs';
import { canProbe, checkWalkthroughFiles } from './help-proof-lib.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIKI_DIR = path.join(root, 'docs/wiki');
const FILM_DIR = path.join(root, 'public');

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
 * The offline help pages are written from the registry. One that is missing or
 * differs from what the registry builds today is a page behind the help center.
 */
function checkHelpPages() {
  const problems = [];

  for (const [locale, file] of Object.entries(HELP_PAGE_FILES)) {
    const filePath = path.join(root, file);
    if (!fs.existsSync(filePath) || fs.readFileSync(filePath, 'utf8') !== renderHelpPage(locale)) {
      problems.push(file);
    }
  }

  return problems;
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

  // 4. Check walkthrough files: poster, film and both caption tracks of every walkthrough
  console.log('\n4. Checking walkthrough files...');
  const filmProblems = HELP_WALKTHROUGHS.flatMap(
    (walkthrough) => checkWalkthroughFiles(walkthrough, FILM_DIR).problems,
  );
  if (filmProblems.length > 0) {
    for (const problem of filmProblems) console.error(`  ✗ ${problem}`);
    console.error('    (npm run generate:walkthroughs films them from the registry)');
    hasErrors = true;
  } else {
    console.log(`  ✓ Poster, film and both caption tracks of every walkthrough${canProbe() ? ', as the registry says' : ' (no ffprobe: the films were not looked into)'}`);
  }

  // 5. Check offline help pages against the registry
  console.log('\n5. Checking offline help pages...');
  const pageProblems = checkHelpPages();
  if (pageProblems.length > 0) {
    for (const file of pageProblems) console.error(`  ✗ MISSING OR OUT OF DATE: ${file}`);
    console.error('    (node scripts/build-help-pages.mjs writes them from the registry)');
    hasErrors = true;
  } else {
    console.log(`  ✓ ${Object.values(HELP_PAGE_FILES).join(', ')} match the help registry`);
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