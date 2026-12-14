/**
 * Schreibprüfung — the state a session keeps.
 *
 * The state is small on purpose: the language the writer chose and the words
 * they asked to be left alone. Everything else is derived from the document.
 */

import { detectLanguage } from './language';
import { normalizeDictionaryWords } from './dictionary';
import type { ProofLanguage, ProofLanguageSetting, ProofingState } from './types';

/** More ignored words than this are not stored. */
export const IGNORED_LIMIT = 500;

/** The longest word an ignore may carry. */
const MAX_KEY_LENGTH = 120;

export const DEFAULT_PROOFING_STATE: ProofingState = {
  setting: 'auto',
  ignored: [],
  dictionary: [],
};

const SETTINGS: ProofLanguageSetting[] = ['auto', 'en', 'de', 'off'];

function normalizeSetting(raw: unknown): ProofLanguageSetting {
  return SETTINGS.includes(raw as ProofLanguageSetting)
    ? (raw as ProofLanguageSetting)
    : DEFAULT_PROOFING_STATE.setting;
}

function normalizeIgnored(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const words: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const key = entry.trim().toLowerCase().slice(0, MAX_KEY_LENGTH);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    words.push(key);
    if (words.length >= IGNORED_LIMIT) break;
  }
  return words;
}

/** Read a stored state; anything unexpected falls back to the default. */
export function normalizeProofingState(raw: unknown): ProofingState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PROOFING_STATE };
  const value = raw as Partial<ProofingState>;
  return {
    setting: normalizeSetting(value.setting),
    ignored: normalizeIgnored(value.ignored),
    dictionary: normalizeDictionaryWords(value.dictionary),
  };
}

/** Add an ignore; the list stays unique and inside its limit. */
export function withIgnoredWord(state: ProofingState, key: string): ProofingState {
  const word = key.trim().toLowerCase().slice(0, MAX_KEY_LENGTH);
  if (!word || state.ignored.includes(word)) return state;
  return {
    ...state,
    ignored: [...state.ignored, word].slice(-IGNORED_LIMIT),
  };
}

/**
 * The language the rules run in.
 *
 * `auto` detects the language of the document and falls back to the language
 * of the interface when the text does not decide the question; `off` returns
 * `null`, and nothing is checked.
 */
export function resolveProofLanguage(
  setting: ProofLanguageSetting,
  text: string,
  fallback: ProofLanguage,
): ProofLanguage | null {
  if (setting === 'off') return null;
  if (setting === 'en' || setting === 'de') return setting;
  return detectLanguage(text) ?? fallback;
}
