/**
 * The bundle gate: the build keeps its measured baseline. The first run
 * records the gzip sizes of the built chunks into scripts/bundle-baseline.json;
 * every later run compares against it and fails when a chunk or the whole
 * bundle grows more than the allowed regression. A real regression is "+10 %
 * over the recorded baseline", not an invented absolute number.
 *
 * The chunk file names carry a content hash that changes on every build, so
 * the baseline keys on the stable part of the name. The two chunks called
 * "index" are told apart by dist/index.html: the entry is the one the page
 * references, the other is the lazily loaded nspell module.
 *
 * Usage:
 *   node scripts/bundle-baseline-proof.mjs --record    # write a new baseline
 *   node scripts/bundle-baseline-proof.mjs             # compare (budget: +10 %)
 *   node scripts/bundle-baseline-proof.mjs --budget 12 # compare with +12 %
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const distDir = path.join(root, 'dist');
const baselinePath = path.join(root, 'scripts', 'bundle-baseline.json');
const DEFAULT_BUDGET = 10;

function fail(message) {
  console.error(`BUNDLE GATE FAIL: ${message}`);
  process.exit(1);
}

/** The gzip size of a file on disk. */
function gzipSize(file) {
  return zlib.gzipSync(fs.readFileSync(file)).length;
}

/** Build first — the gate measures the current build, never a stale dist. */
function ensureBuild() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    console.log('No build found — building …');
  } else {
    console.log('Rebuilding so the gate never measures a stale dist …');
  }
  execSync('npx vite build', { cwd: root, stdio: 'inherit' });
}

const record = process.argv.includes('--record');
const budgetArg = process.argv.find((arg) => arg.startsWith('--budget'));
const budget = budgetArg ? Number(budgetArg.split('=')[1] ?? process.argv[process.argv.indexOf(budgetArg) + 1]) : DEFAULT_BUDGET;

ensureBuild();

const assetsDir = path.join(distDir, 'assets');
const files = fs.readdirSync(assetsDir).filter((name) => name.endsWith('.js')).sort();

if (files.length < 4) {
  fail(`only ${files.length} js chunks — the heavy codecs are not separate, the laziness is gone`);
}

const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
const entryFile = (indexHtml.match(/assets\/(index-[^"'\/]+\.js)/) || [])[1];
if (!entryFile) {
  fail('dist/index.html does not reference an index-*.js entry chunk');
}

// Rollup names a dynamic-import chunk after its module (docxCodec-*.js,
// odtCodec-*.js, exportPdf-*.js) with a content hash after the name that
// changes on every build. The gate keys the baseline on the stable part of
// the name. A chunk that a static import pulled into the entry no longer gets
// its own chunk — so the heavy names must keep showing up. The lazily loaded
// nspell module is proven through the entry budget instead: a static nspell
// or mammoth import would blow the entry size over its baseline.
function stableKey(file) {
  if (file === entryFile) return 'entry';
  const stable = file.replace(/-[A-Za-z0-9_-]{8}\.js$/, '');
  return stable === 'index' ? 'nspell' : stable;
}

const sizes = {};
for (const file of files) {
  const key = stableKey(file);
  sizes[key] = (sizes[key] ?? 0) + gzipSize(path.join(assetsDir, file));
}

const heavy = ['docxCodec', 'odtCodec', 'exportPdf'];
const missing = heavy.filter((name) => !files.some((file) => file.startsWith(name)));
if (missing.length > 0) {
  fail(`no chunk named after ${missing.join(', ')} — a heavy path is not lazily loaded anymore`);
}

if (record) {
  fs.writeFileSync(
    baselinePath,
    `${JSON.stringify({ budget, files: sizes }, null, 2)}\n`,
  );
  console.log(`Baseline recorded: ${files.length} chunks, ${Object.values(sizes).reduce((a, b) => a + b, 0)} bytes gzipped.`);
  console.log('A later run compares stable chunk names against it; a regression is +10 % over the recorded sizes.');
  process.exit(0);
}

const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
let failures = 0;
for (const [key, size] of Object.entries(sizes)) {
  const allowed = baseline.files[key];
  if (allowed === undefined) {
    console.log(`NEW    ${key} — ${(size / 1024).toFixed(1)} kB gz (not in baseline, counts against the total)`);
    continue;
  }
  const limit = Math.ceil(allowed * (1 + budget / 100));
  if (size > limit) {
    console.error(`OVER   ${key} — ${size} B gz, limit ${limit} B (+${budget}% of ${allowed})`);
    failures += 1;
  } else {
    console.log(`OK     ${key} — ${size} B gz, limit ${limit} B`);
  }
}
const total = Object.values(sizes).reduce((a, b) => a + b, 0);
const totalBaseline = Object.values(baseline.files).reduce((a, b) => a + b, 0);
const totalLimit = Math.ceil(totalBaseline * (1 + budget / 100));
if (total > totalLimit) {
  console.error(`OVER   total — ${total} B gz, limit ${totalLimit} B (+${budget}% of ${totalBaseline})`);
  failures += 1;
} else {
  console.log(`OK     total — ${total} B gz, limit ${totalLimit} B`);
}
if (failures > 0) fail(`${failures} chunk(s) over their baseline budget — rebuild with --record only after a justified change`);

console.log('BUNDLE GATE PASS');
