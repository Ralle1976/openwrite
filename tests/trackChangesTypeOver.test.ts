/**
 * Typing over a selection while the tracking is on.
 *
 * A selection the session itself inserted disappears for good when the
 * writer types over it — the text never existed outside the session, so it
 * carries no deletion record. The typed text stays under the tracking: it
 * continues the change the replaced text carried, the way typing behind an
 * insertion continues it.
 */
import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { EditorState, TextSelection, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { collectChanges } from '../src/core/trackChanges';
import { Deletion, Insertion } from '../src/extensions/trackChanges';
import { HeadingWithLayout, ParagraphWithLayout } from '../src/extensions/paragraphLayout';
import { createTrackChangesPlugin, trackChangesPluginKey } from '../src/extensions/trackChangesPlugin';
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

const insertionMark = (changeId: string) => ({
  type: 'insertion',
  attrs: { changeId, author: AUTHOR, date: DATE },
});

const plugin = createTrackChangesPlugin({ state: null } as never);

function trackedView(json: TipTapNode, from: number, to: number) {
  const doc = schema.nodeFromJSON(json);
  let state = EditorState.create({
    schema,
    doc,
    selection: TextSelection.create(doc, from, to),
    plugins: [plugin],
  });
  state = state.apply(state.tr.setMeta(trackChangesPluginKey, { tracking: true, author: AUTHOR }));
  const view = {
    state,
    dispatch(transaction: Transaction) {
      view.state = view.state.apply(transaction);
    },
  };
  return view;
}

const typeOver = (view: ReturnType<typeof trackedView>, text: string): boolean => {
  const { from, to } = view.state.selection;
  const handler = plugin.props.handleTextInput!;
  // ProseMirror calls the prop with the plugin as `this`; a plain call would
  // lose the binding the type asks for.
  return Boolean(handler.call(plugin, view as unknown as EditorView, from, to, text, () => view.state.tr));
};

/** A paragraph whose text is entirely this session's own insertion. */
const sessionParagraph = (): TipTapNode => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'abc', marks: [insertionMark('c-typed')] }],
    },
  ],
});

describe('Typing over a selection while the tracking is on', () => {
  it('keeps the replacement of session-owned text under the tracking', () => {
    const view = trackedView(sessionParagraph(), 2, 3);
    expect(typeOver(view, 'x')).toBe(true);
    expect(view.state.doc.textBetween(0, view.state.doc.content.size)).toBe('axc');
    const changes = collectChanges(view.state.doc, insertion, deletion);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      kind: 'insertion',
      changeId: 'c-typed',
      text: 'axc',
    });
  });

  it('keeps the replacement of an insertion between plain text under the tracking', () => {
    const view = trackedView(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'a' },
              { type: 'text', text: 'b', marks: [insertionMark('c-typed')] },
              { type: 'text', text: 'c' },
            ],
          },
        ],
      },
      2,
      3,
    );
    expect(typeOver(view, 'x')).toBe(true);
    expect(view.state.doc.textBetween(0, view.state.doc.content.size)).toBe('axc');
    const changes = collectChanges(view.state.doc, insertion, deletion);
    expect(changes.map((change) => [change.kind, change.changeId, change.text])).toEqual([
      ['insertion', 'c-typed', 'x'],
    ]);
  });

  it('keeps the replacement at the head of a marked run under the tracking', () => {
    const view = trackedView(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'ab', marks: [insertionMark('c-typed')] },
              { type: 'text', text: 'c' },
            ],
          },
        ],
      },
      1,
      3,
    );
    expect(typeOver(view, 'x')).toBe(true);
    expect(view.state.doc.textBetween(0, view.state.doc.content.size)).toBe('xc');
    const changes = collectChanges(view.state.doc, insertion, deletion);
    expect(changes.map((change) => [change.kind, change.changeId, change.text])).toEqual([
      ['insertion', 'c-typed', 'x'],
    ]);
  });

  it('records the replaced text of a plain selection as a deletion', () => {
    const view = trackedView(
      {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'abc' }] }],
      },
      2,
      4,
    );
    expect(typeOver(view, 'x')).toBe(true);
    expect(view.state.doc.textBetween(0, view.state.doc.content.size)).toBe('axbc');
    const changes = collectChanges(view.state.doc, insertion, deletion);
    expect(changes.map((change) => [change.kind, change.text])).toEqual([
      ['insertion', 'x'],
      ['deletion', 'bc'],
    ]);
  });
});
