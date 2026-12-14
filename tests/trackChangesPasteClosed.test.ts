import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Fragment, Slice, type Node as PMNode } from '@tiptap/pm/model';
import { EditorState, TextSelection, type Transaction } from '@tiptap/pm/state';
import { readParagraphMark, type ParagraphMarkTools } from '../src/core/paragraphMarks';
import { markSliceAsInsertion, trackedPaste } from '../src/core/paragraphMarkRange';
import { applyAllDecisions, collectChanges } from '../src/core/trackChanges';
import { Deletion, Insertion } from '../src/extensions/trackChanges';
import { HeadingWithLayout, ParagraphWithLayout } from '../src/extensions/paragraphLayout';
import type { TipTapNode } from '../src/types/document';

const schema = getSchema([
  StarterKit.configure({ paragraph: false, heading: false }),
  ParagraphWithLayout,
  HeadingWithLayout,
  Insertion,
  Deletion,
]);
const insertion = schema.marks.insertion!;
const deletion = schema.marks.deletion!;

const AUTHOR = 'Ada';
const DATE = '2026-12-07T10:00:00.000Z';

const tools: ParagraphMarkTools = { insertion, deletion, author: AUTHOR, date: DATE };

const paragraph = (text: string): TipTapNode => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text }] : [],
});

const threeParagraphs = (): TipTapNode => ({
  type: 'doc',
  content: [paragraph('Alpha beta'), paragraph('Middle'), paragraph('Gamma delta')],
});

function selectionState(json: TipTapNode, from: number, to: number): EditorState {
  const doc = schema.nodeFromJSON(json);
  return EditorState.create({ schema, doc, selection: TextSelection.create(doc, from, to) });
}

/** The pasted 'X' and 'Y' as whole blocks, closed on the given edges. */
function closedSlice(openStart: number, openEnd: number): Slice {
  const pasted = Fragment.fromArray([
    schema.nodeFromJSON(paragraph('X')),
    schema.nodeFromJSON(paragraph('Y')),
  ]);
  return new Slice(markSliceAsInsertion(pasted, insertion, AUTHOR, DATE, 'c-paste'), openStart, openEnd);
}

/** The break of every block: kind@changeId, or '-' for an unmarked block. */
function breakMarks(doc: PMNode): string[] {
  const marks: string[] = [];
  for (let index = 0; index < doc.childCount; index += 1) {
    const mark = readParagraphMark(doc.child(index));
    marks.push(mark ? `${mark.kind}@${mark.changeId}` : '-');
  }
  return marks;
}

/** A transaction over a document that a rule just built. */
function transactionOver(doc: PMNode): Transaction {
  return EditorState.create({ schema, doc }).tr;
}

describe('Paste of a slice that arrives in whole blocks', () => {
  const midRange = () => selectionState(threeParagraphs(), 5, 16);

  it('records one break per cut, not the recorded break twice', () => {
    const tr = trackedPaste(midRange(), closedSlice(0, 0), tools);
    const marks = breakMarks(tr.doc);

    // 'Alph' | X | Y | 'a beta': the head half and the two pasted blocks carry
    // the breaks the paste brings, the struck tail keeps the recorded break.
    expect(marks).toEqual([
      expect.stringMatching(/^insertion@/),
      expect.stringMatching(/^insertion@/),
      expect.stringMatching(/^insertion@/),
      expect.stringMatching(/^deletion@/),
      '-',
      '-',
    ]);
    // No change id sits on two blocks — the review panel would otherwise read
    // one change at two places.
    const ids = marks.filter((entry) => entry !== '-').map((entry) => entry.split('@')[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps the recorded break on the whole block when the caret stands at its start', () => {
    const tr = trackedPaste(selectionState(threeParagraphs(), 1, 16), closedSlice(0, 0), tools);
    const marks = breakMarks(tr.doc);
    expect(marks).toEqual([
      expect.stringMatching(/^insertion@/),
      expect.stringMatching(/^insertion@/),
      expect.stringMatching(/^deletion@/),
      '-',
      '-',
    ]);
  });

  it('keeps the recorded break on the whole block when the caret stands at its end', () => {
    const tr = trackedPaste(selectionState(threeParagraphs(), 11, 16), closedSlice(0, 0), tools);
    const marks = breakMarks(tr.doc);
    expect(marks).toEqual([
      expect.stringMatching(/^deletion@/),
      expect.stringMatching(/^insertion@/),
      expect.stringMatching(/^insertion@/),
      '-',
      '-',
    ]);
  });

  it('merges the head half with the paste when the slice is closed behind', () => {
    // Open at the start, the slice's first block joins the head half.
    const tr = trackedPaste(midRange(), closedSlice(1, 0), tools);
    const marks = breakMarks(tr.doc);

    expect(tr.doc.child(0).textContent).toBe('AlphX');
    expect(marks).toEqual([
      expect.stringMatching(/^insertion@/),
      expect.stringMatching(/^insertion@/),
      expect.stringMatching(/^deletion@/),
      '-',
      '-',
    ]);
    const ids = marks.filter((entry) => entry !== '-').map((entry) => entry.split('@')[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps the recorded break behind the tail when the slice is closed ahead', () => {
    // Open at the end, the slice's last block faces the struck tail; the
    // recorded break stays where the range put it.
    const tr = trackedPaste(midRange(), closedSlice(0, 1), tools);
    const marks = breakMarks(tr.doc);

    expect(marks).toEqual([
      expect.stringMatching(/^insertion@/),
      expect.stringMatching(/^insertion@/),
      expect.stringMatching(/^insertion@/),
      expect.stringMatching(/^deletion@/),
      '-',
      '-',
    ]);
    const ids = marks.filter((entry) => entry.startsWith('deletion@'));
    expect(ids).toHaveLength(1);
  });

  it('accepting the paste keeps the pasted paragraphs and takes the struck range out', () => {
    const tr = trackedPaste(midRange(), closedSlice(0, 0), tools);
    const accepted = transactionOver(tr.doc);
    applyAllDecisions(accepted, tr.doc, 'accept', insertion, deletion);

    expect(accepted.doc.childCount).toBe(5);
    expect(accepted.doc.child(0).textContent).toBe('Alph');
    expect(accepted.doc.child(1).textContent).toBe('X');
    expect(accepted.doc.child(2).textContent).toBe('Y');
    expect(accepted.doc.child(3).textContent).toBe('dle');
    expect(accepted.doc.child(4).textContent).toBe('Gamma delta');
    expect(collectChanges(accepted.doc, insertion, deletion)).toHaveLength(0);
  });

  it('rejecting the paste brings the document of before the paste back', () => {
    const tr = trackedPaste(midRange(), closedSlice(0, 0), tools);
    const rejected = transactionOver(tr.doc);
    applyAllDecisions(rejected, tr.doc, 'reject', insertion, deletion);

    expect(rejected.doc.childCount).toBe(3);
    expect(rejected.doc.child(0).textContent).toBe('Alpha beta');
    expect(rejected.doc.child(1).textContent).toBe('Middle');
    expect(rejected.doc.child(2).textContent).toBe('Gamma delta');
    expect(collectChanges(rejected.doc, insertion, deletion)).toHaveLength(0);
  });
});

describe('Paste at a collapsed caret inside a paragraph', () => {
  const midCaret = () => selectionState(threeParagraphs(), 5, 5);

  it('records the split the paste cuts into the block', () => {
    const tr = trackedPaste(midCaret(), closedSlice(0, 0), tools);
    const marks = breakMarks(tr.doc);

    // 'Alph' | X | Y | 'a beta': the head half carries the break the split
    // cut, the pasted blocks carry their own.
    expect(tr.doc.childCount).toBe(6);
    expect(tr.doc.child(0).textContent).toBe('Alph');
    expect(tr.doc.child(3).textContent).toBe('a beta');
    expect(marks[0]).toMatch(/^insertion@/);
    const ids = marks.filter((entry) => entry !== '-').map((entry) => entry.split('@')[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('rejecting the paste joins the paragraph it was cut from', () => {
    const tr = trackedPaste(midCaret(), closedSlice(0, 0), tools);
    const rejected = transactionOver(tr.doc);
    applyAllDecisions(rejected, tr.doc, 'reject', insertion, deletion);

    expect(rejected.doc.childCount).toBe(3);
    expect(rejected.doc.child(0).textContent).toBe('Alpha beta');
    expect(collectChanges(rejected.doc, insertion, deletion)).toHaveLength(0);
  });

  it('accepting the paste keeps the split the writer made', () => {
    const tr = trackedPaste(midCaret(), closedSlice(0, 0), tools);
    const accepted = transactionOver(tr.doc);
    applyAllDecisions(accepted, tr.doc, 'accept', insertion, deletion);

    expect(accepted.doc.childCount).toBe(6);
    expect(accepted.doc.child(0).textContent).toBe('Alph');
    expect(accepted.doc.child(1).textContent).toBe('X');
    expect(accepted.doc.child(2).textContent).toBe('Y');
    expect(accepted.doc.child(3).textContent).toBe('a beta');
  });

  it('leaves a paste at the start or the end of a block without a split', () => {
    const atStart = trackedPaste(selectionState(threeParagraphs(), 1, 1), closedSlice(0, 0), tools);
    expect(atStart.doc.childCount).toBe(5);
    expect(breakMarks(atStart.doc).filter((entry) => entry !== '-')).toHaveLength(2);

    const atEnd = trackedPaste(selectionState(threeParagraphs(), 11, 11), closedSlice(0, 0), tools);
    expect(atEnd.doc.childCount).toBe(5);
    expect(breakMarks(atEnd.doc).filter((entry) => entry !== '-')).toHaveLength(2);
  });

  it('marks the break behind the merged head when the slice is open at its start', () => {
    const tr = trackedPaste(midCaret(), closedSlice(1, 0), tools);
    expect(tr.doc.child(0).textContent).toBe('AlphX');
    expect(breakMarks(tr.doc)[0]).toMatch(/^insertion@/);

    const rejected = transactionOver(tr.doc);
    applyAllDecisions(rejected, tr.doc, 'reject', insertion, deletion);
    expect(rejected.doc.child(0).textContent).toBe('Alpha beta');
    expect(rejected.doc.childCount).toBe(3);
  });

  it('keeps a paste of plain text a plain text paste', () => {
    const textOnly = new Slice(Fragment.fromArray([
      schema.nodeFromJSON(paragraph('X')),
    ]), 1, 1);
    const tr = trackedPaste(midCaret(), new Slice(
      markSliceAsInsertion(textOnly.content, insertion, AUTHOR, DATE, 'c-text'),
      1,
      1,
    ), tools);
    expect(tr.doc.childCount).toBe(3);
    expect(tr.doc.child(0).textContent).toBe('AlphXa beta');
  });
});
