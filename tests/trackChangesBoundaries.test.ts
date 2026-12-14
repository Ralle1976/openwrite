import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Fragment, Slice, type Node as PMNode } from '@tiptap/pm/model';
import { AllSelection, EditorState, TextSelection, type Transaction } from '@tiptap/pm/state';
import { readParagraphMark, resolveParagraphMark, type ParagraphMarkTools } from '../src/core/paragraphMarks';
import {
  markSliceAsInsertion,
  strikeRange,
  trackedPaste,
  trackedRangeDelete,
} from '../src/core/paragraphMarkRange';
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

const tools: ParagraphMarkTools = {
  insertion,
  deletion,
  author: AUTHOR,
  date: DATE,
};

const markAttrs = (kind: string, changeId: string) => ({
  markChangeKind: kind,
  markChangeId: changeId,
  markChangeAuthor: AUTHOR,
  markChangeDate: DATE,
});

const paragraph = (text: string): TipTapNode => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text }] : [],
});

/**
 * Three blocks with a known layout: 'Alpha beta' (0..11), 'Middle' (11..18)
 * and 'Gamma delta' (18..30). A position inside a block is its text start
 * plus the offset.
 */
const threeParagraphs = (): TipTapNode => ({
  type: 'doc',
  content: [paragraph('Alpha beta'), paragraph('Middle'), paragraph('Gamma delta')],
});

function docFrom(json: TipTapNode): PMNode {
  return schema.nodeFromJSON(json);
}

function stateFrom(json: TipTapNode): EditorState {
  const doc = docFrom(json);
  return EditorState.create({ schema, doc, selection: TextSelection.create(doc, 1) });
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

const blockFragments = (fragment: Fragment): PMNode[] => {
  const nodes: PMNode[] = [];
  for (let index = 0; index < fragment.childCount; index += 1) nodes.push(fragment.child(index));
  return nodes;
};

describe('Grenzüberschreitende Selektion — die Aufzeichnung', () => {
  it('records the tail, the head and the break a range takes out of two paragraphs', () => {
    // 'Alph|a beta' … 'Midd|le': the range takes 'a bet', the whole of 'Midd'
    // and the break between the two paragraphs.
    const state = selectionState(threeParagraphs(), 5, 16);
    const tr = trackedRangeDelete(state, tools);
    expect(tr).not.toBeNull();

    // Nothing structural happens: the text stays, struck through.
    expect(tr!.doc.childCount).toBe(3);
    expect(tr!.doc.textContent).toBe('Alpha betaMiddleGamma delta');

    const changes = collectChanges(tr!.doc, insertion, deletion);
    expect(changes).toHaveLength(3);
    // One break and two stretches of text, each a change of its own.
    expect(changes.filter((change) => change.block)).toHaveLength(1);
    expect(new Set(changes.map((change) => change.changeId)).size).toBe(3);
    expect(changeTexts(tr!.doc).sort()).toEqual(['Mid', 'a beta', '¶']);
    // The caret stands before the struck text: it is still there.
    expect(tr!.selection.from).toBe(5);

    // Only the break behind the first paragraph is recorded, not the break of
    // the paragraph the range ends in.
    expect(readParagraphMark(tr!.doc.child(0))?.kind).toBe('deletion');
    expect(readParagraphMark(tr!.doc.child(1))).toBeNull();
  });

  it('records the break of a paragraph the range takes whole', () => {
    // Start of 'Middle' to the start of the next paragraph: the text goes
    // and the break behind it — the way a whole paragraph is selected.
    const state = selectionState(threeParagraphs(), 13, 21);
    const tr = trackedRangeDelete(state, tools)!;
    expect(readParagraphMark(tr.doc.child(1))?.kind).toBe('deletion');
    expect(tr.doc.childCount).toBe(3);
    expect(changeTexts(tr.doc).sort()).toEqual(['Middle', '¶']);

    const accepted = transactionOver(tr.doc);
    applyAllDecisions(accepted, tr.doc, 'accept', insertion, deletion);
    expect(accepted.doc.childCount).toBe(2);
    expect(accepted.doc.textContent).toBe('Alpha betaGamma delta');
  });

  it('records every break of a whole-document selection', () => {
    // Ctrl+A hangs between the blocks; every break inside the selection is a
    // deletion of its own, and accepting the changes folds the document into
    // one paragraph.
    const doc = docFrom(threeParagraphs());
    const state = EditorState.create({ schema, doc, selection: new AllSelection(doc) });
    const tr = trackedRangeDelete(state, tools)!;
    expect(tr.doc.childCount).toBe(3);
    expect(collectChanges(tr.doc, insertion, deletion).filter((change) => change.block)).toHaveLength(2);
    expect(changeTexts(tr.doc).filter((text) => text !== '¶').sort()).toEqual(['Alpha beta', 'Gamma delta', 'Middle']);

    const accepted = transactionOver(tr.doc);
    applyAllDecisions(accepted, tr.doc, 'accept', insertion, deletion);
    expect(accepted.doc.childCount).toBe(1);
    expect(accepted.doc.textContent).toBe('');
    expect(collectChanges(accepted.doc, insertion, deletion)).toHaveLength(0);

    const rejected = transactionOver(tr.doc);
    applyAllDecisions(rejected, tr.doc, 'reject', insertion, deletion);
    expect(rejected.doc.childCount).toBe(3);
    expect(rejected.doc.textContent).toBe('Alpha betaMiddleGamma delta');
    expect(collectChanges(rejected.doc, insertion, deletion)).toHaveLength(0);
  });

  it('leaves a selection inside one block to the ordinary rule', () => {
    const state = selectionState(threeParagraphs(), 2, 5);
    expect(trackedRangeDelete(state, tools)).toBeNull();
  });

  it('leaves a selection that starts in a list item to the ordinary rule', () => {
    const json: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'bulletList', content: [{ type: 'listItem', content: [paragraph('One')] }] },
        paragraph('Outside'),
      ],
    };
    const doc = docFrom(json);
    // Depth of the selection start inside the list item is more than one.
    const state = EditorState.create({ schema, doc, selection: TextSelection.create(doc, 4, 12) });
    expect(trackedRangeDelete(state, tools)).toBeNull();
  });
});

describe('Grenzüberschreitende Selektion — die Auflösung', () => {
  it('accepting the recorded range folds the paragraphs the break alone would', () => {
    const state = selectionState(threeParagraphs(), 5, 16);
    const tr = trackedRangeDelete(state, tools)!;

    const accepted = transactionOver(tr.doc);
    const count = applyAllDecisions(accepted, tr.doc, 'accept', insertion, deletion);
    expect(count).toBe(3);
    // 'Alph' stays, the struck text is gone and the accepted break folds the
    // two paragraphs into one.
    expect(accepted.doc.childCount).toBe(2);
    expect(accepted.doc.textContent).toBe('AlphdleGamma delta');
    expect(collectChanges(accepted.doc, insertion, deletion)).toHaveLength(0);
  });

  it('rejecting the recorded range brings every character and break back', () => {
    const state = selectionState(threeParagraphs(), 5, 16);
    const tr = trackedRangeDelete(state, tools)!;

    const rejected = transactionOver(tr.doc);
    applyAllDecisions(rejected, tr.doc, 'reject', insertion, deletion);
    expect(rejected.doc.childCount).toBe(3);
    expect(rejected.doc.childCount).toBe(3);
    expect(rejected.doc.textContent).toBe('Alpha betaMiddleGamma delta');
    expect(collectChanges(rejected.doc, insertion, deletion)).toHaveLength(0);
  });

  it('accepts a marked break whose text was struck first', () => {
    // The range records the text of a block and its break as two changes; the
    // text is resolved first, so the break must not trust the end position it
    // was collected with.
    const json: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: markAttrs('deletion', 'c-break'),
          content: [
            {
              type: 'text',
              text: 'First',
              marks: [{ type: 'deletion', attrs: { changeId: 'c-text', author: AUTHOR, date: DATE } }],
            },
          ],
        },
        paragraph('Second'),
      ],
    };
    const state = stateFrom(json);
    const accepted = state.tr;
    applyAllDecisions(accepted, state.doc, 'accept', insertion, deletion);
    expect(accepted.doc.childCount).toBe(1);
    expect(accepted.doc.textContent).toBe('Second');
    expect(readParagraphMark(accepted.doc.child(0))).toBeNull();
  });

  it('dissolves a deleted break in front of a list instead of merging', () => {
    const json: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: markAttrs('deletion', 'c-break'), content: [{ type: 'text', text: 'Lead' }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [paragraph('Item')] }] },
      ],
    };
    const state = stateFrom(json);
    const accepted = state.tr;
    // A paragraph and a list are not joinable: the break opens instead of
    // taking the list into the paragraph, and nothing throws.
    applyAllDecisions(accepted, state.doc, 'accept', insertion, deletion);
    expect(accepted.doc.childCount).toBe(2);
    expect(accepted.doc.child(0).type.name).toBe('paragraph');
    expect(accepted.doc.child(1).type.name).toBe('bulletList');
    expect(readParagraphMark(accepted.doc.child(0))).toBeNull();
  });

  it('resolves the mark of the last block, which has no break behind it', () => {
    const json: TipTapNode = {
      type: 'doc',
      content: [{ type: 'paragraph', attrs: markAttrs('insertion', 'c-end'), content: [{ type: 'text', text: 'Last' }] }],
    };
    const state = stateFrom(json);
    for (const decision of ['accept', 'reject'] as const) {
      const tr = state.tr;
      applyAllDecisions(tr, state.doc, decision, insertion, deletion);
      expect(tr.doc.childCount).toBe(1);
      expect(tr.doc.textContent).toBe('Last');
      expect(readParagraphMark(tr.doc.child(0))).toBeNull();
    }
  });

  it('dissolves a break whose block is gone instead of merging', () => {
    // A collected change can outlive its block when a decision of the same
    // range took it: the resolution must not throw and must not touch the
    // document. The end of the document carries no block at all.
    const state = stateFrom(threeParagraphs());
    const tr = state.tr;
    expect(() =>
      resolveParagraphMark(
        tr,
        { kind: 'deletion', from: state.doc.content.size, to: state.doc.content.size },
        'accept',
      ),
    ).not.toThrow();
    expect(tr.doc.toJSON()).toEqual(state.doc.toJSON());
  });
});

describe('Grenzüberschreitende Selektion — das Einfügen', () => {
  it('marks the text and the breaks of a pasted slice as insertions', () => {
    const slice = Fragment.fromArray([schema.nodeFromJSON(paragraph('X')), schema.nodeFromJSON(paragraph('Y'))]);
    const marked = markSliceAsInsertion(slice, insertion, AUTHOR, DATE, 'c-paste');

    const nodes = blockFragments(marked);
    expect(nodes).toHaveLength(2);
    // Every block carries a break change of its own, with the paste's author.
    for (const node of nodes) {
      expect(readParagraphMark(node)?.kind).toBe('insertion');
      expect(readParagraphMark(node)?.author).toBe(AUTHOR);
    }
    expect(readParagraphMark(nodes[0])?.changeId).not.toBe(readParagraphMark(nodes[1])?.changeId);
    // The text of the paste is one insertion with the id the paste carries.
    expect(nodes[0].firstChild?.marks.some((mark) => mark.type === insertion)).toBe(true);
    expect(nodes[0].firstChild?.marks[0].attrs.changeId).toBe('c-paste');
  });

  it('keeps the change a slice that was already marked carries', () => {
    const slice = Fragment.fromArray([schema.nodeFromJSON(paragraph('X'))]);
    const once = markSliceAsInsertion(slice, insertion, AUTHOR, DATE, 'c-paste');
    const twice = markSliceAsInsertion(once, insertion, AUTHOR, DATE, 'c-paste');

    const first = once.firstChild!;
    const second = twice.firstChild!;
    expect(readParagraphMark(second)?.changeId).toBe(readParagraphMark(first)?.changeId);
    // The text keeps one change as well: no second mark is piled on.
    expect(second.firstChild?.marks.filter((mark) => mark.type === insertion)).toHaveLength(1);
  });

  it('marks the text but not the breaks of a quote', () => {
    const quote = schema.nodeFromJSON({
      type: 'blockquote',
      content: [paragraph('One'), paragraph('Two')],
    });
    const marked = markSliceAsInsertion(Fragment.fromArray([quote]), insertion, AUTHOR, DATE, 'c-paste');
    const quoted = marked.firstChild!;

    // The breaks inside the quote are no paragraph marks of the document.
    expect(readParagraphMark(quoted.firstChild!)).toBeNull();
    expect(readParagraphMark(quoted.lastChild!)).toBeNull();
    // The text is new, though.
    expect(quoted.firstChild?.firstChild?.marks.some((mark) => mark.type === insertion)).toBe(true);
  });

  it('pasting over a range keeps the replaced text as a pending deletion', () => {
    const state = selectionState(threeParagraphs(), 5, 16);
    const pasted = Fragment.fromArray([
      schema.nodeFromJSON(paragraph('X')),
      schema.nodeFromJSON(paragraph('Y')),
    ]);
    const slice = new Slice(markSliceAsInsertion(pasted, insertion, AUTHOR, DATE, 'c-paste'), 1, 1);
    const tr = trackedPaste(state, slice, tools);

    const changes = collectChanges(tr.doc, insertion, deletion);
    // The range the paste replaces stays: the two tails, the break and the
    // pasted text are changes of their own.
    expect(changes.some((change) => change.block && change.kind === 'deletion')).toBe(true);
    expect(changes.some((change) => change.kind === 'deletion' && change.text.includes('a bet'))).toBe(true);
    expect(changes.some((change) => change.kind === 'insertion' && change.text.includes('X'))).toBe(true);
    // The struck text is still part of the document, split where the paste
    // landed: the head, the pasted text and the struck tail share a block.
    expect(tr.doc.textContent).toContain('a beta');
    expect(tr.doc.textContent).toContain('Alph');
    // The break the paste brings is an insertion, the break the range took a
    // deletion — each mark sits on the break it belongs to.
    expect(readParagraphMark(tr.doc.child(0))?.kind).toBe('insertion');
    expect(readParagraphMark(tr.doc.child(1))?.kind).toBe('deletion');
  });

  it('rejecting the paste brings the document of the range back', () => {
    const state = selectionState(threeParagraphs(), 5, 16);
    const pasted = Fragment.fromArray([
      schema.nodeFromJSON(paragraph('X')),
      schema.nodeFromJSON(paragraph('Y')),
    ]);
    const slice = new Slice(markSliceAsInsertion(pasted, insertion, AUTHOR, DATE, 'c-paste'), 1, 1);
    const tr = trackedPaste(state, slice, tools);

    const rejected = transactionOver(tr.doc);
    applyAllDecisions(rejected, tr.doc, 'reject', insertion, deletion);
    expect(rejected.doc.childCount).toBe(3);
    expect(rejected.doc.textContent).toBe('Alpha betaMiddleGamma delta');
    expect(collectChanges(rejected.doc, insertion, deletion)).toHaveLength(0);
  });

  it('accepting the paste keeps the pasted text and drops the struck text', () => {
    const state = selectionState(threeParagraphs(), 5, 16);
    const pasted = Fragment.fromArray([
      schema.nodeFromJSON(paragraph('X')),
      schema.nodeFromJSON(paragraph('Y')),
    ]);
    const slice = new Slice(markSliceAsInsertion(pasted, insertion, AUTHOR, DATE, 'c-paste'), 1, 1);
    const tr = trackedPaste(state, slice, tools);

    const accepted = transactionOver(tr.doc);
    applyAllDecisions(accepted, tr.doc, 'accept', insertion, deletion);
    // 'AlphX' and 'Ydle' stay two blocks — the pasted break is kept, the
    // break the range took is gone.
    expect(accepted.doc.childCount).toBe(3);
    expect(accepted.doc.textContent).toBe('AlphXYdleGamma delta');
    expect(collectChanges(accepted.doc, insertion, deletion)).toHaveLength(0);
  });

  it('strikes a range and drops one that is already pending', () => {
    const json: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Gone',
              marks: [{ type: 'deletion', attrs: { changeId: 'c-old', author: AUTHOR, date: DATE } }],
            },
          ],
        },
        paragraph('Stays'),
      ],
    };
    const state = stateFrom(json);
    const tr = state.tr;
    // A range that is already pending as deleted goes for good.
    strikeRange(tr, state.doc, 1, 5, tools);
    expect(tr.doc.textContent).toBe('Stays');

    // A fresh range stays as a pending deletion.
    const fresh = state.tr;
    strikeRange(fresh, state.doc, 7, 12, tools);
    expect(fresh.doc.textContent).toBe('GoneStays');
    const changes = collectChanges(fresh.doc, insertion, deletion);
    // The old strike is still there and the new one is a change of its own.
    expect(changes.some((change) => change.kind === 'deletion' && change.text === 'Stays')).toBe(true);
    expect(changes.some((change) => change.kind === 'deletion' && change.text === 'Gone')).toBe(true);
  });
});
