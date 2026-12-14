/**
 * Schreibprüfung — the dictionary tier that reads whole hunspell dictionaries.
 *
 * The panel checks in three tiers: the browser against its own words, the
 * curated rules of the lexicon, and this tier, which loads through a dynamic
 * import() on the first use of the panel and reads the hunspell dictionaries
 * of the chosen language. Nothing of it sits in the bundle before then, the
 * dictionaries are fetched from the app itself, and a missing dictionary
 * leaves the other two tiers alone.
 */

import { MAX_PROOF_ISSUES, isAcronym } from './check';
import type { ProofIssue, ProofLanguage, ProofRun } from './types';

/** What the dictionary tier offers to the panel. */
export interface SpellEngine {
  correct(word: string): boolean;
  suggest(word: string): string[];
}

/** The shape of nspell's default export, without pulling the module here. */
export type NspellFactory = (aff: string, dic?: string) => {
  correct(word: string): boolean;
  suggest(word: string): string[];
};

/**
 * Wrap a hunspell factory and its dictionaries into an engine; a dictionary
 * the factory refuses leaves a `null` behind instead of a half-working tier.
 */
export function buildSpellEngine(
  nspell: NspellFactory,
  aff: string,
  dic: string,
): SpellEngine | null {
  try {
    const spell = nspell(aff, dic);
    return {
      correct: (word) => spell.correct(word),
      suggest: (word) => spell.suggest(word),
    };
  } catch {
    return null;
  }
}

const engines = new Map<ProofLanguage, Promise<SpellEngine | null>>();

async function fetchDict(language: ProofLanguage, suffix: '.aff' | '.dic'): Promise<string> {
  // The base is relative, so the dictionaries load from any sub-path the
  // app is served from — always the app origin, never elsewhere.
  const response = await fetch(`${import.meta.env.BASE_URL}dicts/${language}${suffix}`);
  if (!response.ok) throw new Error(`dicts/${language}${suffix}: ${response.status}`);
  return response.text();
}

/**
 * The engine of a language, loaded once and kept for the session. Resolves
 * to `null` when the module or the dictionaries are out of reach — the panel
 * keeps the other tiers and says so.
 */
export function loadSpellEngine(language: ProofLanguage): Promise<SpellEngine | null> {
  let engine = engines.get(language);
  if (!engine) {
    engine = (async () => {
      const { default: nspell } = await import('nspell');
      const [aff, dic] = await Promise.all([
        fetchDict(language, '.aff'),
        fetchDict(language, '.dic'),
      ]);
      return buildSpellEngine(nspell, aff, dic);
    })().catch(() => null);
    engines.set(language, engine);
  }
  return engine;
}

/** A token the dictionary tier does not look at: too short, or no word. */
function tokenIsWord(token: { text: string }): boolean {
  return token.text.length >= 2 && /^\p{L}+$/u.test(token.text);
}

export interface EngineCheckOptions {
  engine: SpellEngine;
  /** Lower-cased words the writer owns or asked to be left alone. */
  leftAlone: ReadonlySet<string>;
  /** The findings the curated rules already made — the engine adds the rest. */
  covered: ProofIssue[];
}

/**
 * Every word of the given runs the dictionaries do not know, in document
 * order: not a word the writer left alone, not an acronym, not a stretch the
 * curated rules already marked, and never more than the panel lists.
 */
export function engineIssues(runs: ProofRun[], options: EngineCheckOptions): ProofIssue[] {
  const issues: ProofIssue[] = [];
  for (const run of runs) {
    for (const token of run.tokens) {
      if (!tokenIsWord(token)) continue;
      const key = token.text.toLowerCase();
      if (options.leftAlone.has(key)) continue;
      if (isAcronym(token.text)) continue;
      if (options.covered.some((issue) => token.from < issue.to && issue.from < token.to)) {
        continue;
      }
      if (options.engine.correct(token.text) || options.engine.correct(key)) continue;
      const suggestions = options.engine.suggest(token.text).slice(0, 3);
      issues.push({
        kind: 'misspelling',
        from: token.from,
        to: token.to,
        text: token.text,
        replacement: suggestions[0] ?? '',
        key,
        suggestions,
      });
    }
  }
  return issues.sort((a, b) => a.from - b.from).slice(0, MAX_PROOF_ISSUES);
}

/**
 * The spellings a finding offers as chips, nearest first.
 *
 * Only the dictionary tier names spellings, and the other tiers offer none.
 * A spelling that is empty or equals the word of the document would write
 * nothing new — under tracking it would still record a deletion and an
 * insertion — so it is left out, and a finding whose spellings are all used
 * up offers no chip at all.
 */
export function suggestionChips(issue: ProofIssue): string[] {
  const chips: string[] = [];
  for (const suggestion of issue.suggestions ?? []) {
    if (!suggestion.trim() || suggestion === issue.text || chips.includes(suggestion)) continue;
    chips.push(suggestion);
  }
  return chips;
}
