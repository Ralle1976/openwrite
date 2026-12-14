import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, frag, git, removeRepos, runGuard, writeFile } from './helpers/zeroLeakRepo';

/**
 * The history scan of the zero-leak guard (AT-H11). The rules that hold the
 * tree are silent over the history on purpose: the commits from before each
 * rule existed carry its shape for good. What is proven here is where the
 * scan draws the line — the shapes pass in an old commit and in its message,
 * and the same shapes stop the scan of the tree that still holds them.
 */

const jobId = frag('job-', 'mx', 'ab12cd', '-', '3456ef');
const worktree = frag('`/ho', 'me/leon/openwrite`');
const hostname = frag('http://build-agent', '.internal:8080/health');

const REPORT = [
  '# Wave report',
  '',
  `Audit node: buildagent (${hostname})`,
  `Worktree: ${worktree}`,
  `Branch: fleet/${jobId}`,
  '',
].join('\n');

const MESSAGE = [
  `docs: wave report of ${jobId}`,
  '',
  `Written in ${worktree} on fleet/${jobId}.`,
].join('\n');

describe('The history scan', () => {
  afterEach(removeRepos);

  it('passes over the shapes an old commit and its message carry, while the tree is still held to them', () => {
    const dir = createRepo();
    writeFile(dir, 'docs/wave.md', REPORT);
    git(dir, ['add', '.']);
    git(dir, ['commit', '-q', '-m', MESSAGE]);

    const history = runGuard(dir, '--history');
    expect(history.status, `the history scan stopped on a pre-gate shape:\n${history.output}`).toBe(0);

    const worktreeScan = runGuard(dir, '--worktree');
    expect(worktreeScan.status, `the tree scan passed over the same shapes:\n${worktreeScan.output}`).toBe(1);
    for (const rule of ['fleet-job-id', 'abs-path-code', 'private-hostname']) {
      expect(worktreeScan.output).toContain(rule);
    }
  });

  it('still reads what every commit message is held to', () => {
    const dir = createRepo();
    writeFile(dir, 'README.md', '# notes\n');
    git(dir, ['add', '.']);
    git(dir, ['commit', '-q', '-m', `chore: keep ${frag('password', ' = "sup3rS3', 'cretPassw0rd"')} out of the tree`]);

    const history = runGuard(dir, '--history');
    expect(history.status, `the history scan passed over a secret in a message:\n${history.output}`).toBe(1);
    expect(history.output).toContain('git-log-messages');
  });
});
