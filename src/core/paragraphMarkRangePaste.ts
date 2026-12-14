/**
 * Änderungsverfolgung — the paste rule over a range that reaches across
 * paragraphs.
 *
 * A paste over such a range takes the same road a Backspace does: the
 * replaced text stays as a pending deletion, the pasted text and the breaks
 * it carries are insertions — which is why the delete rules live next door in
 * `paragraphMarkRangeDelete.ts`; the helpers both rules share live in
 * `paragraphMarkRangeCore.ts`; the barrel `paragraphMarkRange.ts` re-exports
 * everything the plugin uses.
 */
import { Fragment, type MarkType, type Node, type Slice } from '@tiptap/pm/model';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { TextSelection } from '@tiptap/pm/state';
import {
  markParagraphChange,
  paragraphMarkAttrs,
  readParagraphMark,
  recordableBlock,
  type ParagraphMarkChange,
  type ParagraphMarkTools,
} from './paragraphMarks';
import { newChangeId } from './trackChanges';
import { restoreTail } from './paragraphMarkRangeCore';
import { strikeRange, trackedRangeDelete } from './paragraphMarkRangeDelete';

/**
 * Mark every text of a pasted slice as an insertion.
 *
 * A paragraph or a heading the slice carries is marked as an inserted break
 * the way Enter records one: the block keeps its content and carries the
 * attributes of a recorded break, each with a change of its own — rejecting
 * the paste then takes the paragraphs back out, accepting keeps them. Only a
 * block at the head of the slice carries a break mark: the breaks inside a
 * quote or a list are no paragraph marks of the document, so their text is
 * marked and their structure is not.
 */
export function markSliceAsInsertion(
  fragment: Fragment,
  mark: MarkType,
  author: string,
  date: string,
  changeId: string,
  blocks = true,
): Fragment {
  const children: Node[] = [];
  fragment.forEach((node) => {
    if (node.isText) {
      const existing = node.marks.find((candidate) => candidate.type === mark);
      if (existing) {
        children.push(node);
        return;
      }
      children.push(node.mark(mark.create({ changeId, author, date }).addToSet(node.marks)));
      return;
    }
    if (recordableBlock(node)) {
      const content = node.content.size > 0
        ? markSliceAsInsertion(node.content, mark, author, date, changeId, false)
        : node.content;
      // A slice that was marked once already keeps the change it carries.
      const recorded = blocks && readParagraphMark(node)?.kind !== 'insertion';
      children.push(
        recorded
          ? node.type.create(
            { ...node.attrs, ...paragraphMarkAttrs({ kind: 'insertion', changeId: newChangeId(), author, date }) },
            content,
          )
          : node.copy(content),
      );
      return;
    }
    // A quote, a list: the block itself is not a paragraph, only its text and
    // the structure the paste brings are new.
    children.push(node.content.size > 0
      ? node.copy(markSliceAsInsertion(node.content, mark, author, date, changeId, false))
      : node);
  });
  return Fragment.fromArray(children);
}

/**
 * The paste rule for a selection: the text the paste replaces is a pending
 * deletion, the pasted content is an insertion.
 *
 * The slice arrives already marked as an insertion (`markSliceAsInsertion`),
 * so the pasted paragraphs keep their breaks as changes; this rule keeps the
 * replaced range in the document and puts the pasted content in front of it —
 * a reviewer reads the new text first and the struck text behind it.
 */
export function trackedPaste(
  state: EditorState,
  slice: Slice,
  tools: ParagraphMarkTools,
): Transaction {
  const { doc, selection } = state;
  const { from, to } = selection;
  const tr = state.tr;
  let recorded = false;
  // The half of the split block behind the caret, when the split was made
  // here; the paste may take this half in, and with it the recorded break.
  let tail: { textStart: number; mark: ParagraphMarkChange } | null = null;

  // A paste at a collapsed caret cuts the block at the caret when it carries
  // whole blocks: the break the cut makes is an insertion of its own, so
  // rejecting the paste joins the block back. A slice open on both ends
  // continues the text and meets no break; a caret at a block boundary needs
  // no cut, because the breaks it leaves are the ones of the blocks around it.
  if (selection.empty) {
    const fullyOpen = slice.openStart > 0 && slice.openEnd > 0;
    const $caret = tr.doc.resolve(from);
    if (
      !fullyOpen &&
      $caret.depth === 1 &&
      recordableBlock($caret.parent) &&
      $caret.parentOffset > 0 &&
      $caret.parentOffset < $caret.parent.content.size
    ) {
      tr.split(from);
      markParagraphChange(tr, $caret.before(1), $caret.parent.attrs, {
        kind: 'insertion',
        changeId: newChangeId(),
        author: tools.author,
        date: tools.date,
      });
      if (slice.openEnd > 0) {
        const behind = readParagraphMark(tr.doc.resolve(from + 1).parent);
        if (behind) tail = { textStart: from + 2, mark: behind };
      }
      tr.setSelection(TextSelection.create(tr.doc, from));
    }
    tr.replaceSelection(slice);
    restoreTail(tr, tail);
    return tr;
  }

  if (!selection.empty && selection instanceof TextSelection) {
    const record = trackedRangeDelete(state, tools);
    if (record) {
      // The range rule ran against the same document, so its steps are put
      // into the transaction that carries the paste; the caret is set below.
      for (const step of record.steps) tr.step(step);
      recorded = true;
    } else {
      strikeRange(tr, doc, from, to, tools);
    }

    // A slice that does not merge at both of its edges arrives as whole
    // blocks. Left to the replace, ProseMirror splits the block at the caret
    // to make room and both halves inherit the recorded break of the range —
    // one break recorded on two blocks. The split is made here, so the halves
    // carry their own breaks: the break the paste cuts into the block is an
    // insertion of its own, and the recorded break stays behind the struck
    // tail. A slice open on both ends merges into the halves instead and is
    // left to the rule below. The caret is read in the document as it stands
    // now, so a range the rule took out whole (the text was this session's
    // own) makes no split at the end of its block.
    const fullyOpen = slice.openStart > 0 && slice.openEnd > 0;
    const $head = tr.doc.resolve(from);
    if (
      recorded &&
      !fullyOpen &&
      $head.depth === 1 &&
      recordableBlock($head.parent) &&
      $head.parentOffset > 0 &&
      $head.parentOffset < $head.parent.content.size
    ) {
      tr.split($head.pos);
      markParagraphChange(tr, $head.before(1), $head.parent.attrs, {
        kind: 'insertion',
        changeId: newChangeId(),
        author: tools.author,
        date: tools.date,
      });
      const behind = tr.doc.resolve($head.pos + 1);
      const mark = readParagraphMark(behind.parent);
      if (mark) tail = { textStart: $head.pos + 2, mark };
    }

    // The pasted content lands in front of the struck text; the text stays,
    // so the caret keeps its place at the head of the range — on the left of
    // the split, so a slice that merges at its start joins the head half.
    tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(from, -1)));
  }

  tr.replaceSelection(slice);

  // A slice open on its tail end lets the last pasted block take the tail of
  // the range in; the tail takes its recorded break back.
  restoreTail(tr, tail);

  // A slice that is open on both ends takes the head and the tail of the
  // range in: the break between the head and the pasted content is the one
  // the paste brings, and the break behind the pasted content is the one the
  // range took. The paragraph attributes of the merged blocks say the other
  // way round, so the two breaks are marked where they belong.
  if (
    recorded &&
    slice.openStart > 0 &&
    slice.openEnd > 0 &&
    slice.content.childCount > 1
  ) {
    const $head = tr.doc.resolve(from);
    if ($head.depth === 1) {
      const head = $head.parent;
      const headPos = $head.before(1);
      const headEnd = headPos + head.nodeSize;
      const behind = tr.doc.resolve(headEnd).nodeAfter;
      markParagraphChange(tr, headPos, head.attrs, {
        kind: 'insertion',
        changeId: newChangeId(),
        author: tools.author,
        date: tools.date,
      });
      // The last block of the file has no break behind it.
      if (behind && recordableBlock(behind) && headEnd + behind.nodeSize < tr.doc.content.size) {
        markParagraphChange(tr, headEnd, behind.attrs, {
          kind: 'deletion',
          changeId: newChangeId(),
          author: tools.author,
          date: tools.date,
        });
      }
    }
  }

  return tr;
}
