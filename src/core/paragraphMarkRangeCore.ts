/**
 * Änderungsverfolgung — helpers shared by the range rules.
 *
 * The range rules live in `paragraphMarkRangeDelete.ts` (Backspace and strike)
 * and `paragraphMarkRangePaste.ts` (the paste rule); the tail bookkeeping that
 * both paths need to keep a recorded break on the half of a split block sits
 * here so neither rule carries a private copy.
 *
 * The rules of a single break live in `paragraphMarks.ts`; the barrel
 * `paragraphMarkRange.ts` re-exports the rules the plugin uses.
 */
import type { Transaction } from '@tiptap/pm/state';
import {
  markParagraphChange,
  readParagraphMark,
  recordableBlock,
  type ParagraphMarkChange,
} from './paragraphMarks';

/**
 * The tail of a split takes its recorded break back after a paste that is
 * open at its end: the merge keeps the attributes of the pasted block, and
 * the break the tail carried would be lost with them.
 */
export function restoreTail(
  tr: Transaction,
  tail: { textStart: number; mark: ParagraphMarkChange } | null,
): void {
  if (!tail) return;
  const $tail = tr.doc.resolve(tr.mapping.map(tail.textStart));
  if ($tail.depth === 1 && recordableBlock($tail.parent)) {
    const mark = readParagraphMark($tail.parent);
    if (!mark || mark.changeId !== tail.mark.changeId) {
      markParagraphChange(tr, $tail.before(1), $tail.parent.attrs, tail.mark);
    }
  }
}
