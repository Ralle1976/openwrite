/**
 * The types of src/core/helpWalkthroughs.mjs, which runs as plain node in the
 * generator; this file gives the type check and the tests something to read.
 */

export interface WalkthroughStep {
  /** The feature the step shows. */
  feature: string;
  de: string;
  en: string;
}

export interface HelpWalkthrough {
  id: string;
  /** The features the walkthrough shows, in order of their first step. */
  features: string[];
  de: { title: string; summary: string };
  en: { title: string; summary: string };
  steps: WalkthroughStep[];
}

export interface WalkthroughFormat {
  width: number;
  height: number;
  /** How long the title card that opens every walkthrough stays. */
  titleSeconds: number;
  /** How long every step stays. */
  stepSeconds: number;
}

export const WALKTHROUGH_FORMAT: Readonly<WalkthroughFormat>;
/** The language of the app the films show; the captions come in both. */
export const WALKTHROUGH_LANGUAGE: 'de';
export const HELP_WALKTHROUGHS: HelpWalkthrough[];
