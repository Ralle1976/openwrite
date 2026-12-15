// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { computeDiff, parseDocToParagraphs } from '../src/core/docCompare';

const file = (name: string, content: string) => new File([content], name, { type: 'text/plain' });

describe('Document compare', () => {
  it('reads the blocks of a Markdown file', async () => {
    const paragraphs = await parseDocToParagraphs(
      file('notes.md', '# Title\n\nFirst paragraph.\n\nSecond paragraph.'),
    );

    expect(paragraphs.map((p) => [p.nodeType, p.text])).toEqual([
      ['heading', 'Title'],
      ['paragraph', 'First paragraph.'],
      ['paragraph', 'Second paragraph.'],
    ]);
    expect(paragraphs[0].attrs).toEqual({ level: 1 });
    expect(paragraphs[1].html).toBe('<p>First paragraph.</p>');
  });

  it('reads the blocks of a stored OpenWrite document', async () => {
    const paragraphs = await parseDocToParagraphs(
      file(
        'stored.openwrite.json',
        JSON.stringify({
          doc: {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }],
          },
        }),
      ),
    );

    expect(paragraphs).toEqual([
      { index: 0, text: 'Hello', html: '<p>Hello</p>', nodeType: 'paragraph', attrs: undefined },
    ]);
  });

  it('refuses a format it cannot read', async () => {
    await expect(parseDocToParagraphs(file('scan.pdf', 'not a document'))).rejects.toThrow(
      'Unsupported file format for comparison',
    );
  });

  it('reports an unchanged, a removed and an added paragraph in document order', () => {
    const para = (text: string) => ({ index: 0, text, html: `<p>${text}</p>`, nodeType: 'paragraph' });

    const ops = computeDiff([para('Same'), para('Old')], [para('Same'), para('New')]);

    expect(ops.map((op) => [op.type, op.value.text])).toEqual([
      ['equal', 'Same'],
      ['delete', 'Old'],
      ['insert', 'New'],
    ]);
    expect(ops[0].index).toBe(0);
  });

  it('reports nothing but equal operations for two identical documents', () => {
    const para = (text: string) => ({ index: 0, text, html: `<p>${text}</p>`, nodeType: 'paragraph' });

    expect(computeDiff([para('One'), para('Two')], [para('One'), para('Two')]).map((op) => op.type)).toEqual([
      'equal',
      'equal',
    ]);
  });
});
