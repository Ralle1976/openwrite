import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The hooks of .githooks/ run the zero-leak guard on the stage, on the commit
 * message and before a push. Git runs a hook only when it is executable: a
 * hook tracked without the executable bit never runs — on a clone, on POSIX,
 * without an error. The shebang has to end on an LF: with a CRLF the shell it
 * names is not found on POSIX.
 */
const HOOKS = ['commit-msg', 'pre-commit', 'pre-push'];

describe('git hooks (.githooks/)', () => {
  it('are tracked as executable and start with a shebang', () => {
    const index = execFileSync('git', ['ls-files', '--stage', '--', '.githooks'], {
      encoding: 'utf8',
    });
    const trackedModes = new Map(
      index
        .trim()
        .split('\n')
        .map((line) => {
          const [meta, file] = line.split('\t');
          return [file, meta.split(' ')[0]];
        }),
    );

    for (const hook of HOOKS) {
      const file = `.githooks/${hook}`;
      expect(trackedModes.get(file), `${file} is not tracked as executable`).toBe('100755');
      const script = fs.readFileSync(path.join(file), 'utf8');
      expect(
        script.startsWith('#!/usr/bin/env sh\n'),
        `${file} does not start with an LF shebang — a checkout written before the line-ending pin keeps a CRLF copy: rm .githooks/* && git checkout -- .githooks`,
      ).toBe(true);
    }
  });
});
