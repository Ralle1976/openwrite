/**
 * Schreibprüfung — the shapes the proofing engine works with.
 *
 * The engine reads a ProseMirror document through a structural type, so the
 * rules can be tested in Node without a browser and without a schema.
 */

/** The languages the proofing knows. */
export type ProofLanguage = 'en' | 'de';

/** What the writer chose in the panel. */
export type ProofLanguageSetting = 'auto' | ProofLanguage | 'off';

/** The four rules the engine applies. */
export type ProofIssueKind = 'repeated' | 'misspelling' | 'phrase' | 'confusable';

/** One finding in the document. */
export interface ProofIssue {
  kind: ProofIssueKind;
  /** Document position of the first character of the finding. */
  from: number;
  /** Document position behind the last character of the finding. */
  to: number;
  /** The text as it stands in the document. */
  text: string;
  /** What the fix writes instead. */
  replacement: string;
  /** Lower-cased key an ignore is stored under. */
  key: string;
  /**
   * The spellings the dictionary tier names for a word it does not know,
   * nearest first. Only a finding of that tier carries them: the curated
   * rules offer their correction alone.
   */
  suggestions?: string[];
}

/** A word of the document with its position. */
export interface ProofToken {
  text: string;
  from: number;
  to: number;
  /** Index of the first character of the word inside the text of its run. */
  offset: number;
}

/** A stretch of text the rules may run through. */
export interface ProofRun {
  text: string;
  /** Document position of every character in `text`. */
  positions: number[];
  tokens: ProofToken[];
}

/** The parts of a ProseMirror text node the engine reads. */
export interface ProofNode {
  isText: boolean;
  text?: string | null;
  marks?: readonly { type: { name: string } }[];
}

/** The parts of a resolved position the engine reads. */
export interface ProofResolvedPos {
  depth: number;
  node(depth: number): { type: { name: string } };
}

/** The parts of a ProseMirror document the engine reads. */
export interface ProofDoc {
  descendants(cb: (node: ProofNode, pos: number) => void | boolean): void;
  resolve(pos: number): ProofResolvedPos;
}

/** The persisted proofing state of a session. */
export interface ProofingState {
  setting: ProofLanguageSetting;
  /** Lower-cased keys the writer asked to be left alone. */
  ignored: string[];
  /** The words of the personal dictionary; they come back every session. */
  dictionary: string[];
}

/** A document the engine cannot check at all. */
export interface ProofSkipReason {
  skipped: true;
}
