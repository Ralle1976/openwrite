#!/usr/bin/env node
/**
 * scripts/healthcheck.mjs — Release-Readiness Healthcheck
 *
 * Runs the full quality-gate chain in a fixed order and prints one summary
 * table. Exit code 0 = every executed gate is green, 1 = at least one failed.
 *
 *   node scripts/healthcheck.mjs              # CI-parity gates, no browser required
 *   node scripts/healthcheck.mjs --browser    # additionally runs the Playwright proofs
 *
 * The browser proofs need a locally installed Chrome or Edge, which is why
 * they are opt-in here; CI runs them in a separate job with a bundled Chromium.
 *
 * A gate that could not run is reported as `SKIP`, not as `PASS`: the office
 * round-trip proof needs a LibreOffice binary, and a machine without one must
 * not look like a machine on which the proof passed.
 */
import { spawnSync } from 'node:child_process';
import { formatSummary, gateStatus } from './gateReport.mjs';

const GATES = [
  { id: 'typecheck', label: 'TypeScript strict check', cmd: 'npx tsc --noEmit', needsBrowser: false },
  // The build runs before the tests, as in CI: they compare dist/ with public/.
  { id: 'build', label: 'Production build', cmd: 'npm run build', needsBrowser: false },
  { id: 'tests', label: 'Vitest unit suite', cmd: 'npm test', needsBrowser: false },
  { id: 'proof:bundle', label: 'Bundle budget gate', cmd: 'npm run proof:bundle', needsBrowser: false },
  { id: 'proof', label: 'Visual proof', cmd: 'npm run proof', needsBrowser: true },
  { id: 'proof:imports', label: 'Import-guard replay proof', cmd: 'npm run proof:imports', needsBrowser: true },
  { id: 'proof:headers', label: 'Delivery security header proof', cmd: 'npm run proof:headers', needsBrowser: true },
  { id: 'proof:sanitizer', label: 'HTML sanitizer proof', cmd: 'npm run proof:sanitizer', needsBrowser: true },
  { id: 'proof:break', label: 'Page-break replay proof', cmd: 'npm run proof:break', needsBrowser: true },
  { id: 'proof:band', label: 'Header/footer on-page edit proof', cmd: 'npm run proof:band', needsBrowser: true },
  { id: 'proof:session', label: 'Session-persistence replay proof', cmd: 'npm run proof:session', needsBrowser: true },
  { id: 'proof:privacy', label: 'Privacy opt-in proof', cmd: 'npm run proof:privacy', needsBrowser: true },
  { id: 'proof:veto', label: 'Buyer-veto appearance proof', cmd: 'npm run proof:veto', needsBrowser: true },
  { id: 'proof:egm', label: 'EGM rescue-wave proof', cmd: 'npm run proof:egm', needsBrowser: true },
  { id: 'proof:version', label: 'Version-badge proof', cmd: 'npm run proof:version', needsBrowser: true },
  { id: 'proof:i18n', label: 'DE/EN + top-bar clipping proof', cmd: 'npm run proof:i18n', needsBrowser: true },
  {
    id: 'proof:office',
    label: 'Office round-trip proof (LibreOffice)',
    cmd: 'npm run proof:office -- --require',
    needsBrowser: false,
    skipExit: 3,
  },
  { id: 'proof:changes', label: 'Tracked-changes replay proof', cmd: 'npm run proof:changes', needsBrowser: true },
  { id: 'proof:headingmark', label: 'Heading-mark proof', cmd: 'npm run proof:headingmark', needsBrowser: true },
  { id: 'proof:finaltext', label: 'Final-text proof', cmd: 'npm run proof:finaltext', needsBrowser: true },
  { id: 'proof:proofing', label: 'Proofing replay proof', cmd: 'npm run proof:proofing', needsBrowser: true },
  { id: 'proof:confusable', label: 'Confusable-words proof', cmd: 'npm run proof:confusable', needsBrowser: true },
  { id: 'proof:pagesetup', label: 'Page-setup import replay proof', cmd: 'npm run proof:pagesetup', needsBrowser: true },
  { id: 'proof:styles', label: 'Word style import proof', cmd: 'npm run proof:styles', needsBrowser: true },
  { id: 'proof:evenodd', label: 'Even/odd page bands proof', cmd: 'npm run proof:evenodd', needsBrowser: true },
  { id: 'proof:table', label: 'Table cell style proof', cmd: 'npm run proof:table', needsBrowser: true },
  { id: 'proof:width', label: 'Table column width proof', cmd: 'npm run proof:width', needsBrowser: true },
  { id: 'proof:merge', label: 'Mail merge replay proof', cmd: 'npm run proof:merge', needsBrowser: true },
  { id: 'proof:mergesurface', label: 'Mail merge surface proof (DE/EN, phone)', cmd: 'npm run proof:mergesurface', needsBrowser: true },
  { id: 'proof:mergeband', label: 'Mail merge beside an open band proof', cmd: 'npm run proof:mergeband', needsBrowser: true },
  { id: 'proof:pdf', label: 'PDF export proof', cmd: 'npm run proof:pdf', needsBrowser: true },
  { id: 'proof:pro', label: 'Pro-Kick workbench proof', cmd: 'npm run proof:pro', needsBrowser: true },
  { id: 'hygiene', label: 'Zero-leak guard', cmd: 'npm run hygiene', needsBrowser: false },
];

const withBrowser = process.argv.slice(2).some((a) => a === '--browser' || a === '--with-browser');
const gates = GATES.filter((g) => withBrowser || !g.needsBrowser);

function run(gate) {
  const started = Date.now();
  const result = spawnSync(gate.cmd, {
    stdio: 'inherit',
    shell: true,
    cwd: process.cwd(),
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (result.error) {
    console.error(`\n[HEALTHCHECK] gate "${gate.id}" could not be started: ${result.error.message}`);
    return { ...gate, status: 'FAIL', seconds };
  }
  return { ...gate, status: gateStatus(gate, result.status), seconds };
}

console.log(`[HEALTHCHECK] running ${gates.length} gate(s)${withBrowser ? ' including browser proofs' : ' (browser proofs excluded — pass --browser to include them)'}\n`);

const results = [];
for (const gate of gates) {
  console.log(`--- ${gate.id}: ${gate.label}`);
  results.push(run(gate));
  console.log('');
}

const summary = formatSummary(results);
console.log('[HEALTHCHECK] summary');
for (const line of summary.table) {
  console.log(line);
}

if (summary.failed.length > 0) {
  console.error(`\n[HEALTHCHECK] ${summary.closing}`);
  process.exit(1);
}
console.log(`\n[HEALTHCHECK] ${summary.closing}`);
