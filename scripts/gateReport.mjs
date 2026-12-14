/**
 * scripts/gateReport.mjs — how a gate result is named and printed
 *
 * The healthcheck runs the gates of the release and prints one summary. The
 * rule that matters here: a gate that could not run is `SKIP`, never `PASS`.
 * Otherwise a machine without LibreOffice would report the office round-trip
 * proof as green, and a ledger would read a gate that never ran as a gate that
 * passed.
 */

/**
 * The status of one gate.
 *
 * @param {{ skipExit?: number }} gate the definition of the gate
 * @param {number | null} exitCode the exit code of the gate; null when it never started
 * @returns {'PASS' | 'SKIP' | 'FAIL'}
 */
export function gateStatus(gate, exitCode) {
  if (exitCode === 0) return 'PASS';
  if (exitCode !== null && gate.skipExit !== undefined && exitCode === gate.skipExit) {
    return 'SKIP';
  }
  return 'FAIL';
}

/**
 * The summary of a run: the table of the gates and the closing line.
 *
 * The closing line names the skipped gates, so "all green" can never be read
 * out of a run in which a gate did not run.
 *
 * @param {Array<{ id: string, status: string, seconds: string }>} results
 */
export function formatSummary(results) {
  const width = Math.max(...results.map((r) => r.id.length));
  const table = results.map((r) => `  ${r.id.padEnd(width)}  ${r.status.padEnd(4)}  ${r.seconds}s`);
  const failed = results.filter((r) => r.status === 'FAIL');
  const skipped = results.filter((r) => r.status === 'SKIP');
  const green = results.length - failed.length - skipped.length;

  let closing;
  if (failed.length > 0) {
    closing = `FAIL — ${failed.length} of ${results.length} gate(s) failed: ${failed
      .map((r) => r.id)
      .join(', ')}`;
  } else if (skipped.length > 0) {
    closing =
      `PASS — ${green}/${results.length} gates green, ${skipped.length} skipped (did not run): ` +
      skipped.map((r) => r.id).join(', ');
  } else {
    closing = `PASS — ${results.length}/${results.length} gates green`;
  }

  return { table, closing, failed, skipped, green };
}
