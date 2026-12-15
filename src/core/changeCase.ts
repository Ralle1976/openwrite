/**
 * Change Case utility: transform text to UPPER, lower, or Title Case.
 */

import type { Command } from '@tiptap/core';

export type CaseMode = 'upper' | 'lower' | 'title';

/** Convert a string to the specified case. */
export function changeCase(text: string, mode: CaseMode): string {
  switch (mode) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return toTitleCase(text);
    default:
      return text;
  }
}

/** Convert to Title Case (capitalize first letter of each word, except small words). */
function toTitleCase(text: string): string {
  const smallWords = new Set([
    'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'if', 'in',
    'nor', 'of', 'on', 'or', 'so', 'the', 'to', 'up', 'yet',
    'with', 'via', 'vs', 'etc', 'e.g', 'i.e',
  ]);

  return text
    .toLowerCase()
    .split(/(\s+)/) // Keep whitespace
    .map((word, index) => {
      if (!word.trim()) return word; // Preserve whitespace
      // First and last word always capitalized
      if (index === 0 || index === text.split(/(\s+)/).length - 1) {
        return capitalize(word);
      }
      // Small words not capitalized (unless first/last)
      if (smallWords.has(word.toLowerCase())) {
        return word.toLowerCase();
      }
      return capitalize(word);
    })
    .join('');
}

function capitalize(word: string): string {
  // Handle words with apostrophes (e.g., "don't" -> "Don't")
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** TipTap command that rewrites the selected text in the given case. */
export function changeCaseCommand(mode: CaseMode): Command {
  return ({ state, dispatch }) => {
    const { from, to, empty } = state.selection;
    if (empty) return false;

    const text = state.doc.textBetween(from, to, ' ');
    if (dispatch) {
      // `insertText` keeps the marks of the replaced text, so a bold word
      // stays bold when only its case changes.
      dispatch(state.tr.insertText(changeCase(text, mode), from, to));
    }
    return true;
  };
}