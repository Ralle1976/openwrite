import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import JSZip from 'jszip';
import { exportDocxBytes } from '../src/core/docxCodec';
import { importDocxBuffer } from '../src/core/docxImport';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { serializeBlockHtml } from '../src/core/htmlSerializer';
import {
  applyAllDecisions,
  applyDecision,
  collectChanges,
  rangeFullyMarked,
} from '../src/core/trackChanges';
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

const insertionMark = (changeId: string) => ({
  type: 'insertion',
  attrs: { changeId, author: AUTHOR, date: DATE },
});
const deletionMark = (changeId: string) => ({
  type: 'deletion',
  attrs: { changeId, author: AUTHOR, date: DATE },
});

const trackedDocument = (): TipTapNode => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Hello ' },
        { type: 'text', text: 'world', marks: [insertionMark('c-insert')] },
        { type: 'text', text: ' old', marks: [deletionMark('c-delete')] },
      ],
    },
  ],
});

function stateFrom(doc: TipTapNode): EditorState {
  const node = schema.nodeFromJSON(doc);
  return EditorState.create({ schema, doc: node, selection: TextSelection.create(node, 1) });
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('Änderungsverfolgung — die Änderungen eines Dokuments (AT-E19)', () => {
  it('reads the open changes with their author and their date', () => {
    const state = stateFrom(trackedDocument());
    const changes = collectChanges(state.doc, insertion, deletion);

    expect(changes).toHaveLength(2);
    expect(changes[0]).toMatchObject({
      changeId: 'c-insert',
      kind: 'insertion',
      author: AUTHOR,
      date: DATE,
      text: 'world',
    });
    expect(changes[1]).toMatchObject({
      changeId: 'c-delete',
      kind: 'deletion',
      author: AUTHOR,
      text: ' old',
    });
  });

  it('keeps one change for a text that is split by a mark', () => {
    const state = stateFrom(trackedDocument());
    const changes = collectChanges(state.doc, insertion, deletion);

    expect(changes[0].from).toBeLessThan(changes[0].to);
    expect(changes[0].to).toBeLessThanOrEqual(changes[1].from);
  });

  it('accepts an insertion by keeping the text and dropping the mark', () => {
    const state = stateFrom(trackedDocument());
    const change = collectChanges(state.doc, insertion, deletion)[0]!;
    const tr = state.tr;
    applyDecision(tr, change, 'accept', insertion, deletion);

    const after = collectChanges(tr.doc, insertion, deletion);
    expect(after.map((entry) => entry.changeId)).toEqual(['c-delete']);
    expect(tr.doc.textBetween(0, tr.doc.content.size)).toContain('world');
  });

  it('rejects an insertion by removing the text', () => {
    const state = stateFrom(trackedDocument());
    const change = collectChanges(state.doc, insertion, deletion)[0]!;
    const tr = state.tr;
    applyDecision(tr, change, 'reject', insertion, deletion);

    expect(tr.doc.textBetween(0, tr.doc.content.size)).not.toContain('world');
    expect(collectChanges(tr.doc, insertion, deletion)).toHaveLength(1);
  });

  it('accepts a deletion by removing the text and rejects it by keeping it', () => {
    const state = stateFrom(trackedDocument());
    const change = collectChanges(state.doc, insertion, deletion)[1]!;

    const accepted = state.tr;
    applyDecision(accepted, change, 'accept', insertion, deletion);
    expect(accepted.doc.textBetween(0, accepted.doc.content.size)).not.toContain(' old');

    const rejected = state.tr;
    applyDecision(rejected, change, 'reject', insertion, deletion);
    expect(rejected.doc.textBetween(0, rejected.doc.content.size)).toContain(' old');
    expect(collectChanges(rejected.doc, insertion, deletion)).toHaveLength(1);
  });

  it('resolves every change at once', () => {
    const state = stateFrom(trackedDocument());
    const tr = state.tr;
    const count = applyAllDecisions(tr, state.doc, 'accept', insertion, deletion);

    expect(count).toBe(2);
    expect(collectChanges(tr.doc, insertion, deletion)).toHaveLength(0);
    expect(tr.doc.textBetween(0, tr.doc.content.size)).toContain('world');
  });

  it('knows a range that carries the mark completely', () => {
    const state = stateFrom(trackedDocument());
    const change = collectChanges(state.doc, insertion, deletion)[0]!;

    expect(rangeFullyMarked(state.doc, change.from, change.to, insertion)).toBe(true);
    expect(rangeFullyMarked(state.doc, change.from, change.to, deletion)).toBe(false);
  });
});

describe('Änderungsverfolgung — die Marken im Schema (AT-E19)', () => {
  it('wins against the strikethrough of the editor, which reads the same tag', () => {
    const withStrike = getSchema([StarterKit, Insertion, Deletion]);
    const names = Object.keys(withStrike.marks);

    // The editor reads `<del>` as a strikethrough as well. The deletion has to
    // come first, or an imported change comes back as a crossed-out text.
    expect(names.indexOf('deletion')).toBeGreaterThanOrEqual(0);
    expect(names.indexOf('deletion')).toBeLessThan(names.indexOf('strike'));
    expect(names.indexOf('insertion')).toBeLessThan(names.indexOf('strike'));
  });
});

describe('Änderungsverfolgung — der Weg durch die Dateien (AT-F20)', () => {
  it('writes the change into the standalone HTML export', () => {
    const html = serializeBlockHtml(trackedDocument().content![0]!);

    expect(html).toContain('<ins data-change-id="c-insert"');
    expect(html).toContain('data-author="Ada"');
    expect(html).toContain('<del data-change-id="c-delete"');
    expect(html).toContain('old</del>');
  });

  it('writes the change into the Word export', async () => {
    const bytes = await exportDocxBytes('Changes', trackedDocument());
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const documentXml = await zip.file('word/document.xml')!.async('string');

    expect(documentXml).toContain('<w:ins');
    expect(documentXml).toContain('w:author="Ada"');
    expect(documentXml).toContain('<w:del');
    expect(documentXml).toContain('w:date="2026-12-07T10:00:00.000Z"');
  });

  it('reads the change back from a Word file', async () => {
    const bytes = await exportDocxBytes('Changes', trackedDocument());
    const { html } = await importDocxBuffer(toArrayBuffer(bytes));

    expect(html).toContain('<ins');
    expect(html).toContain('data-change-id="w-ins-');
    expect(html).toContain('data-author="Ada"');
    expect(html).toContain('<del');
    // The deleted text stays in the document — it is a pending change.
    expect(html).toContain('old');
  });

  it('keeps the typography of a paragraph that carries a change', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Red ',
              marks: [{ type: 'textStyle', attrs: { color: '#FF0000' } }],
            },
            { type: 'text', text: 'gone', marks: [deletionMark('c-delete')] },
          ],
        },
      ],
    };

    const bytes = await exportDocxBytes('Changes', doc);
    const { html } = await importDocxBuffer(toArrayBuffer(bytes));

    // The deleted text stays in the paragraph, so the typography of the
    // paragraph still lines up with the markup.
    expect(html).toContain('<del');
    expect(html).toContain('color: #ff0000');
  });

  it('writes the change into the OpenDocument export', async () => {
    const bytes = await exportOdtBytes('Changes', trackedDocument());
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const contentXml = await zip.file('content.xml')!.async('string');

    expect(contentXml).toContain('<text:change-start text:change-id="ct1"/>');
    expect(contentXml).toContain('<text:change-end text:change-id="ct1"/>');
    expect(contentXml).toContain('<text:tracked-changes>');
    expect(contentXml).toContain('<text:changed-region text:id="ct1">');
    expect(contentXml).toContain('<dc:creator>Ada</dc:creator>');
    expect(contentXml).toContain('<text:deletion>');
  });

  it('reads the change back from an OpenDocument file', async () => {
    const bytes = await exportOdtBytes('Changes', trackedDocument());
    const { html } = await importOdtBuffer(toArrayBuffer(bytes));

    expect(html).toContain('<ins');
    expect(html).toContain('data-change-id="ct1"');
    expect(html).toContain('data-author="Ada"');
    expect(html).toContain('<del');
    expect(html).toContain('old');
  });
});
