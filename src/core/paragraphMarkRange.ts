/**
 * Änderungsverfolgung — a selection that reaches across paragraphs.
 *
 * Barrel: the range rules are split into three modules so each stays under
 * the 300-line governance limit — the delete rules, the paste rule, and the
 * helpers they share. No import path breaks: this file re-exports the same
 * names the module carried before the split.
 */
export { restoreTail } from './paragraphMarkRangeCore';
export { markSliceAsInsertion, trackedPaste } from './paragraphMarkRangePaste';
export { strikeRange, trackedRangeDelete } from './paragraphMarkRangeDelete';
