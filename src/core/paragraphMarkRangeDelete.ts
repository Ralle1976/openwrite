/**
 * Änderungsverfolgung — the delete rules of a range that reaches across
 * paragraphs.
 *
 * Word records the breaks of a deletion, not only its text: a range from the
 * middle of one paragraph into another marks the tail, the head and every
 * break between them, so accepting the change folds the paragraphs the way
 * the break alone would, and rejecting brings every character back. The paste
 * rule of the same road lives in `paragraphMarkRangePaste.ts`; the helpers
 * both rules share live in `paragraphMarkRangeCore.ts`; the barrel
 * `paragraphMarkRange.ts` re-exports everything the plugin uses.
 */
import type { Node } from '@tiptap/pm/model';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { TextSelection } from '@tiptap/pm/state';
import {
  markParagraphChange,
  recordableBlock,
  type ParagraphMarkTools,
} from './paragraphMarks';
import { newChangeId, rangeFullyMarked } from './trackChanges';

/**
 * Strike a range of text as one change.
 *
 * A range this session inserted, or one that is already pending as deleted,
 * disappears for good — the way a second Backspace takes it. Every other
 * range stays in the document as a pending deletion with a change of its own.
 */
export function strikeRange(
  tr: Transaction,
  doc: Node,
  from: number,
  to: number,
  tools: ParagraphMarkTools,
): void {
  if (from >= to) return;
  if (
    rangeFullyMarked(doc, from, to, tools.insertion) ||
    rangeFullyMarked(doc, from, to, tools.deletion)
  ) {
    tr.delete(from, to);
    return;
  }
  tr.removeMark(from, to, tools.insertion);
  tr.addMark(
    from,
    to,
    tools.deletion.create({
      changeId: newChangeId(),
      author: tools.author,
      date: tools.date,
    }),
  );
}

/**
 * The Backspace/Delete rule for a selection that reaches across paragraphs.
 *
 * Null, when the recording does not apply: an empty selection, a selection
 * inside one block, or blocks that are not a paragraph or a heading directly
 * inside the document — the ordinary rules of the plugin keep those.
 */
export function trackedRangeDelete(state: EditorState, tools: ParagraphMarkTools): Transaction | null {
  const { doc, selection } = state;
  if (selection.empty) return null;

  const { $from, $to, from, to } = selection;
  // A selection of the whole document (`Ctrl+A`) hangs between the blocks,
  // not inside one of them: the index of the boundary names the block behind
  // it, so the rule reads both ends the same way.
  if ($from.depth > 1 || $to.depth > 1) return null;
  const startIndex = $from.index(0);
  const endIndex = $to.index(0);
  if (startIndex >= doc.childCount) return null;
  const startBlock = doc.child(startIndex);
  const endBlock = doc.child(Math.min(endIndex, doc.childCount - 1));
  // The end block only has to be a paragraph or a heading when its own break
  // can be taken — a selection that ends at the end of the document takes no
  // break of the last block, and its text is struck either way.
  if (
    startBlock === endBlock ||
    !recordableBlock(startBlock) ||
    (endIndex < doc.childCount - 1 && !recordableBlock(endBlock))
  ) {
    return null;
  }

  const tr = state.tr;

  // A range this session inserted whole disappears; a range of pending
  // deletions drops the deletion instead of piling a second one onto it.
  if (
    rangeFullyMarked(doc, from, to, tools.insertion) ||
    rangeFullyMarked(doc, from, to, tools.deletion)
  ) {
    tr.delete(from, to);
    return tr;
  }

  let pos = 0;
  for (let index = 0; index < doc.childCount; index += 1) {
    const block = doc.child(index);
    const after = pos + block.nodeSize;
    // The text the range takes out of this block is a deletion of its own.
    const textStart = Math.max(from, pos + 1);
    const textEnd = Math.min(to, after - 1);
    if (textEnd > textStart) {
      tr.removeMark(textStart, textEnd, tools.insertion);
      tr.addMark(
        textStart,
        textEnd,
        tools.deletion.create({
          changeId: newChangeId(),
          author: tools.author,
          date: tools.date,
        }),
      );
    }

    // The break behind this block is taken whole by the range: behind the
    // block the selection starts in and behind every block between the two
    // ends. The break behind the block the selection ends in goes only when
    // the selection ends where the block ends, and the last block of the
    // document has no break behind it at all. A block of another kind — a
    // quote, a list — has no paragraph mark to record.
    const atEnd =
      $to.depth === 1 && index === endIndex && endBlock.content.size > 0 && $to.parentOffset === endBlock.content.size;
    const taken = index >= startIndex && (index < endIndex || atEnd);
    if (taken && index < doc.childCount - 1 && recordableBlock(block)) {
      markParagraphChange(tr, pos, block.attrs, {
        kind: 'deletion',
        changeId: newChangeId(),
        author: tools.author,
        date: tools.date,
      });
    }
    pos = after;
  }

  // The caret stands before the struck text: the text is still there.
  tr.setSelection(TextSelection.near(tr.doc.resolve(from)));
  return tr;
}
