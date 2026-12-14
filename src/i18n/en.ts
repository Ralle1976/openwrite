import { enCanvas } from './en.canvas';
import { enChanges } from './en.changes';
import { enCommands } from './en.commands';
import { enCore } from './en.core';
import { enFormat } from './en.format';
import { enMerge } from './en.merge';
import { enPageSetup } from './en.pageSetup';
import { enProofing } from './en.proofing';
import { enReferences } from './en.references';
import { enRibbon } from './en.ribbon';
import { enSuite } from './en.suite';
import { enTable } from './en.table';

/**
 * English UI dictionary — source of truth for the Dictionary type.
 *
 * The strings live in thematic group modules next to this file; this module
 * only composes them. EN strings intentionally keep the pre-i18n wording so
 * existing proofs and tests that select by visible text keep passing.
 */
export const en = {
  ...enChanges,
  ...enMerge,
  ...enPageSetup,
  ...enProofing,
  ...enReferences,
  ...enTable,
  ...enCore,
  ...enFormat,
  ...enCanvas,
  ...enSuite,
  ...enRibbon,
  ...enCommands,
};
