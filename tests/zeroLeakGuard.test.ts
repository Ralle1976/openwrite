import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BINARY_NOISE_RULE_IDS,
  BINARY_PAYLOAD_EXTENSIONS,
  CURRENT_ONLY_RULE_IDS,
  scanText,
  SIGNATURE_RULES,
  TEXT_RULES,
} from '../scripts/zero-leak-rules.mjs';
import {
  BS,
  GUARD,
  createRepo,
  frag,
  git,
  removeRepos,
  runGuard,
  writeFile,
} from './helpers/zeroLeakRepo';

/**
 * Regression tests for the zero-leak hygiene gate.
 *
 * The guard is the last line of defence for a born-public repository, so it
 * needs a proof of its own: every probe below is a leak shape that the
 * previous rule set let through. The probes are assembled from fragments, and
 * backslashes are built at runtime, so this file does not itself contain a
 * pattern the guard would flag.
 */

afterEach(async () => {
  removeRepos();
  // Let Node's event loop process queued Vitest RPC acknowledgements between sync subprocess tests.
  await new Promise((resolve) => setTimeout(resolve, 1));
});

const LEAKS: [string, string, string][] = [
  ['a quoted password assignment', 'secret-assign', frag('const pass', 'word = "sup3rS3', 'cretPassw0rd";')],
  ['an unquoted cloud secret with digits', 'secret-assign-unquoted', frag('AWS_SECRET_ACCESS_KEY=', 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY')],
  ['a base64 secret with padding', 'secret-assign', frag('const api_key = "c2VjcmV0a2V5', 'MTIzNDU2Nzg5MDEyMw==";')],
  ['a bearer token', 'secret-bearer', frag('Authorization: Bearer ', 'aB3dEfGhIjKlMnOpQrStUvWxYz012345')],
  ['an npm registry token', 'secret-npm-token', frag('//registry.npmjs.org/:_authToken=', 'abcd1234', 'efgh5678ijkl')],
  ['a Google API key', 'secret-google', frag('const k = "AIza', 'SyA1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P6Q";')],
  ['an AWS access key id', 'secret-aws', frag('AKIA', 'IOSFODNN7EXAMPLE')],
  ['a JSON-escaped Windows path', 'abs-path-win', frag('{"home": "C:', BS, BS, 'Users', BS, BS, 'leon', BS, BS, 'Desktop', BS, BS, 'x.txt"};')],
  ['an extended Windows path prefix', 'abs-path-win', frag('open ', BS, BS, '?', BS, 'C:', BS, 'Users', BS, 'leon', BS, 'notes.txt')],
  ['a Windows path behind an angle bracket', 'abs-path-win', frag('<C:', BS, 'Users', BS, 'leon', BS, 'file.txt>')],
  ['a Windows path outside the common folders', 'abs-path-win', frag('copy C:', BS, 'Temp', BS, 'secret.txt D:', BS, 'Backup', BS, 'x.txt')],
  ['an absolute POSIX path', 'abs-path-posix', frag('cp /ho', 'me/leon/notes.txt ./out')],
  ['a UNC network path', 'abs-path-unc', frag('open ', BS, BS, 'fileserver', BS, 'share', BS, 'notes.txt')],
  ['a private LAN IP with a leading digit', 'private-ip-192', frag('host = 1', '192.168', '.1.10')],
  ['a link-local IP', 'private-ip-linklocal', frag('host = 169', '.254.10.20')],
  ['a private IPv6 address', 'private-ipv6-ula', frag('host = fd12:', '3456:789a::1')],
  ['a private hostname', 'private-hostname', frag('http://my-nas', '.local:8080/backup')],
  ['an AI attribution footer', 'ai-generated-trace', frag('Generated with ', '[Claude Code]', '(https://claude.ai/code)')],
  ['an AI attribution in another wording', 'ai-generated-trace', frag('Made with ', 'Claude', ' — the file is ready')],
  ['a secret inside a base64 data URL', 'secret-api-key', frag('const img = "data:image/png;base64,', Buffer.from(frag('sk-ant-api03-', 'A'.repeat(40))).toString('base64'), '";')],
];

const CLEAN: [string, string][] = [
  ['a normal identifier assignment', frag('const sizeToken = normalized.', "pageSize === 'Letter' ? 'letter' : 'A4';")],
  ['a minified property access', frag('for (let c = 0; c < this.', 'local.length; c++) {}')],
  ['a reserved documentation host', frag('href: ' + String.fromCharCode(39) + 'https://openwrite.', 'example/spec' + String.fromCharCode(39))],
  ['a public documentation URL', 'https://developer.mozilla.org/en-US/docs/Web/API'],
];

describe('Zero-Leak Hygiene Gate (scripts/zero-leak-guard.mjs)', () => {
  it.each(LEAKS)('blocks %s', (_label, ruleId, content) => {
    const dir = createRepo();
    writeFile(dir, 'probe.txt', content);

    const result = runGuard(dir, '--worktree');

    expect(result.status, `guard did not block:\n${result.output}`).toBe(1);
    expect(result.output).toContain(ruleId);
  });

  it('blocks a secret that entered the history through a merge commit', () => {
    const dir = createRepo();
    writeFile(dir, 'shared.txt', 'line1\n');
    git(dir, ['add', '.']);
    git(dir, ['commit', '-q', '-m', 'base']);

    git(dir, ['checkout', '-q', '-b', 'feature']);
    writeFile(dir, 'shared.txt', 'line1\nfeature\n');
    git(dir, ['add', '.']);
    git(dir, ['commit', '-q', '-m', 'feature side']);

    git(dir, ['checkout', '-q', '-']);
    writeFile(dir, 'shared.txt', 'line2\n');
    git(dir, ['add', '.']);
    git(dir, ['commit', '-q', '-m', 'main side']);

    // The conflict resolution is the only place the secret ever appears.
    git(dir, ['merge', 'feature'], { allowFailure: true });
    writeFile(dir, 'shared.txt', `${frag('AKIA', 'IOSFODNN7EXAMPLE')}\n`);
    git(dir, ['add', '.']);
    git(dir, ['commit', '-q', '-m', 'merge feature']);

    const result = runGuard(dir, '--history');

    expect(result.status, `guard did not block:\n${result.output}`).toBe(1);
    expect(result.output).toContain('secret-aws');
  });

  it('blocks a secret inside a binary file', () => {
    const dir = createRepo();
    const binary = Buffer.concat([
      Buffer.from([0x00, 0x01, 0x02]),
      Buffer.from(frag('AKIA', 'IOSFODNN7EXAMPLE')),
    ]);
    writeFile(dir, 'asset.bin', binary);

    const result = runGuard(dir, '--worktree');

    expect(result.status, `guard did not block:\n${result.output}`).toBe(1);
    expect(result.output).toContain('secret-aws');
  });

  it('blocks an absolute path inside a binary file', () => {
    const dir = createRepo();
    const binary = Buffer.concat([
      Buffer.from([0x00, 0x01, 0x02]),
      Buffer.from(frag('C:', BS, 'Users', BS, 'leon', BS, 'notes.txt')),
    ]);
    writeFile(dir, 'asset.bin', binary);

    const result = runGuard(dir, '--worktree');

    expect(result.status, `guard did not block:\n${result.output}`).toBe(1);
    expect(result.output).toContain('abs-path-win');
  });

  it('blocks a secret inside the git-ignored build output', () => {
    const dir = createRepo();
    writeFile(dir, '.gitignore', 'dist/\n');
    writeFile(dir, 'dist/bundle.js', frag('const api_key = "', 'sup3rS3cretPassw0rd";'));

    const result = runGuard(dir, '--worktree');

    expect(result.status, `guard did not block:\n${result.output}`).toBe(1);
    expect(result.output).toContain('secret-assign');
  });

  it.each(CLEAN)('does not flag %s', (_label, content) => {
    const dir = createRepo();
    writeFile(dir, 'clean.ts', content);

    const result = runGuard(dir, '--worktree');

    expect(result.status, `guard blocked clean content:\n${result.output}`).toBe(0);
  });
});

describe('Binary payloads of the build — the dictionaries and a WASM tier', () => {
  it('scan only the fixed signatures over a dictionary payload', () => {
    // The shapes a dictionary carries as ordinary words would all trip a
    // contextual rule — the payload extension keeps them silent.
    const words = [
      frag('C:', BS, 'Users', BS, 'someone'),
      frag('app', '.internal ', 'gateway', '.lan'),
      frag('https://192', '.168.178.20/open'),
    ];
    expect(scanText(words.join('\n')).length).toBeGreaterThan(0);
    expect(scanText(words.join('\n'), { skipRuleIds: BINARY_NOISE_RULE_IDS })).toHaveLength(0);
    // The signatures stay active over the payload — no real leak shape goes
    // silent.
    expect(scanText(frag('AKIA', 'IOSFODNN7EXAMPLE'), { skipRuleIds: BINARY_NOISE_RULE_IDS })).toHaveLength(1);
  });

  it('name every contextual rule as binary noise and keep the signatures out', () => {
    for (const rule of TEXT_RULES) {
      expect(BINARY_NOISE_RULE_IDS.has(rule.id)).toBe(true);
    }
    for (const rule of SIGNATURE_RULES) {
      expect(BINARY_NOISE_RULE_IDS.has(rule.id)).toBe(false);
    }
  });

  it('list the extensions the WASM tier and the dictionaries ship as', () => {
    expect([...BINARY_PAYLOAD_EXTENSIONS].sort()).toEqual(['.aff', '.dic', '.wasm']);
  });

  it('let the git-ignored dictionary artifacts pass with ordinary words', () => {
    const dir = createRepo();
    writeFile(dir, '.gitignore', 'public/dicts/\n');
    writeFile(dir, 'public/dicts/de.dic', [
      frag('C:', BS, 'Users', BS, 'someone'),
      frag('app', '.internal ', 'gateway', '.lan'),
      frag('https://192', '.168.178.20/open'),
    ].join('\n'));

    const result = runGuard(dir, '--worktree');

    expect(result.status, `guard blocked dictionary words:\n${result.output}`).toBe(0);
  });

  it('block a real secret inside the git-ignored dictionary artifacts', () => {
    const dir = createRepo();
    writeFile(dir, '.gitignore', 'public/dicts/\n');
    writeFile(dir, 'public/dicts/de.dic', frag('AKIA', 'IOSFODNN7EXAMPLE'));

    const result = runGuard(dir, '--worktree');

    expect(result.status, `guard let a dictionary secret through:\n${result.output}`).toBe(1);
    expect(result.output).toContain('secret-aws');
  });
});

// The rules that hold the tree, the stage and the commit messages and leave
// the history alone: what they keep out is already in the commits from before
// each rule existed.
describe('Rules of the current tree only', () => {
  it('block a fleet job ID in the working tree, a stage and a commit message', () => {
    const jobId = frag('job-', 'mx', 'ab12cd', '-', '3456ef');
    expect(scanText(`Branch: fleet/${jobId}`)).toHaveLength(1);
    expect(scanText(`see ${jobId} for the run`)).toHaveLength(1);
    // The branch prefix is caught whatever shape the ID has.
    expect(scanText(frag('merged from ', 'fleet/', 'job-', 'ab', '12'))).toHaveLength(1);
    // The abstract placeholder the docs carry instead does not fire.
    expect(scanText('branch `<fleet-branch>`, run `<fleet-job>`')).toHaveLength(0);
    // An ID on its own, one pasted in upper case, and one of another generator.
    expect(scanText(frag('run ', 'mx', 'ab12cd', '-', '3456ef', ' passed'))).toHaveLength(1);
    expect(scanText(frag('run ', 'JOB-', 'AB12CD', '-', '3456EF'))).toHaveLength(1);
    expect(scanText(frag('job-', 'ab12cd', '-', '3456ef'))).toHaveLength(1);

    const dir = createRepo();
    writeFile(dir, 'docs/note.md', `Audit node worktree, branch fleet/${jobId}.`);

    const worktree = runGuard(dir, '--worktree');
    expect(worktree.status, `guard let a job ID through:\n${worktree.output}`).toBe(1);
    expect(worktree.output).toContain('fleet-job-id');

    git(dir, ['add', '.']);
    const staged = runGuard(dir, '--staged');
    expect(staged.status, `guard let a job ID into the stage:\n${staged.output}`).toBe(1);

    const commitMsg = path.join(dir, 'COMMIT_EDITMSG');
    writeFile(dir, 'COMMIT_EDITMSG', `fix: close the audit of ${jobId}\n`);
    expect(() =>
      execFileSync(process.execPath, [GUARD, '--commit-msg', commitMsg], {
        cwd: dir,
        stdio: 'ignore',
      }),
    ).toThrow();
  });

  it('keep the fleet job ID rule out of the history scan', () => {
    // The docs carried the IDs in the commits before the gate existed: the
    // rule is current-only, so the pre-gate history stands documented instead
    // of blocking every commit forever.
    expect(CURRENT_ONLY_RULE_IDS.has('fleet-job-id')).toBe(true);
    expect(CURRENT_ONLY_RULE_IDS.has('private-hostname')).toBe(true);
  });

  it('block an absolute path set in inline code, and keep the rule out of the history scan', () => {
    // Markdown sets a path in backticks, and the separators of the three path
    // rules do not list the backtick: an audit report carried its worktree
    // path that way and every scan passed over it.
    const posix = frag('`/ho', 'me/leon/notes.txt`');
    const windows = frag('`C:', BS, 'Users', BS, 'leon', BS, 'notes.txt`');
    const unc = frag('`', BS, BS, 'fileserver', BS, 'share', BS, 'notes.txt`');
    expect(scanText(posix).map((f) => f.rule)).toContain('abs-path-code');
    expect(scanText(windows).map((f) => f.rule)).toContain('abs-path-code');
    expect(scanText(unc).map((f) => f.rule)).toContain('abs-path-code');
    // A code span that holds a relative piece stays quiet, and so does a
    // route an application handles.
    expect(scanText('run `node scripts/build.mjs` and open `./dist/index.html`')).toHaveLength(0);
    expect(scanText('fetch `GET /api/export` and `GET /api/v1/export`')).toHaveLength(0);
    // A home directory on its own, and a path under tmp or usr.
    const local = [frag('`/ho', 'me/leon`'), frag('`/t', 'mp/openwrite/out.pdf`'), frag('`/u', 'sr/lib/locale/archive`')];
    for (const code of local) {
      expect(scanText(code).map((f) => f.rule)).toContain('abs-path-code');
    }

    const dir = createRepo();
    writeFile(dir, 'docs/note.md', `> Audit node: worktree ${posix}, branch main.\n`);

    const worktree = runGuard(dir, '--worktree');
    expect(worktree.status, `guard let a path in inline code through:\n${worktree.output}`).toBe(1);
    expect(worktree.output).toContain('abs-path-code');

    git(dir, ['add', '.']);
    const staged = runGuard(dir, '--staged');
    expect(staged.status, `guard let a path in inline code into the stage:\n${staged.output}`).toBe(1);

    const commitMsg = path.join(dir, 'COMMIT_EDITMSG');
    writeFile(dir, 'COMMIT_EDITMSG', `docs: name the worktree ${posix}\n`);
    expect(() =>
      execFileSync(process.execPath, [GUARD, '--commit-msg', commitMsg], {
        cwd: dir,
        stdio: 'ignore',
      }),
    ).toThrow();

    // One historic blob carries the shape for good — the audit report on main
    // — so the rule is current-only like the job ID rule beside it.
    expect(CURRENT_ONLY_RULE_IDS.has('abs-path-code')).toBe(true);
  });
});
