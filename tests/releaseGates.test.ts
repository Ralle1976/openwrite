import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { formatSummary, gateStatus } from '../scripts/gateReport.mjs';

/**
 * The gates of the release.
 *
 * The office round-trip proof needs a LibreOffice binary. On a machine without
 * one it cannot run — and a gate that did not run must not be counted as a
 * gate that passed, or a ledger reads a skipped proof as a green one.
 */

const REPO_ROOT = process.cwd();
const OFFICE_PROOF = path.join(REPO_ROOT, 'scripts', 'office-roundtrip-proof.mjs');

const result = (status: 'PASS' | 'SKIP' | 'FAIL', seconds = '1.0') => ({
  id: 'gate',
  status,
  seconds,
});

describe('The status of a gate', () => {
  it('calls a gate that passed green', () => {
    expect(gateStatus({}, 0)).toBe('PASS');
  });

  it('calls a gate that failed a failure', () => {
    expect(gateStatus({}, 1)).toBe('FAIL');
  });

  it('calls a gate that could not start a failure', () => {
    expect(gateStatus({}, null)).toBe('FAIL');
  });

  it('calls a gate that skipped a skip and not a pass', () => {
    expect(gateStatus({ skipExit: 3 }, 3)).toBe('SKIP');
  });

  it('keeps a failing gate a failure even when it may skip', () => {
    expect(gateStatus({ skipExit: 3 }, 1)).toBe('FAIL');
  });
});

describe('The summary of a run', () => {
  it('counts every gate green when none was skipped', () => {
    const summary = formatSummary([result('PASS'), result('PASS')]);
    expect(summary.closing).toContain('2/2 gates green');
    expect(summary.skipped).toHaveLength(0);
  });

  it('names a skipped gate instead of counting it green', () => {
    const summary = formatSummary([
      result('PASS', '1.0'),
      { id: 'proof:office', status: 'SKIP', seconds: '0.8' },
    ]);
    expect(summary.closing).toContain('1/2 gates green');
    expect(summary.closing).toContain('1 skipped');
    expect(summary.closing).toContain('proof:office');
    expect(summary.closing).not.toContain('2/2 gates green');
  });

  it('reports a failed gate with its name', () => {
    const summary = formatSummary([
      { id: 'proof:office', status: 'FAIL', seconds: '1.2' },
      result('PASS', '1.0'),
    ]);
    expect(summary.closing).toContain('FAIL');
    expect(summary.closing).toContain('proof:office');
    expect(summary.failed).toHaveLength(1);
  });
});

describe('The office round-trip proof', () => {
  // On a runner without LibreOffice the proof skips in milliseconds; on a
  // runner with one, it round-trips a real document through soffice, which
  // takes longer than the default timeout.
  it('says that it was skipped instead of passing quietly', { timeout: 120_000 }, () => {
    let output = '';
    let status = 0;
    try {
      output = execFileSync(process.execPath, [OFFICE_PROOF, '--require'], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 110_000,
      });
    } catch (err) {
      const failure = err as { stdout?: string; stderr?: string; status?: number };
      output = `${failure.stdout ?? ''}${failure.stderr ?? ''}`;
      status = failure.status ?? 1;
    }
    if (output.includes('SKIPPED')) {
      // The skip is reported as such: the exit code 3 is the "did not run".
      expect(status).toBe(3);
    } else {
      // The proof ran, so it either passed or failed — both are real results.
      expect([0, 1]).toContain(status);
    }
  });
});
