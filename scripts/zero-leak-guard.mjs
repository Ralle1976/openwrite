#!/usr/bin/env node
/**
 * scripts/zero-leak-guard.mjs — Born-Public Zero-Leak Hygiene Gate
 *
 * Modes:
 *   --staged              Scan staged files + staged diff (Git pre-commit hook)
 *   --commit-msg <file>   Scan commit message before commit is created (Git commit-msg hook)
 *   --worktree            Scan all tracked/non-ignored working tree files (CI / local check)
 *   --history             Scan every blob ever committed + all commit messages (pre-push / CI)
 *
 * The rules live in scripts/zero-leak-rules.mjs so they can be unit-tested
 * without a Git repository (tests/zeroLeakGuard.test.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  ALL_RULES,
  BINARY_NOISE_RULE_IDS,
  BINARY_PAYLOAD_EXTENSIONS,
  CURRENT_ONLY_RULE_IDS,
  FORBIDDEN_FILENAMES,
  MINIFIED_NOISE_RULE_IDS,
  SELF_EXEMPT_RULE_IDS,
  scanBinary,
  scanText,
} from './zero-leak-rules.mjs';

const rawArgs = process.argv.slice(2);
const args = new Set();
let commitMsgFile = null;
for (let i = 0; i < rawArgs.length; i++) {
  if (rawArgs[i] === '--commit-msg' && rawArgs[i + 1]) {
    commitMsgFile = rawArgs[++i];
    args.add('--commit-msg');
  } else {
    args.add(rawArgs[i]);
  }
}
if (!args.has('--staged') && !args.has('--worktree') && !args.has('--history') && !args.has('--commit-msg')) {
  args.add('--staged');
}

const SELF_REL_PATHS = new Set([
  'scripts/zero-leak-guard.mjs',
  'scripts/zero-leak-rules.mjs',
  '.github/workflows/zero-leak-hygiene.yml',
]);

/**
 * Directories that are excluded from Git but still ship to users. They are
 * scanned explicitly so the artifact a visitor downloads cannot contain a
 * leak that the source tree does not.
 */
const EXTRA_SCAN_DIRS = ['dist', 'proof-artifacts', 'public/dicts'];

const findings = [];

function git(gitArgs) {
  return execFileSync('git', gitArgs, { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

function checkFilename(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  for (const rule of FORBIDDEN_FILENAMES) {
    if (rule.re.test(norm)) {
      findings.push({ scope: 'path', file: norm, rule: rule.id, msg: rule.msg });
    }
  }
}

function checkText(scope, label, text, { skipRuleIds } = {}) {
  const norm = label.replace(/\\/g, '/');
  for (const f of scanText(text, { skipRuleIds })) {
    findings.push({ scope, file: `${norm}:${f.line}`, rule: f.rule, msg: f.msg });
  }
}

function checkBinary(scope, label, buffer) {
  const norm = label.replace(/\\/g, '/');
  for (const f of scanBinary(buffer)) {
    findings.push({ scope, file: norm, rule: f.rule, msg: f.msg });
  }
}

function isBinary(buf) {
  const len = Math.min(buf.length, 4096);
  for (let i = 0; i < len; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

/**
 * The skip for a text blob that carries a binary payload extension — the
 * hunspell dictionaries read as text, and the contextual rules would fire on
 * ordinary dictionary words. The fixed signatures keep running.
 */
function payloadSkipRules(label, skipRuleIds) {
  const ext = path.extname(label.replace(/\\/g, '/')).toLowerCase();
  return BINARY_PAYLOAD_EXTENSIONS.has(ext)
    ? new Set([...(skipRuleIds ?? []), ...BINARY_NOISE_RULE_IDS])
    : skipRuleIds;
}

/**
 * Scan a file on disk. Text files get the full rule set, binary files only
 * the fixed signatures — a compressed byte stream must not trip a contextual
 * rule.
 */
function checkFile(scope, label, absPath, { skipRuleIds } = {}) {
  const buf = fs.readFileSync(absPath);
  if (isBinary(buf)) {
    checkBinary(scope, label, buf);
    return;
  }
  checkText(scope, label, buf.toString('utf8'), {
    skipRuleIds: payloadSkipRules(label, skipRuleIds),
  });
}

function skipRulesFor(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  return SELF_REL_PATHS.has(norm) ? SELF_EXEMPT_RULE_IDS : undefined;
}

function walkDir(root, rel = '') {
  const results = [];
  let entries;
  try {
    entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    const relPath = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...walkDir(root, relPath));
    } else if (entry.isFile()) {
      results.push(relPath);
    }
  }
  return results;
}

if (args.has('--commit-msg') && commitMsgFile && fs.existsSync(commitMsgFile)) {
  const msgText = fs.readFileSync(commitMsgFile, 'utf8');
  checkText('commit-msg', 'COMMIT_EDITMSG', msgText);
}

if (args.has('--staged')) {
  const list = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR']).split(/\r?\n/).filter(Boolean);
  for (const rel of list) {
    checkFilename(rel);
    const skipRuleIds = skipRulesFor(rel);
    try {
      const buf = execFileSync('git', ['show', ':' + rel], { maxBuffer: 20 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
      if (isBinary(buf)) {
        checkBinary('staged', rel, buf);
      } else {
        checkText('staged', rel, buf.toString('utf8'), {
          skipRuleIds: payloadSkipRules(rel, skipRuleIds),
        });
      }
    } catch {
      // deleted or submodule
    }
  }
}

if (args.has('--worktree')) {
  const list = git(['ls-files', '--cached', '--others', '--exclude-standard']).split(/\r?\n/).filter(Boolean);
  for (const rel of list) {
    checkFilename(rel);
    if (!fs.existsSync(rel) || fs.statSync(rel).isDirectory()) continue;
    checkFile('worktree', rel, rel, { skipRuleIds: skipRulesFor(rel) });
  }

  // Artifacts that are gitignored but still ship to users. They are minified,
  // so the rules that match ordinary minified identifiers are skipped.
  for (const dir of EXTRA_SCAN_DIRS) {
    if (!fs.existsSync(dir)) continue;
    for (const rel of walkDir(dir)) {
      checkFilename(rel);
      checkFile('worktree', `${dir}/${rel}`, path.join(dir, rel), { skipRuleIds: MINIFIED_NOISE_RULE_IDS });
    }
  }
}

if (args.has('--history')) {
  let hasCommits = false;
  try {
    git(['rev-parse', '--verify', 'HEAD']);
    hasCommits = true;
  } catch {
    hasCommits = false;
  }
  if (hasCommits) {
    // Commit messages & trailers. The current-only rules are silent here —
    // the private hostname as well as the job ID and the inline-code path: a
    // shape that the pre-gate history carries forever would block every
    // future commit without cleaning anything. A message being written is
    // read by --commit-msg, where they apply.
    const logMsgs = git(['log', '--all', '--format=%H %s%n%b%n---END---']);
    checkText('history-msg', 'git-log-messages', logMsgs, { skipRuleIds: CURRENT_ONLY_RULE_IDS });

    // Every blob that was ever committed. Scanning the objects themselves
    // instead of the diffs covers merge commits (git emits no diff for them)
    // and binary files (git only prints "Binary files differ").
    const listing = git(['rev-list', '--objects', '--all']).split(/\r?\n/).filter(Boolean);
    const bySha = new Map();
    const shas = [];
    for (const line of listing) {
      const space = line.indexOf(' ');
      const sha = space === -1 ? line : line.slice(0, space);
      const filePath = space === -1 ? '' : line.slice(space + 1);
      if (!bySha.has(sha)) {
        bySha.set(sha, filePath);
        shas.push(sha);
      }
    }
    if (shas.length > 0) {
      const out = execFileSync('git', ['cat-file', '--batch'], {
        input: shas.join('\n') + '\n',
        maxBuffer: 512 * 1024 * 1024,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let offset = 0;
      while (offset < out.length) {
        const headerEnd = out.indexOf(0x0a, offset);
        if (headerEnd === -1) break;
        const header = out.toString('utf8', offset, headerEnd);
        const parts = header.split(' ');
        const sha = parts[0];
        const type = parts[1];
        const size = Number(parts[2]);
        const bodyStart = headerEnd + 1;
        const body = out.subarray(bodyStart, bodyStart + size);
        offset = bodyStart + size + 1;
        if (type !== 'blob') continue;
        const filePath = bySha.get(sha) || sha;
        const label = `history:${sha.slice(0, 8)}:${filePath}`;
        checkFilename(filePath);
        const skipRuleIds = skipRulesFor(filePath);
        const historySkip = payloadSkipRules(filePath, new Set([...(skipRuleIds ?? []), ...CURRENT_ONLY_RULE_IDS]));
        if (isBinary(body)) {
          checkBinary('history', label, body);
        } else {
          checkText('history', label, body.toString('utf8'), { skipRuleIds: historySkip });
        }
      }
    }
  }
}

if (findings.length > 0) {
  console.error(`\n[ZERO-LEAK-GUARD] BLOCKED — ${findings.length} violation(s) found:\n`);
  for (const f of findings.slice(0, 40)) {
    console.error(`  - [${f.scope}] ${f.file} (${f.rule}): ${f.msg}`);
  }
  if (findings.length > 40) {
    console.error(`  ... and ${findings.length - 40} more.`);
  }
  console.error('\nFix all findings before committing or pushing. Never bypass this gate.\n');
  process.exit(1);
}

console.log(`[ZERO-LEAK-GUARD] PASS (${[...args].join(', ')})`);
