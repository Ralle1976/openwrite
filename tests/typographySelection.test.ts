import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { EditorState, NodeSelection, TextSelection } from '@tiptap/pm/state';
import {
  applyTypography,
  selectionHasTextBlock,
  selectionIsCode,
  selectionTypography,
} from '../src/core/typographySelection';
import { HeadingWithLayout, ParagraphWithLayout } from '../src/extensions/paragraphLayout';
import { TextStyle } from '../src/extensions/textStyle';
import type { TipTapNode } from '../src/types/document';

const schema = getSchema([
  StarterKit.configure({ paragraph: false, heading: false }),
  ParagraphWithLayout,
  HeadingWithLayout,
  TextStyle,
]);
const textStyle = schema.marks.textStyle!;

function stateFrom(doc: TipTapNode, anchor = 1, head = anchor): EditorState {
  const node = schema.nodeFromJSON(doc);
  return EditorState.create({ schema, doc: node, selection: TextSelection.create(node, anchor, head) });
}

/** Text runs as `text|font|size|colour|highlight`; `-` stands for no value. */
function runs(state: EditorState): string[] {
  const out: string[] = [];
  state.doc.descendants((node) => {
    if (!node.isText) return;
    const mark = node.marks.find((m) => m.type === textStyle);
    const attrs = mark ? mark.attrs : {};
    out.push(
      [node.text, attrs.fontFamily, attrs.fontSize, attrs.color, attrs.backgroundColor]
        .map((value) => value ?? '-')
        .join('|'),
    );
  });
  return out;
}

function styled(text: string, attrs: Record<string, string | number>): TipTapNode {
  return { type: 'text', text, marks: [{ type: 'textStyle', attrs }] };
}

const MIXED_DOC: TipTapNode = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        styled('Serif', { fontFamily: 'Georgia', fontSize: 12 }),
        styled(' Sans', { fontFamily: 'Arial', fontSize: 14 }),
        { type: 'text', text: ' plain' },
      ],
    },
  ],
};

describe('changing typography on a selection', () => {
  it('changes only the property that was patched and keeps every run’s own font', () => {
    const state = stateFrom(MIXED_DOC, 1, 17);
    const tr = state.tr;
    applyTypography(tr, state.selection, textStyle, { color: '#c0392b' });

    expect(runs(EditorState.create({ schema, doc: tr.doc }))).toEqual([
      'Serif|Georgia|12|#c0392b|-',
      ' Sans|Arial|14|#c0392b|-',
      ' plain|-|-|#c0392b|-',
    ]);
  });

  it('reports which properties differ inside the selection', () => {
    const state = stateFrom(MIXED_DOC, 1, 17);
    const { values, mixed } = selectionTypography(state.selection, null, textStyle);

    expect(values).toEqual({ fontFamily: 'Georgia', fontSize: 12, color: null, backgroundColor: null });
    expect(mixed).toEqual({ fontFamily: true, fontSize: true, color: false, backgroundColor: false });
  });

  it('removes only the patched property and drops a mark that is left empty', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [styled('Text', { fontFamily: 'Georgia', backgroundColor: '#fff3c4' })],
        },
      ],
    };
    const state = stateFrom(doc, 1, 5);

    const highlightOff = state.tr;
    applyTypography(highlightOff, state.selection, textStyle, { backgroundColor: null });
    expect(runs(EditorState.create({ schema, doc: highlightOff.doc }))).toEqual(['Text|Georgia|-|-|-']);

    const fontOff = state.tr;
    applyTypography(fontOff, state.selection, textStyle, { fontFamily: null, backgroundColor: null });
    expect(runs(EditorState.create({ schema, doc: fontOff.doc }))).toEqual(['Text|-|-|-|-']);
    expect(fontOff.doc.firstChild?.firstChild?.marks.some((mark) => mark.type === textStyle)).toBe(false);
  });

  it('leaves the part of a run outside the selection as it was', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }],
    };
    const state = stateFrom(doc, 1, 3);
    const tr = state.tr;
    applyTypography(tr, state.selection, textStyle, { fontSize: 20 });

    expect(runs(EditorState.create({ schema, doc: tr.doc }))).toEqual(['He|-|20|-|-', 'llo|-|-|-|-']);
  });
});

describe('changing typography at a collapsed caret', () => {
  const doc: TipTapNode = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [styled('Hello', { fontFamily: 'Georgia', fontSize: 14 }), { type: 'text', text: '!' }],
      },
    ],
  };

  it('reads the style around the caret and keeps it when one property is added', () => {
    const state = stateFrom(doc, 6);
    expect(selectionTypography(state.selection, null, textStyle).values).toEqual({
      fontFamily: 'Georgia',
      fontSize: 14,
      color: null,
      backgroundColor: null,
    });

    const tr = state.tr;
    applyTypography(tr, state.selection, textStyle, { color: '#c0392b' });
    tr.insertText('?');

    expect(runs(EditorState.create({ schema, doc: tr.doc }))).toEqual([
      'Hello|Georgia|14|-|-',
      '?|Georgia|14|#c0392b|-',
      '!|-|-|-|-',
    ]);
  });

  it('stops the style when its last property is removed', () => {
    const state = stateFrom(doc, 6);
    const tr = state.tr;
    applyTypography(tr, state.selection, textStyle, { fontSize: 20, fontFamily: null });
    applyTypography(tr, tr.selection, textStyle, { fontSize: null });
    tr.insertText('?');

    // Adjacent text with the same marks is one run again.
    expect(runs(EditorState.create({ schema, doc: tr.doc }))).toEqual([
      'Hello|Georgia|14|-|-',
      '?!|-|-|-|-',
    ]);
  });
});

describe('where the typography bar can change something', () => {
  // doc > heading "Title" | paragraph "Hello world" | code block | horizontal rule
  const doc: TipTapNode = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Title' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Hello world' }] },
      { type: 'codeBlock', content: [{ type: 'text', text: 'const a = 1;' }] },
      { type: 'horizontalRule' },
    ],
  };

  it('offers the layout in a paragraph, in a heading and across both', () => {
    expect(selectionHasTextBlock(stateFrom(doc, 2).selection)).toBe(true);
    expect(selectionHasTextBlock(stateFrom(doc, 8).selection)).toBe(true);
    expect(selectionHasTextBlock(stateFrom(doc, 2, 9).selection)).toBe(true);
  });

  it('has no layout for a code block or a selected divider', () => {
    expect(selectionHasTextBlock(stateFrom(doc, 21).selection)).toBe(false);
    const divider = stateFrom(doc).doc.resolve(34);
    expect(selectionHasTextBlock(new NodeSelection(divider))).toBe(false);
  });

  it('finds the paragraph behind a code block when the selection starts inside the code', () => {
    const across: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'before' }] },
        { type: 'codeBlock', content: [{ type: 'text', text: 'code()' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'after' }] },
      ],
    };
    // paragraph 0..8 | code block 8..16 | paragraph 16..23
    expect(selectionHasTextBlock(stateFrom(across, 9, 15).selection)).toBe(false);
    expect(selectionHasTextBlock(stateFrom(across, 10, 20).selection)).toBe(true);
  });
});

describe('whether the selection is inline code', () => {
  const code = schema.marks.code!;
  // paragraph > "Use " | code "npm" | " now"
  const doc: TipTapNode = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Use ' },
          { type: 'text', text: 'npm', marks: [{ type: 'code' }] },
          { type: 'text', text: ' now' },
        ],
      },
    ],
  };

  it('is code at a caret inside the code and when the code mark is stored', () => {
    expect(selectionIsCode(stateFrom(doc, 6).selection, null, code)).toBe(true);

    const plain = stateFrom(doc, 3);
    expect(selectionIsCode(plain.selection, null, code)).toBe(false);
    expect(selectionIsCode(plain.selection, [code.create()], code)).toBe(true);
  });

  it('is code only when every character of the selection is code', () => {
    expect(selectionIsCode(stateFrom(doc, 5, 8).selection, null, code)).toBe(true);
    expect(selectionIsCode(stateFrom(doc, 5, 11).selection, null, code)).toBe(false);
    expect(selectionIsCode(stateFrom(doc, 1, 4).selection, null, code)).toBe(false);
  });

  it('is not code without a code mark in the schema', () => {
    expect(selectionIsCode(stateFrom(doc, 6).selection, null, undefined)).toBe(false);
  });
});
