import { deCanvas } from './de.canvas';
import { deChanges } from './de.changes';
import { deCommands } from './de.commands';
import { deCore } from './de.core';
import { deFormat } from './de.format';
import { deMerge } from './de.merge';
import { dePageSetup } from './de.pageSetup';
import { deProofing } from './de.proofing';
import { deReferences } from './de.references';
import { deRibbon } from './de.ribbon';
import { deSuite } from './de.suite';
import { deTable } from './de.table';
import type { Dictionary } from './types';

/**
 * German UI dictionary.
 *
 * The strings live in thematic group modules next to this file; this module
 * only composes them. The `Dictionary` type is derived from `en.ts`, so a
 * missing or misspelled key fails the TypeScript build instead of showing a
 * raw key at runtime.
 */
export const de: Dictionary = {
  ...deChanges,
  ...deMerge,
  ...dePageSetup,
  ...deProofing,
  ...deReferences,
  ...deTable,
  ...deCore,
  ...deFormat,
  ...deCanvas,
  ...deSuite,
  ...deRibbon,
  ...deCommands,
};
