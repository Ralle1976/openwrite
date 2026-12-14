/**
 * Änderungsverfolgung — the paragraph mark as a tracked change.
 *
 * A paragraph mark is not text, so the change marks cannot ride on it. The
 * paragraph carries the change instead: attributes that say the break between
 * this paragraph and the next one is a tracked insertion or a tracked
 * deletion. Enter keeps the text of both paragraphs and marks the break of
 * the left one as inserted; a join across the boundary marks the break as
 * deleted and keeps both paragraphs in the document until the change is
 * resolved. Word writes the same thing as `w:ins`/`w:del` inside the run
 * properties of the paragraph mark (`w:pPr/w:rPr`).
 *
 * A heading carries its mark the same way: the break behind a heading is
 * recorded on the heading, and resolving a deleted break folds the block
 * behind it into the heading, which keeps what it is.
 *
 * The rules here are the ones the editing keys run through; the plugin calls
 * them with the state of the editor, and every test in the suite drives them
 * against a real editor state without a browser.
 */
import type { MarkType, Node } from '@tiptap/pm/model';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { TextSelection } from '@tiptap/pm/state';
import { newChangeId } from './trackChanges';

/** What happened to the paragraph mark. */
export type ParagraphMarkKind = 'insertion' | 'deletion';

/** The change the mark of a paragraph carries. */
export interface ParagraphMarkChange {
  kind: ParagraphMarkKind;
  changeId: string;
  author: string;
  date: string;
}

/** The attributes the paragraph reads the change of its mark from. */
export function readParagraphMark(
  node: { attrs?: Record<string, unknown> | null },
): ParagraphMarkChange | null {
  const kind = node.attrs?.markChangeKind;
  if (kind !== 'insertion' && kind !== 'deletion') return null;
  return {
    kind,
    changeId: String(node.attrs?.markChangeId ?? ''),
    author: String(node.attrs?.markChangeAuthor ?? ''),
    date: String(node.attrs?.markChangeDate ?? ''),
  };
}

/** The plain attributes a paragraph JSON carries for its marked break. */
export function paragraphMarkAttrs(change: ParagraphMarkChange): Record<string, string> {
  return {
    markChangeKind: change.kind,
    markChangeId: change.changeId,
    markChangeAuthor: change.author,
    markChangeDate: change.date,
  };
}

/** Write the change of a mark onto the paragraph at the given position. */
export function markParagraphChange(
  tr: Transaction,
  pos: number,
  current: Record<string, unknown>,
  change: ParagraphMarkChange,
): void {
  tr.setNodeMarkup(pos, undefined, { ...current, ...paragraphMarkAttrs(change) });
}

/** Drop the change of the mark; the break becomes an ordinary one. */
export function clearParagraphMark(tr: Transaction, pos: number): void {
  const node = tr.doc.nodeAt(pos);
  const attrs = { ...(node?.attrs ?? {}) };
  delete attrs.markChangeKind;
  delete attrs.markChangeId;
  delete attrs.markChangeAuthor;
  delete attrs.markChangeDate;
  tr.setNodeMarkup(pos, undefined, attrs);
}

/** True for a block whose break the rules record: a paragraph or a heading. */
export function recordableBlock(node: Node): boolean {
  return node.type.name === 'paragraph' || node.type.name === 'heading';
}

/** The pieces the rules need from the schema of the editor. */
export interface ParagraphMarkTools {
  insertion: MarkType;
  deletion: MarkType;
  author: string;
  date: string;
}

function newChange(tools: ParagraphMarkTools): ParagraphMarkChange {
  return { kind: 'deletion', changeId: newChangeId(), author: tools.author, date: tools.date };
}

/**
 * True when the caret stands in a block the rules may record: a paragraph or
 * a heading directly inside the document. Blocks inside a list item, a table
 * cell or a quote keep their ordinary behaviour.
 */
function inRecordableParagraph(state: { doc: Node; selection: EditorState['selection'] }): boolean {
  const { selection } = state;
  if (!selection.empty) return false;
  const $pos = selection.$from;
  return $pos.depth === 1 && recordableBlock($pos.parent);
}

/**
 * The Enter rule: the text of the paragraph splits, and the break of the left
 * half is the new, tracked insertion. Every recorded break is a change of its
 * own, the way Word lists one revision per paragraph mark.
 */
export function trackedParagraphSplit(state: EditorState, tools: ParagraphMarkTools): Transaction | null {
  if (!inRecordableParagraph(state)) return null;
  const { $from } = state.selection;
  const paragraphStart = $from.before(1);
  const paragraph = $from.parent;

  const tr = state.tr;
  tr.split($from.pos, 1);
  markParagraphChange(tr, paragraphStart, paragraph.attrs, {
    kind: 'insertion',
    changeId: newChangeId(),
    author: tools.author,
    date: tools.date,
  });

  // The caret moves into the new paragraph, right behind the recorded break.
  const left = tr.doc.resolve(paragraphStart).nodeAfter;
  const boundary = paragraphStart + (left?.nodeSize ?? 1);
  tr.setSelection(TextSelection.near(tr.doc.resolve(boundary + 1), 1));
  return tr;
}

/**
 * The Backspace rule at a paragraph boundary: the caret stands at the start of
 * a paragraph, so the join would remove the mark of the paragraph before.
 * Instead the break becomes a tracked deletion and both paragraphs stay.
 */
export function trackedParagraphJoinBackward(state: EditorState, tools: ParagraphMarkTools): Transaction | null {
  if (!inRecordableParagraph(state)) return null;
  const { doc, selection } = state;
  const { $from } = selection;
  if ($from.parentOffset !== 0) return null;

  const previous = doc.resolve($from.pos - 1).nodeBefore;
  // A break into a heading is recorded on the heading like one into a
  // paragraph — the block whose mark goes away keeps what it is.
  if (!previous || !recordableBlock(previous)) {
    return null;
  }
  const previousPos = $from.pos - 1 - previous.nodeSize;
  const recorded = readParagraphMark(previous);

  const tr = state.tr;
  if (recorded?.kind === 'deletion') {
    // The break is already pending as deleted: it counts as gone, so the
    // next Backspace strikes the last character of the paragraph before.
    if (previous.content.size === 0) return tr;
    const end = previousPos + previous.nodeSize - 1;
    tr.removeMark(end - 1, end, tools.insertion);
    tr.addMark(end - 1, end, tools.deletion.create(newChange(tools)));
    tr.setSelection(TextSelection.near(tr.doc.resolve(end - 1)));
    return tr;
  }

  markParagraphChange(tr, previousPos, previous.attrs, {
    kind: 'deletion',
    changeId: newChangeId(),
    author: tools.author,
    date: tools.date,
  });
  return tr;
}

/**
 * The Delete rule at a paragraph boundary: the caret stands at the end of a
 * paragraph, so the join would remove the mark of this very paragraph.
 * The same rule as Backspace, seen from the other side of the break.
 */
export function trackedParagraphJoinForward(state: EditorState, tools: ParagraphMarkTools): Transaction | null {
  if (!inRecordableParagraph(state)) return null;
  const { doc, selection } = state;
  const { $from } = selection;
  if ($from.parentOffset !== $from.parent.content.size) return null;

  const boundary = $from.after(1);
  const next = doc.resolve(boundary).nodeAfter;
  if (!next || !recordableBlock(next)) return null;
  const recorded = readParagraphMark($from.parent);

  const tr = state.tr;
  if (recorded?.kind === 'deletion') {
    // The break is already pending as deleted: the next Delete strikes the
    // first character of the paragraph behind the break.
    if (next.content.size === 0) return tr;
    tr.removeMark(boundary + 1, boundary + 2, tools.insertion);
    tr.addMark(boundary + 1, boundary + 2, tools.deletion.create(newChange(tools)));
    tr.setSelection(TextSelection.near(tr.doc.resolve(boundary + 1)));
    return tr;
  }

  markParagraphChange(tr, $from.before(1), $from.parent.attrs, {
    kind: 'deletion',
    changeId: newChangeId(),
    author: tools.author,
    date: tools.date,
  });
  return tr;
}

/**
 * Resolve the change of a paragraph mark: accepting keeps what the writer
 * meant, rejecting brings the break back.
 *
 * A merge needs a block behind the boundary. The recorded end of the block may
 * be stale by the time the change is resolved: a range records the text of the
 * same block as a change of its own, and the decisions that run before this one
 * take that text out, so the end is read from the block that is still there.
 * A block that is not a paragraph or a heading directly inside the document —
 * a quoted paragraph, a paragraph of a list — cannot be joined by these rules;
 * its mark dissolves into an ordinary break, which is what the writer sees.
 */
export function resolveParagraphMark(
  tr: Transaction,
  change: { kind: ParagraphMarkKind; from: number; to: number },
  decision: 'accept' | 'reject',
): void {
  const before = tr.doc.nodeAt(change.from);
  // The block itself is gone: a decision of the same range took it along with
  // the break, so there is nothing left to resolve.
  if (!before) return;
  const end = change.from + before.nodeSize;

  // A break the writer inserted comes back out on reject, a break the writer
  // deleted becomes real on accept; every other pair of kind and decision
  // brings the break back.
  const merges = (change.kind === 'insertion') === (decision === 'reject');
  const $before = tr.doc.resolve(change.from);
  const after = $before.parent === tr.doc ? tr.doc.resolve(end).nodeAfter : null;
  if (merges && after && recordableBlock(after)) {
    if (before.type !== after.type) {
      // A heading and a paragraph are not joinable as siblings: the block
      // behind the boundary moves into the block before, which keeps what it
      // is — a marked heading takes the paragraph behind it in.
      tr.replaceWith(
        change.from,
        end + after.nodeSize,
        before.type.createChecked(before.attrs, before.content.append(after.content)),
      );
    } else {
      tr.join(end, 1);
    }
  }
  // The join keeps the attributes of the paragraph before the boundary, so
  // the mark of the resolved change would survive the merge as a ghost — it
  // is dropped from the surviving paragraph either way.
  clearParagraphMark(tr, change.from);
}
