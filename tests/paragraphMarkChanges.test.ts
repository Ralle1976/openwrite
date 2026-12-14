import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import JSZip from 'jszip';
import { exportDocxBytes } from '../src/core/docxCodec';
import { serializeBlockHtml } from '../src/core/htmlSerializer';
import { countParagraphs, extractPlainText } from '../src/core/metrics';
import {
  readParagraphMark,
  trackedParagraphJoinBackward,
  trackedParagraphJoinForward,
  trackedParagraphSplit,
  type ParagraphMarkTools,
} from '../src/core/paragraphMarks';
import { applyAllDecisions, applyDecision, collectChanges } from '../src/core/trackChanges';
import { HeadingWithLayout, ParagraphWithLayout } from '../src/extensions/paragraphLayout';
import { Deletion, Insertion } from '../src/extensions/trackChanges';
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

const twoParagraphs = (): TipTapNode => ({
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'First' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
  ],
});

function stateFrom(doc: TipTapNode, position: number): EditorState {
  const node = schema.nodeFromJSON(doc);
  return EditorState.create({ schema, doc: node, selection: TextSelection.create(node, position) });
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('Absatzmarke als Änderung — die Regeln der Tasten', () => {
  it('records Enter as the insertion of the break behind the left paragraph', () => {
    const state = stateFrom(twoParagraphs(), 6); // the caret at the end of First
    const tr = trackedParagraphSplit(state, tools);
    expect(tr).not.toBeNull();

    const left = tr!.doc.child(0);
    const mark = readParagraphMark(left);
    expect(mark?.kind).toBe('insertion');
    expect(mark?.changeId).not.toBe('');
    expect(readParagraphMark(tr!.doc.child(1))).toBeNull();
    // The caret stands in the new paragraph, right behind the recorded break.
    expect(tr!.selection.from).toBe(8);

    const changes = collectChanges(tr!.doc, insertion, deletion);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ block: true, kind: 'insertion', text: '¶' });
  });

  it('gives every recorded break a change of its own', () => {
    const state = stateFrom(twoParagraphs(), 6);
    let doc = state.doc;
    for (let step = 0; step < 2; step += 1) {
      const tr = trackedParagraphSplit(
        EditorState.create({ schema, doc, selection: TextSelection.near(doc.resolve(6), 1) }),
        tools,
      )!;
      doc = tr.doc;
    }
    const ids = [];
    for (let index = 0; index < doc.childCount; index += 1) {
      const mark = readParagraphMark(doc.child(index));
      if (mark) ids.push(mark.changeId);
    }
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it('records Backspace at a boundary as the deletion of the break', () => {
    const state = stateFrom(twoParagraphs(), 8); // the caret at the start of Second
    const tr = trackedParagraphJoinBackward(state, tools);
    expect(tr).not.toBeNull();

    // Both paragraphs stay; the break between them is the pending change.
    expect(tr!.doc.childCount).toBe(2);
    expect(readParagraphMark(tr!.doc.child(0))?.kind).toBe('deletion');
    const changes = collectChanges(tr!.doc, insertion, deletion);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ block: true, kind: 'deletion', text: '¶' });
  });

  it('strikes the last character once the break is already pending', () => {
    const state = stateFrom(twoParagraphs(), 8);
    const first = trackedParagraphJoinBackward(state, tools)!;
    const again = trackedParagraphJoinBackward(
      EditorState.create({ schema, doc: first.doc, selection: TextSelection.create(first.doc, 8) }),
      tools,
    );
    expect(again).not.toBeNull();

    // The last character of First carries the deletion now; the break itself
    // keeps its recorded deletion.
    const last = again!.doc.child(0).lastChild;
    expect(last?.text).toBe('t');
    expect(last?.marks.some((mark) => mark.type === deletion)).toBe(true);
    expect(again!.doc.childCount).toBe(2);
  });

  it('records Delete at a boundary as the deletion of the break of the current paragraph', () => {
    const state = stateFrom(twoParagraphs(), 6); // the caret at the end of First
    const tr = trackedParagraphJoinForward(state, tools);
    expect(tr).not.toBeNull();
    expect(readParagraphMark(tr!.doc.child(0))?.kind).toBe('deletion');
    expect(tr!.doc.childCount).toBe(2);
  });

  it('records the break behind a heading on the heading', () => {
    const state = stateFrom(
      {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Title' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Body' }] },
        ],
      },
      6, // the caret at the end of Title
    );
    const tr = trackedParagraphJoinForward(state, tools);
    expect(tr).not.toBeNull();

    // The break is recorded on the heading, which stays a heading.
    expect(tr!.doc.child(0).type.name).toBe('heading');
    expect(readParagraphMark(tr!.doc.child(0))?.kind).toBe('deletion');
    expect(tr!.doc.childCount).toBe(2);
  });

  it('keeps an empty paragraph behind a pending break instead of joining', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: markAttrs('deletion', 'c-empty'), content: [] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
      ],
    };
    const state = stateFrom(doc, 3); // the caret at the start of Second
    const tr = trackedParagraphJoinBackward(state, tools);
    // An empty paragraph ahead of the caret: nothing to strike, the break
    // keeps its recorded deletion and the paragraphs stay as they are.
    expect(tr!.doc.childCount).toBe(2);
    expect(tr!.doc.child(0).content.size).toBe(0);
  });

  it('resolves an inserted break: accepting keeps both paragraphs', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: markAttrs('insertion', 'c-mark'), content: [{ type: 'text', text: 'First' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
      ],
    };
    const state = stateFrom(doc, 6);
    const change = collectChanges(state.doc, insertion, deletion)[0]!;
    expect(change.block).toBe(true);

    const accepted = state.tr;
    applyDecision(accepted, change, 'accept', insertion, deletion);
    expect(accepted.doc.childCount).toBe(2);
    expect(readParagraphMark(accepted.doc.child(0))).toBeNull();
    expect(collectChanges(accepted.doc, insertion, deletion)).toHaveLength(0);
  });

  it('resolves an inserted break: rejecting merges the paragraphs back', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: markAttrs('insertion', 'c-mark'), content: [{ type: 'text', text: 'First' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
      ],
    };
    const state = stateFrom(doc, 6);
    const change = collectChanges(state.doc, insertion, deletion)[0]!;

    const rejected = state.tr;
    applyDecision(rejected, change, 'reject', insertion, deletion);
    expect(rejected.doc.childCount).toBe(1);
    expect(rejected.doc.textContent).toBe('FirstSecond');
    // The merged paragraph carries the mark no more: the join keeps the
    // attributes of the surviving paragraph, so the resolved change has to
    // be dropped from it by hand.
    expect(readParagraphMark(rejected.doc.child(0))).toBeNull();
    expect(collectChanges(rejected.doc, insertion, deletion)).toHaveLength(0);
  });

  it('resolves a deleted break: accepting merges the paragraphs', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: markAttrs('deletion', 'c-mark'), content: [{ type: 'text', text: 'First' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
      ],
    };
    const state = stateFrom(doc, 6);
    const change = collectChanges(state.doc, insertion, deletion)[0]!;
    expect(change.block).toBe(true);

    const accepted = state.tr;
    applyDecision(accepted, change, 'accept', insertion, deletion);
    expect(accepted.doc.childCount).toBe(1);
    expect(accepted.doc.textContent).toBe('FirstSecond');
    // The merged paragraph carries the mark no more (see the reject test).
    expect(readParagraphMark(accepted.doc.child(0))).toBeNull();
    expect(collectChanges(accepted.doc, insertion, deletion)).toHaveLength(0);
  });

  it('resolves a deleted break: rejecting keeps both paragraphs unmarked', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: markAttrs('deletion', 'c-mark'), content: [{ type: 'text', text: 'First' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
      ],
    };
    const state = stateFrom(doc, 6);
    const change = collectChanges(state.doc, insertion, deletion)[0]!;

    const rejected = state.tr;
    applyDecision(rejected, change, 'reject', insertion, deletion);
    expect(rejected.doc.childCount).toBe(2);
    expect(readParagraphMark(rejected.doc.child(0))).toBeNull();
    expect(collectChanges(rejected.doc, insertion, deletion)).toHaveLength(0);
  });

  it('resolves the text and the breaks of a document at once', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: markAttrs('deletion', 'c-block'),
          content: [{ type: 'text', text: 'A', marks: [{ type: 'insertion', attrs: { changeId: 'c-text', author: AUTHOR, date: DATE } }] }],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'B' }] },
      ],
    };
    const state = stateFrom(doc, 1);
    const tr = state.tr;
    const count = applyAllDecisions(tr, state.doc, 'accept', insertion, deletion);
    expect(count).toBe(2);
    // The text stays and the deleted break merges the paragraphs.
    expect(tr.doc.childCount).toBe(1);
    expect(tr.doc.textContent).toBe('AB');
  });

  it('collects the mark of a heading as a change of the panel', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, ...markAttrs('deletion', 'c-h') },
          content: [{ type: 'text', text: 'Title' }],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'Body' }] },
      ],
    };
    const state = stateFrom(doc, 1);
    const changes = collectChanges(state.doc, insertion, deletion);
    expect(changes).toHaveLength(1);
    expect(changes[0].block).toBe(true);
    expect(changes[0].kind).toBe('deletion');
    expect(changes[0].changeId).toBe('c-h');
  });

  it('resolves a deleted break behind a heading: accepting takes the paragraph into the heading', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, ...markAttrs('deletion', 'c-h') },
          content: [{ type: 'text', text: 'Title' }],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'Body' }] },
      ],
    };
    const state = stateFrom(doc, 1);
    const change = collectChanges(state.doc, insertion, deletion)[0]!;

    const accepted = state.tr;
    applyDecision(accepted, change, 'accept', insertion, deletion);
    expect(accepted.doc.childCount).toBe(1);
    expect(accepted.doc.child(0).type.name).toBe('heading');
    expect(accepted.doc.textContent).toBe('TitleBody');
    // The resolved change leaves no ghost mark on the heading.
    expect(readParagraphMark(accepted.doc.child(0))).toBeNull();
    expect(collectChanges(accepted.doc, insertion, deletion)).toHaveLength(0);
  });

  it('resolves a deleted break behind a heading: rejecting keeps both blocks unmarked', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, ...markAttrs('deletion', 'c-h3') },
          content: [{ type: 'text', text: 'Title' }],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'Body' }] },
      ],
    };
    const state = stateFrom(doc, 1);
    const change = collectChanges(state.doc, insertion, deletion)[0]!;

    const rejected = state.tr;
    applyDecision(rejected, change, 'reject', insertion, deletion);
    expect(rejected.doc.childCount).toBe(2);
    expect(rejected.doc.child(0).type.name).toBe('heading');
    expect(readParagraphMark(rejected.doc.child(0))).toBeNull();
    expect(collectChanges(rejected.doc, insertion, deletion)).toHaveLength(0);
  });
});

describe('Absatzmarke als Änderung — der Weg durch die Dateien', () => {
  it('reads the final text of a document with a deleted break as one paragraph', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: markAttrs('deletion', 'c-del'), content: [{ type: 'text', text: 'First' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
      ],
    };
    expect(extractPlainText(doc)).toBe('First\nSecond');
    // The final text has no break behind a paragraph on its way out.
    expect(extractPlainText(doc, { finalText: true })).toBe('FirstSecond');
    expect(countParagraphs(doc, { finalText: true })).toBe(1);
    expect(countParagraphs(doc)).toBe(2);
  });

  it('joins the final text of a marked heading with the paragraph behind it', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, ...markAttrs('deletion', 'c-h') },
          content: [{ type: 'text', text: 'Title' }],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
      ],
    };
    expect(extractPlainText(doc, { finalText: true })).toBe('TitleSecond');
    expect(countParagraphs(doc, { finalText: true })).toBe(1);
    // Without the projection the heading and the paragraph stay two blocks.
    expect(countParagraphs(doc)).toBe(2);
  });

  it('writes the mark of the paragraph into the HTML export', () => {
    const html = serializeBlockHtml({
      type: 'paragraph',
      attrs: markAttrs('insertion', 'c-mark'),
      content: [{ type: 'text', text: 'Hi' }],
    });
    expect(html).toContain('data-mark-kind="insertion"');
    expect(html).toContain('data-mark-change-id="c-mark"');
    expect(html).toContain('data-mark-author="Ada"');
    expect(html).toContain('data-mark-date');
  });

  it('writes the mark of a heading into the HTML export too', () => {
    const html = serializeBlockHtml({
      type: 'heading',
      attrs: { level: 2, ...markAttrs('deletion', 'c-head') },
      content: [{ type: 'text', text: 'Head' }],
    });
    expect(html).toContain('<h2');
    expect(html).toContain('data-mark-kind="deletion"');
    expect(html).toContain('data-mark-change-id="c-head"');
  });

  it('writes the revision of the paragraph mark into the Word file', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: markAttrs('insertion', 'c-mark'), content: [{ type: 'text', text: 'First' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second' }] },
      ],
    };
    const bytes = await exportDocxBytes('Marks', doc);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const documentXml = await zip.file('word/document.xml')!.async('string');

    // The revision lives in the run properties of the paragraph mark, the way
    // Word writes it; the marker bookmark is taken back out.
    expect(documentXml).toContain('<w:rPr><w:ins w:id=');
    expect(documentXml).toContain('w:author="Ada"');
    expect(documentXml).toContain('w:date="2026-12-07T10:00:00.000Z"');
    expect(documentXml).not.toContain('owpm-');
  });
});
