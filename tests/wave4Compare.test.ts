// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { computeDiff, parseDocToParagraphs } from '../src/core/docCompare';
import { compareBlockHtml } from '../src/core/docCompareHtml';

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

describe('Comparison blocks carry the safe inline subset only (#84)', () => {
  // The hostile parts of a file: an overlay block, event handlers, a link that
  // would run script, and an image — none of it may reach the modal as markup.
  const hostile =
    'Overlay <a href="https://example.org/a" target="_blank" style="color:red">safe</a> and ' +
    '<a href="javascript:alert(1)" target="_blank">unsafe</a>,<strong>bold</strong> <em>italic</em> ' +
    '<img src="x" onerror="alert(1)">red';
  const safe =
    '<p>Overlay <a href="https://example.org/a" target="_blank" rel="noopener noreferrer">safe</a> and ' +
    'unsafe,<strong>bold</strong> <em>italic</em> red</p>';

  const block = (html: string) =>
    new DOMParser().parseFromString(html, 'text/html').body.firstElementChild!;

  it('drops style and every attribute of a block and keeps its marks and checked links', () => {
    const styled = `<p style="position:fixed;inset:0;z-index:2147483647;background:#fff" onclick="alert(1)" class="ow-x">${hostile}</p>`;
    expect(compareBlockHtml(block(styled))).toBe(safe);
  });

  it('keeps text that arrives as markup entities escaped', () => {
    expect(compareBlockHtml(block('<p>a &lt;script&gt;alert(1)&lt;/script&gt; b</p>'))).toBe(
      '<p>a &lt;script&gt;alert(1)&lt;/script&gt; b</p>',
    );
  });

  it('reads HTML and Markdown files through that serializer', async () => {
    const html = `<!doctype html><html><body><p style="position:fixed;inset:0" onclick="alert(1)">${hostile}</p></body></html>`;
    const md = `${hostile}\n`;
    for (const input of [file('x.html', html), file('x.md', md)]) {
      const paragraphs = await parseDocToParagraphs(input);
      expect(paragraphs).toHaveLength(1);
      expect(paragraphs[0].html).toBe(safe);
    }
  });
});
