import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * A throwaway repository and the zero-leak guard run against it. The cases
 * need real commits, and their probes are assembled from fragments so that no
 * test file carries a pattern the guard would flag.
 */

const GUARD = path.join(process.cwd(), 'scripts', 'zero-leak-guard.mjs');

const frag = (...parts: string[]) => parts.join('');
const BS = String.fromCharCode(92);

const tempDirs: string[] = [];

function git(cwd: string, args: string[], options: { allowFailure?: boolean } = {}) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    if (options.allowFailure) return '';
    throw err;
  }
}

/** An empty repository; removeRepos() deletes it. */
function createRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openwrite-zero-leak-'));
  tempDirs.push(dir);
  git(dir, ['init', '-q']);
  git(dir, ['config', 'user.email', 'test@example.invalid']);
  git(dir, ['config', 'user.name', 'Zero Leak Test']);
  return dir;
}

function runGuard(cwd: string, mode: string): { status: number; output: string } {
  try {
    const output = execFileSync(process.execPath, [GUARD, mode], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, output };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { status: e.status ?? 1, output: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
}

function writeFile(dir: string, relPath: string, content: string | Buffer) {
  const abs = path.join(dir, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
}

/** Deletes every repository createRepo() made since its last call. */
function removeRepos() {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
}

export { BS, GUARD, createRepo, frag, git, removeRepos, runGuard, writeFile };
