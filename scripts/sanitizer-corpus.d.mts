/**
 * The types of scripts/sanitizer-corpus.mjs.
 *
 * The script runs as plain node, so it carries no types of its own; this file
 * gives the test suite and the type check something to read.
 */

export interface CorpusVector {
  id: string;
  html: string;
}

export declare const HOSTILE: CorpusVector[];
export declare const LEGIT: { html: string; markers: string[] };
