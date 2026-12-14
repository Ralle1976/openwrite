/**
 * Schreibprüfung — the personal dictionary of the writer.
 *
 * The dictionary is the persistent half of the words that are left alone: the
 * words the writer owns (names, trade terms) come back in every session, and
 * the writer can carry them to another machine as a small JSON file. It lives
 * in the browser only — nothing leaves the machine.
 */

/** The words the writer owns, kept so they survive a session. */
export interface ProofingDictionary {
  /** The marker of an OpenWrite dictionary file. */
  kind: 'openwrite-dictionary';
  version: 1;
  /** Lower-cased words, unique, in the order the writer added them. */
  words: string[];
}

/** More dictionary words than this are not stored. */
export const MAX_DICTIONARY_WORDS = 2000;

/** The longest word a dictionary entry may carry. */
const MAX_WORD_LENGTH = 120;

/** A dictionary file bigger than this is not read. */
export const MAX_DICTIONARY_FILE_BYTES = 1024 * 1024;

/** The file an export writes; the marker decides whether an import is one. */
export const DICTIONARY_FILE_KIND = 'openwrite-dictionary';

/** The name an exported dictionary carries. */
export const DICTIONARY_FILENAME = 'openwrite-dictionary.json';

/** Keep a word the way the dictionary stores it, or `null` when it is no word. */
function cleanWord(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const word = raw.trim().toLowerCase().slice(0, MAX_WORD_LENGTH);
  return word || null;
}

/** The words of a raw list; anything unexpected falls away, doubles stay out. */
export function normalizeDictionaryWords(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const words: string[] = [];
  for (const entry of raw) {
    const word = cleanWord(entry);
    if (!word || seen.has(word)) continue;
    seen.add(word);
    words.push(word);
    if (words.length >= MAX_DICTIONARY_WORDS) break;
  }
  return words;
}

/** Add a word; the list stays unique and inside its limit. */
export function withDictionaryWord(words: string[], raw: string): string[] {
  const word = cleanWord(raw);
  if (!word || words.includes(word)) return words;
  return [...words, word].slice(-MAX_DICTIONARY_WORDS);
}

/** Drop a word; a word the list does not carry leaves the list as it is. */
export function withoutDictionaryWord(words: string[], raw: string): string[] {
  const word = cleanWord(raw);
  if (!word) return words;
  return words.filter((entry) => entry !== word);
}

/**
 * The dictionary as a file: sorted words, fixed order of the fields, so the
 * same dictionary always writes the same bytes.
 */
export function serializeDictionary(words: string[]): string {
  return JSON.stringify({
    kind: DICTIONARY_FILE_KIND,
    version: 1,
    words: [...words].sort(),
  });
}

/**
 * The words of a dictionary file; anything that is not an OpenWrite dictionary
 * throws instead of being half-read.
 */
export function parseDictionary(raw: string): string[] {
  if (raw.length > MAX_DICTIONARY_FILE_BYTES) {
    throw new Error('dictionaryTooLarge');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('dictionaryInvalid');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('dictionaryInvalid');
  const value = parsed as { kind?: unknown; version?: unknown; words?: unknown };
  if (
    value.kind !== DICTIONARY_FILE_KIND ||
    value.version !== 1 ||
    !Array.isArray(value.words)
  ) {
    throw new Error('dictionaryInvalid');
  }
  return normalizeDictionaryWords(value.words);
}

/** The farthest two words may differ and still be named as a suggestion. */
export const MAX_SUGGESTION_DISTANCE = 2;

/** The suggestions named before the list is cut short. */
export const MAX_SUGGESTIONS = 5;

/**
 * The single-character edits between two words, stopped early once the words
 * are farther apart than the cap — a suggestion is never farther away.
 */
function editDistance(a: string, b: string, cap: number): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(
        previous[j]! + 1,
        row[j - 1]! + 1,
        previous[j - 1]! + cost,
      );
      row.push(value);
      if (value < best) best = value;
    }
    if (best > cap) return cap + 1;
    previous = row;
  }
  return previous[b.length]!;
}

/**
 * The words of the dictionary a misspelling may have meant, nearest first: a
 * word within the edit distance, its own spelling aside, ordered by the
 * distance and then by the word, and never more than a handful.
 */
export function suggestCorrections(
  words: string[],
  word: string,
  maxDist = MAX_SUGGESTION_DISTANCE,
): string[] {
  const key = word.trim().toLowerCase();
  if (!key || maxDist < 0) return [];
  const found: Array<{ word: string; distance: number }> = [];
  for (const candidate of words) {
    const lower = candidate.toLowerCase();
    if (lower === key) continue;
    const distance = editDistance(key, lower, maxDist);
    if (distance > maxDist) continue;
    found.push({ word: lower, distance });
  }
  return found
    .sort((a, b) => a.distance - b.distance || a.word.localeCompare(b.word))
    .slice(0, MAX_SUGGESTIONS)
    .map((entry) => entry.word);
}
