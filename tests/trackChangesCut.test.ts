/**
 * AT-E33 — the cut of a range carries its breaks on the clipboard.
 *
 * A cut that reaches across paragraphs takes the range rule of the plugin: the
 * clipboard carries the breaks as newlines, so a paste puts the paragraphs
 * back, and the document keeps the range as pending deletions instead of
 * losing it unrecorded. The handler lives on the plugin, so this suite drives
 * it with a minimal view over a real editor state.
 */
import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { type Node as PMNode } from '@tiptap/pm/model';
import { EditorState, TextSelection, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { readParagraphMark } from '../src/core/paragraphMarks';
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

const paragraph = (text: string): TipTapNode => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text }] : [],
});

/**
 * 'Alpha beta' (content 1..10), 'Middle' (content 13..18) and 'Gamma delta'
 * (content 21..31): a position inside a block is its text start plus the
 * offset, and the closing token of a block sits one position behind its text.
 */
const threeParagraphs = (): TipTapNode => ({
  type: 'doc',
  content: [paragraph('Alpha beta'), paragraph('Middle'), paragraph('Gamma delta')],
});

function docFrom(json: TipTapNode): PMNode {
  return schema.nodeFromJSON(json);
}

const plugin = createTrackChangesPlugin({ state: null } as never);

function trackedView(json: TipTapNode, from: number, to: number) {
  const doc = docFrom(json);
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

function cutEvent() {
  const clipboard: Record<string, string> = {};
  let prevented = false;
  const event = {
    clipboardData: {
      setData(type: string, value: string) {
        clipboard[type] = value;
      },
    },
    preventDefault() {
      prevented = true;
    },
  };
  return { event, clipboard, wasPrevented: () => prevented };
}

const cut = (view: ReturnType<typeof trackedView>, event: ReturnType<typeof cutEvent>['event']): boolean => {
  const handler = plugin.props.handleDOMEvents!.cut!;
  // ProseMirror calls the prop with the plugin as `this`; a plain call would
  // lose the binding the type asks for.
  return Boolean(
    handler.call(plugin, view as unknown as EditorView, event as unknown as ClipboardEvent),
  );
};

const changeTexts = (doc: PMNode): string[] =>
  collectChanges(doc, insertion, deletion).map((change) => change.text);

describe('Ausschneiden — die Brüche des Bereichs stehen auf der Zwischenablage', () => {
  it('puts the breaks of a cut range on the clipboard as newlines', () => {
    // 'Alph|a beta' … 'Midd|le': the clipboard carries the blocks the range
    // covers, and the document keeps them as pending deletions.
    const view = trackedView(threeParagraphs(), 5, 17);
    const { event, clipboard, wasPrevented } = cutEvent();
    expect(cut(view, event)).toBe(true);
    expect(clipboard['text/plain']).toBe('a beta\nMidd');
    expect(wasPrevented()).toBe(true);
    expect(view.state.doc.textContent).toBe('Alpha betaMiddleGamma delta');
    expect(changeTexts(view.state.doc)).toEqual(expect.arrayContaining(['a beta', 'Midd']));
    // The break behind the first block is taken whole, the break of the block
    // the range ends in stays: the range ends before 'le'.
    expect(readParagraphMark(view.state.doc.child(0))?.kind).toBe('deletion');
    expect(readParagraphMark(view.state.doc.child(1))).toBeNull();
    expect(readParagraphMark(view.state.doc.child(2))).toBeNull();
  });

  it('keeps a cut inside one paragraph on the ordinary path', () => {
    const view = trackedView(threeParagraphs(), 1, 5);
    const { event, clipboard } = cutEvent();
    expect(cut(view, event)).toBe(true);
    expect(clipboard['text/plain']).toBe('Alph');
    expect(view.state.doc.textContent).toBe('Alpha betaMiddleGamma delta');
    expect(changeTexts(view.state.doc)).toContain('Alph');
    expect(readParagraphMark(view.state.doc.child(0))).toBeNull();
  });
});
