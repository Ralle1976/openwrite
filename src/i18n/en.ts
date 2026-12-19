import { enCanvas } from './en.canvas';
import { enChanges } from './en.changes';
import { enCommands } from './en.commands';
import { enCompare } from './en.compare';
import { enCore } from './en.core';
import { enEquation } from './en.equation';
import { enFormat } from './en.format';
import { enGoto } from './en.goto';
import { enMerge } from './en.merge';
import { enPageSetup } from './en.pageSetup';
import { enProofing } from './en.proofing';
import { enReferences } from './en.references';
import { enRibbon } from './en.ribbon';
import { enSignature } from './en.signature';
import { enSuite } from './en.suite';
import { enSymbols } from './en.symbols';
import { enTable } from './en.table';
import { enTables } from './en.tables';

/**
 * English UI dictionary — source of truth for the Dictionary type.
 *
 * The strings live in thematic group modules next to this file; this module
 * only composes them. EN strings intentionally keep the pre-i18n wording so
 * existing proofs and tests that select by visible text keep passing.
 */
export const en = {
  ...enChanges,
  ...enCompare,
  ...enMerge,
  ...enPageSetup,
  ...enProofing,
  ...enReferences,
  ...enTable,
  ...enTables,
  ...enCore,
  ...enEquation,
  ...enFormat,
  ...enGoto,
  ...enCanvas,
  ...enSuite,
  ...enRibbon,
  ...enCommands,
  ...enSymbols,
  ...enSignature,
};
