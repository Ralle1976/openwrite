/**
 * The mail merge (`AT-F34`): projecting a record onto the template — body and
 * bands — without ever writing into it, the fields a template uses, and the
 * name a record gives its file.
 */
import { describe, expect, it } from 'vitest';
import { bandChunks } from '../src/core/bandChunks';
import {
  applyMergeToComments,
  applyMergeToDoc,
  applyMergeToPageSetup,
  mergeFieldsOf,
  unknownMergeFields,
} from '../src/core/mailMerge';
import { parseMergeSource, type MergeRecord } from '../src/core/mailMergeSource';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { DocumentComment, PageSetup, TipTapMark, TipTapNode } from '../src/types/document';

const text = (value: string, marks?: TipTapMark[]): TipTapNode => ({ type: 'text', text: value, marks });
const paragraph = (...content: TipTapNode[]): TipTapNode => ({ type: 'paragraph', content });
const bold: TipTapMark[] = [{ type: 'bold' }];
const italic: TipTapMark[] = [{ type: 'italic' }];

/** Every text node of a document, in reading order. */
function allText(node: TipTapNode): string[] {
  if (typeof node.text === 'string') return [node.text];
  return (node.content ?? []).flatMap(allText);
}

/** A template no projection can write into: one that mutates throws. */
function deepFreeze<T>(value: T): T {
  if (value instanceof Object) {
    Object.values(value).forEach((child) => deepFreeze(child));
    Object.freeze(value);
  }
  return value;
}

describe('projecting a record onto the template', () => {
  const anna: MergeRecord = { name: 'Anna', city: 'Berlin' };

  it('replaces the placeholders with the values as plain text and names the fields no record fills', () => {
    const template: TipTapNode = {
      type: 'doc',
      content: [
        paragraph(text('Liebe {{name}},'), text(' viele Grüße aus {{city}}')),
        paragraph(text('Kein Feld: {{missing}} und {{auch}}')),
      ],
    };
    const projection = applyMergeToDoc(template, anna);
    expect(allText(projection.doc)).toEqual([
      'Liebe Anna,',
      ' viele Grüße aus Berlin',
      'Kein Feld:  und ',
    ]);
    expect(projection.missing).toEqual(['missing', 'auch']);
  });

  it('never mutates the template: a frozen one is projected', () => {
    const template = deepFreeze({
      type: 'doc',
      content: [paragraph(text('Hallo {{'), text('name', bold), text('}}')), { type: 'horizontalRule' }],
    });
    const before = JSON.stringify(template);
    expect(allText(applyMergeToDoc(template, anna).doc)).toEqual(['Hallo Anna']);
    expect(JSON.stringify(template)).toBe(before);
  });

  it('fills a placeholder that reaches from one text node into the next', () => {
    // The editor splits a text node at a mark change, a spellcheck or an autocorrect.
    const template = paragraph(text('Hallo {{'), text('name', bold), text('}}!', bold));
    // The value lands in the node the placeholder starts in; the tail keeps its own mark.
    expect(applyMergeToDoc(template, anna).doc.content).toEqual([text('Hallo Anna'), text('!', bold)]);
  });

  it('lets the value keep the marks of the node the placeholder starts in', () => {
    const template = paragraph(text('Hallo {{', italic), text('name', bold), text('}}'));
    expect(applyMergeToDoc(template, anna).doc.content).toEqual([text('Hallo Anna', italic)]);
  });

  it('fills two placeholders of one text node, and ones that start or end on the border of two nodes', () => {
    const fill = (content: TipTapNode[], record: MergeRecord) =>
      allText(applyMergeToDoc(paragraph(...content), record).doc);
    expect(fill([text('{{a}} und {{b}}')], { a: 'eins', b: 'zwei' })).toEqual(['eins und zwei']);
    expect(fill([text('{{a}}{{a}}x')], { a: 'AB' })).toEqual(['ABABx']);
    expect(fill([text('Hallo {{name'), text('}}!')], anna)).toEqual(['Hallo Anna', '!']);
    expect(fill([text('Hallo '), text('{{name}}!')], anna)).toEqual(['Hallo ', 'Anna!']);
    expect(fill([text('Hallo '), text('{{name}}'), text('!')], anna)).toEqual(['Hallo ', 'Anna', '!']);
  });

  it('drops a text node the placeholder emptied, and the content of a block left without text', () => {
    const hollow: MergeRecord = {};
    const template = paragraph(text('Hallo '), text('{{name}}'), text('!'));
    expect(allText(applyMergeToDoc(template, hollow).doc)).toEqual(['Hallo ', '!']);
    const emptied = applyMergeToDoc(paragraph(text('{{name}}')), hollow).doc;
    expect(emptied).toEqual({ type: 'paragraph' });
    expect('content' in emptied).toBe(false);
  });

  it('fills around a line break and inside nested blocks, and leaves a block without text as it is', () => {
    const rule: TipTapNode = { type: 'horizontalRule' };
    const lineBreak: TipTapNode = { type: 'hardBreak' };
    const template: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'blockquote', content: [paragraph(text('a {{x}}'), lineBreak, text('b {{y}}'))] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [paragraph(text('{{name}}'))] }] },
        {
          type: 'table',
          content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [paragraph(text('{{city}}'))] }] }],
        },
        rule,
      ],
    };
    const projection = applyMergeToDoc(template, { ...anna, x: '1', y: '2' });
    expect(allText(projection.doc)).toEqual(['a 1', 'b 2', 'Anna', 'Berlin']);
    expect(projection.doc.content?.[3]).toBe(rule);
    expect(projection.doc.content?.[0].content?.[0].content?.[1]).toBe(lineBreak);
  });

  it('leaves braces that are no placeholder alone, and a template without one is returned as it is', () => {
    const untouched: TipTapNode = { type: 'doc', content: [paragraph(text('{{9name}} und {{ name }}'))] };
    const projection = applyMergeToDoc(untouched, anna);
    expect(projection.doc).toBe(untouched);
    expect(projection.missing).toEqual([]);

    // A block without a placeholder is the block of the template; the document is a copy.
    const template: TipTapNode = { type: 'doc', content: [paragraph(text('Kein Feld')), paragraph(text('{{name}}'))] };
    const merged = applyMergeToDoc(template, anna);
    expect(merged.doc).not.toBe(template);
    expect(merged.doc.content?.[0]).toBe(template.content?.[0]);
  });

  it('fills the fields an object owns, the ones its prototype carries included', () => {
    const [record] = parseMergeSource('constructor,__proto__,toString\na,b,c', 'csv').records;
    const template = paragraph(text('{{constructor}} {{__proto__}} {{toString}}'));
    const projection = applyMergeToDoc(template, record);
    expect(allText(projection.doc)).toEqual(['a b c']);
    expect(projection.missing).toEqual([]);
  });

  it('renders Object.prototype names empty and names them unknown when the record lacks the column', () => {
    // The record carries no such column: `in` would walk the prototype chain
    // and fill native-code text into the document (S4-F3).
    const template = paragraph(
      text('{{constructor}}|{{toString}}|{{valueOf}}|{{hasOwnProperty}}|{{isPrototypeOf}}|{{__proto__}}'),
    );
    const projection = applyMergeToDoc(template, anna);
    expect(allText(projection.doc)).toEqual(['|||||']);
    expect(projection.missing).toEqual([
      'constructor', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', '__proto__',
    ]);
  });

  it('writes a value as text: markup stays markup and a placeholder inside a value is not filled again', () => {
    const template = paragraph(text('{{name}} aus {{city}}'));
    const projection = applyMergeToDoc(template, { name: '<b>Anna</b>', city: '{{name}}' });
    expect(allText(projection.doc)).toEqual(['<b>Anna</b> aus {{name}}']);
    expect(projection.missing).toEqual([]);
  });
});

describe('projecting the page setup', () => {
  const setup: PageSetup = {
    ...DEFAULT_PAGE_SETUP,
    header: { enabled: true, left: 'An {{name}}', right: '{title}' },
    footer: { enabled: true, left: '{{city}}', right: 'Seite {page}' },
    firstPage: {
      header: { enabled: true, left: 'Erste Seite an {{name}}', right: '' },
      footer: { enabled: true, left: 'F {{name}}', right: '' },
    },
    evenPage: { footer: { enabled: true, left: 'E {{nope}}', right: '{{city}}' } },
  };

  it('fills the bands of every kind of page and leaves the tokens of the bands to the render', () => {
    const projected = applyMergeToPageSetup(setup, { name: 'Anna', city: 'Berlin' });
    expect(projected.pageSetup).toEqual({
      ...setup,
      header: { enabled: true, left: 'An Anna', right: '{title}' },
      footer: { enabled: true, left: 'Berlin', right: 'Seite {page}' },
      firstPage: {
        header: { enabled: true, left: 'Erste Seite an Anna', right: '' },
        footer: { enabled: true, left: 'F Anna', right: '' },
      },
      evenPage: { footer: { enabled: true, left: 'E ', right: 'Berlin' } },
    });
    expect(projected.missing).toEqual(['nope']);
    // The template setup keeps its placeholders.
    expect(setup.header.left).toBe('An {{name}}');
    expect(setup.firstPage?.footer?.left).toBe('F {{name}}');
  });

  it('moves the tracked changes of a band with the text a placeholder moves', () => {
    const inserted = { kind: 'insertion', author: 'Ada', date: '2026-12-11T10:00:00.000Z' } as const;
    const tracked: PageSetup = {
      ...DEFAULT_PAGE_SETUP,
      header: {
        enabled: true,
        // 'An {{name}} aus {{city}}!' — the space before the second placeholder and the first placeholder are tracked.
        left: 'An {{name}} aus {{city}}!',
        // 'Sehr geehrte {{name}}' — one tracked run that reaches into the placeholder.
        right: 'Sehr geehrte {{name}}',
        revisions: {
          left: [
            { ...inserted, changeId: 'space', start: 15, end: 16 },
            { ...inserted, changeId: 'name', start: 3, end: 11 },
          ],
          right: [{ ...inserted, changeId: 'salutation', start: 0, end: 15 }],
        },
      },
    };
    deepFreeze(tracked);
    const { header } = applyMergeToPageSetup(tracked, { name: 'Anna', city: 'Berlin' }).pageSetup;
    const chunks = (half: 'left' | 'right'): string[] =>
      bandChunks(header[half], header.revisions?.[half]).map((chunk) => `${chunk.kind}: ${chunk.text}`);

    // The value takes the mark of its placeholder, the space behind it keeps its own place.
    expect(chunks('left')).toEqual(['plain: An ', 'insertion: Anna', 'plain:  aus', 'insertion:  ', 'plain: Berlin!']);
    expect(chunks('right')).toEqual(['insertion: Sehr geehrte Anna']);
    expect(tracked.header.revisions?.left?.[0].start).toBe(15);
  });

  it('names the fields of the bands next to the ones of the body', () => {
    expect(applyMergeToPageSetup(DEFAULT_PAGE_SETUP, {}).missing).toEqual([]);
    const withField: PageSetup = { ...DEFAULT_PAGE_SETUP, header: { enabled: true, left: '{{fehlt}}', right: '' } };
    expect(applyMergeToPageSetup(withField, {}).missing).toEqual(['fehlt']);
  });
});

describe('the fields a template uses', () => {
  const doc: TipTapNode = {
    type: 'doc',
    content: [
      paragraph(text('{{city}}')),
      paragraph(text('{{name}} und {{name}}')),
      paragraph(text('{{name', bold), text('}}')),
    ],
  };
  const setup: PageSetup = {
    ...DEFAULT_PAGE_SETUP,
    header: { enabled: true, left: '{{zip}}', right: '{{name}}' },
  };

  it('lists the body and the bands once each, in the order the text meets them', () => {
    expect(mergeFieldsOf(doc, setup)).toEqual(['city', 'name', 'zip']);
  });

  it('reads the two halves of a band as two texts', () => {
    const split: PageSetup = {
      ...DEFAULT_PAGE_SETUP,
      header: { enabled: true, left: 'An {{na', right: 'me}}' },
    };
    expect(mergeFieldsOf({ type: 'doc', content: [] }, split)).toEqual([]);
  });

  it('names the fields no source fills', () => {
    expect(unknownMergeFields(doc, setup, ['name', 'zip'])).toEqual(['city']);
    expect(unknownMergeFields(doc, setup, ['name', 'zip', 'city'])).toEqual([]);
  });
});

describe('the margin notes of a projection', () => {
  const note = (over: Partial<DocumentComment> = {}): DocumentComment => ({
    id: 'c1',
    author: 'Anna',
    text: 'Bitte {{name}} in {{city}} prüfen.',
    quote: '{{name}} schrieb das.',
    createdAt: '2026-01-01T00:00:00.000Z',
    resolved: false,
    ...over,
  });
  const record: MergeRecord = { name: 'Max', city: 'München' };
  const doc: TipTapNode = { type: 'doc', content: [paragraph(text('Hallo {{name}}'))] };

  it('fills the text and the quote of a note, and leaves the template alone', () => {
    const template = [note()];
    const { comments, missing } = applyMergeToComments(template, record);
    expect(comments[0].text).toBe('Bitte Max in München prüfen.');
    expect(comments[0].quote).toBe('Max schrieb das.');
    expect(missing).toEqual([]);
    // The template keeps its placeholders.
    expect(template[0].text).toBe('Bitte {{name}} in {{city}} prüfen.');
  });

  it('renders a field no record carries empty and names it', () => {
    const { comments, missing } = applyMergeToComments([note({ text: 'Hallo {{unknown}}!' })], record);
    expect(comments[0].text).toBe('Hallo !');
    expect(missing).toEqual(['unknown']);
  });

  it('keeps a note that carries no placeholder the note it was', () => {
    const plain = note({ text: 'Nur Text.', quote: 'Auch nur Text.' });
    const { comments } = applyMergeToComments([plain], record);
    expect(comments[0]).toBe(plain);
  });

  it('names a field that only a margin note uses as unknown', () => {
    expect(unknownMergeFields(doc, DEFAULT_PAGE_SETUP, ['name'])).toEqual([]);
    expect(unknownMergeFields(doc, DEFAULT_PAGE_SETUP, ['name'], [note()])).toEqual(['city']);
  });
});
