/**
 * AT-E33 — a block that allows no marks keeps its text.
 *
 * AT-E33 documents that a code block keeps its text under the tracking
 * "because it can carry no revision". The boundaries suite pins the ranges of
 * paragraphs and headings; this file pins the sentence about the one block the
 * recording cannot write into: the rule declines it, the strike cannot hold,
 * and a range reaching over it leaves it untouched.
 */
import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { type Node as PMNode } from '@tiptap/pm/model';
import { EditorState, TextSelection, type Transaction } from '@tiptap/pm/state';
import { readParagraphMark, type ParagraphMarkTools } from '../src/core/paragraphMarks';
import { strikeRange, trackedRangeDelete } from '../src/core/paragraphMarkRange';
import { applyAllDecisions, collectChanges, rangeFullyMarked } from '../src/core/trackChanges';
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
const DATE = '2026-12-08T10:00:00.000Z';

const tools: ParagraphMarkTools = {
  insertion,
  deletion,
  author: AUTHOR,
  date: DATE,
};

const paragraph = (text: string): TipTapNode => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text }] : [],
});

/** 'Alpha beta' (text 1..11), the code block 'const x' (text 13..20) and the heading 'Gamma' (text 22..27). */
const withCodeBlock = (): TipTapNode => ({
  type: 'doc',
  content: [
    paragraph('Alpha beta'),
    { type: 'codeBlock', content: [{ type: 'text', text: 'const x' }] },
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Gamma' }] },
  ],
});

function docFrom(json: TipTapNode): PMNode {
  return schema.nodeFromJSON(json);
}

function selectionState(json: TipTapNode, from: number, to: number): EditorState {
  const doc = docFrom(json);
  return EditorState.create({ schema, doc, selection: TextSelection.create(doc, from, to) });
}

/** A transaction over a document that a rule just built. */
function transactionOver(doc: PMNode): Transaction {
  return EditorState.create({ schema, doc }).tr;
}

const changeTexts = (doc: PMNode): string[] =>
  collectChanges(doc, insertion, deletion).map((change) => change.text);

describe('Änderungsverfolgung — ein Code-Block trägt keine Revision', () => {
  it('declines the rule for a selection inside a code block', () => {
    const state = selectionState(withCodeBlock(), 14, 19);
    // A code block carries no paragraph mark, so the range rule keeps its
    // hands off and the ordinary rules of the plugin decide.
    expect(trackedRangeDelete(state, tools)).toBeNull();
  });

  it('cannot strike the text of a code block', () => {
    const state = selectionState(withCodeBlock(), 14, 19);
    const tr = state.tr;
    strikeRange(tr, state.doc, 14, 19, tools);
    // The mark does not hold on code text: the block keeps its text and no
    // change is recorded, so a second Backspace cannot take it for good.
    expect(tr.doc.textContent).toBe('Alpha betaconst xGamma');
    expect(tr.doc.child(1).child(0).marks).toHaveLength(0);
    expect(rangeFullyMarked(tr.doc, 14, 19, deletion)).toBe(false);
    expect(collectChanges(tr.doc, insertion, deletion)).toHaveLength(0);
  });

  it('leaves the code block of a range untouched while the ends are struck', () => {
    // 'Alph|a beta' … code block … 'Gam|ma': the range reaches over the code
    // block, but only the paragraph and the heading carry the strike.
    const state = selectionState(withCodeBlock(), 5, 24);
    const tr = trackedRangeDelete(state, tools)!;
    expect(tr).not.toBeNull();
    expect(tr.doc.textContent).toBe('Alpha betaconst xGamma');

    const codeText = tr.doc.child(1).child(0);
    expect(codeText.marks).toHaveLength(0);
    // The code block has no break to record, so accepting the range folds
    // nothing into it and its text survives the review whole.
    expect(readParagraphMark(tr.doc.child(1))).toBeNull();
    expect(changeTexts(tr.doc)).toContain('a beta');
    expect(changeTexts(tr.doc)).toContain('Ga');
    expect(changeTexts(tr.doc).every((text) => !text.includes('const'))).toBe(true);

    const accepted = transactionOver(tr.doc);
    applyAllDecisions(accepted, tr.doc, 'accept', insertion, deletion);
    expect(accepted.doc.textContent).toContain('const x');
  });
});
