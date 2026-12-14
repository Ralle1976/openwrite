/**
 * The types of scripts/gateReport.mjs.
 *
 * The script runs as plain node, so it carries no types of its own; this file
 * gives the test suite and the type check something to read.
 */

export interface GateDefinition {
  /** The exit code that means "this gate did not run", if the gate has one. */
  skipExit?: number;
}

export interface GateResult extends GateDefinition {
  id: string;
  status: 'PASS' | 'SKIP' | 'FAIL';
  seconds: string;
}

export declare function gateStatus(
  gate: GateDefinition,
  exitCode: number | null,
): 'PASS' | 'SKIP' | 'FAIL';

export declare function formatSummary(results: GateResult[]): {
  table: string[];
  closing: string;
  failed: GateResult[];
  skipped: GateResult[];
  green: number;
};
