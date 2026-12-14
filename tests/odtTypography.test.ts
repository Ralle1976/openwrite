import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import type { TipTapMark, TipTapNode } from '../src/types/document';

const STYLED_DOC: TipTapNode = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      attrs: { textAlign: 'center', lineHeight: 1.5 },
      content: [{ type: 'text', text: 'Zentrierter Absatz' }],
    },
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'Beschrifteter Text',
          marks: [
            {
              type: 'textStyle',
              attrs: { fontFamily: 'Georgia', fontSize: 14, color: '#c0392b', backgroundColor: '#fff3c4' },
            },
          ],
        },
      ],
    },
  ],
};

function textDoc(text: string, marks?: TipTapMark[]): TipTapNode {
  return { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text, marks }] }] };
}

/** `content.xml` of the ODT written for a document. */
async function contentXml(doc: TipTapNode): Promise<string> {
  const zip = await JSZip.loadAsync(await exportOdtBytes('Typography', doc));
  const file = zip.file('content.xml');
  expect(file).not.toBeNull();
  return file!.async('string');
}

async function roundTrip(doc: TipTapNode): Promise<string> {
  const bytes = await exportOdtBytes('Typography', doc);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const imported = await importOdtBuffer(buffer);
  return imported.html;
}

/** Names of the XML attributes of one tag, in document order. */
function attributeNames(tag: string): string[] {
  return [...tag.matchAll(/\s([a-z]+:[a-z-]+)="[^"]*"/g)].map((match) => match[1]);
}

describe('ODT carries the typography', () => {
  it('writes the typography into the ODF styles', async () => {
    const content = await contentXml(STYLED_DOC);

    expect(content).toContain('fo:font-family="Georgia"');
    expect(content).toContain('fo:font-size="14pt"');
    expect(content).toContain('fo:color="#c0392b"');
    expect(content).toContain('fo:background-color="#fff3c4"');
    expect(content).toContain('fo:text-align="center"');
    expect(content).toContain('fo:line-height="150%"');
  });

  it('keeps the typography through an ODT round-trip', async () => {
    const html = await roundTrip(STYLED_DOC);

    expect(html).toContain('text-align: center');
    expect(html).toContain('line-height: 1.5');
    expect(html).toContain("font-family: 'Georgia'");
    expect(html).toContain('font-size: 14pt');
    expect(html).toContain('color: #c0392b');
    expect(html).toContain('background-color: #fff3c4');
  });

  it('writes each attribute once when code text also carries a font and a highlight', async () => {
    const content = await contentXml(
      textDoc('Code mit Schrift', [
        { type: 'code' },
        { type: 'textStyle', attrs: { fontFamily: 'Georgia', backgroundColor: '#fff3c4' } },
      ]),
    );
    const props = content.match(/<style:text-properties [^>]*Georgia[^>]*\/>/)?.[0] ?? '';
    const names = attributeNames(props);

    expect(props).not.toBe('');
    expect(new Set(names).size).toBe(names.length);
    expect(props).toContain('fo:font-family="Georgia"');
    expect(props).toContain('fo:background-color="#fff3c4"');
  });

  it('lets the chosen font and highlight replace the code defaults', async () => {
    const html = await roundTrip(
      textDoc('Code mit Schrift', [
        { type: 'code' },
        { type: 'textStyle', attrs: { fontFamily: 'Georgia', backgroundColor: '#fff3c4' } },
      ]),
    );

    expect(html).toContain(
      "<span style=\"font-family: 'Georgia'; background-color: #fff3c4\"><code>Code mit Schrift</code></span>",
    );
  });

  it('keeps a font name that is not allowed in a style name', async () => {
    const content = await contentXml(textDoc('Schrift mit Klammern', [
      { type: 'textStyle', attrs: { fontFamily: 'Arial (Body)' } },
    ]));
    const name = content.match(/<style:style style:name="(T_[^"]*)"/)?.[1] ?? '';

    expect(name).toMatch(/^[A-Za-z_][A-Za-z0-9_.-]*$/);
    expect(content).toContain('fo:font-family="Arial (Body)"');
  });

  it('does not turn a monospace font choice into code on the way back', async () => {
    const html = await roundTrip(
      textDoc('Feste Breite', [{ type: 'textStyle', attrs: { fontFamily: 'Courier New' } }]),
    );

    expect(html).toContain("font-family: 'Courier New'");
    expect(html).not.toContain('<code');
  });

  it('keeps a quote when its paragraph has a layout', async () => {
    const html = await roundTrip({
      type: 'doc',
      content: [
        {
          type: 'blockquote',
          content: [
            {
              type: 'paragraph',
              attrs: { textAlign: 'center', lineHeight: 2 },
              content: [{ type: 'text', text: 'Zentriertes Zitat' }],
            },
          ],
        },
      ],
    });

    expect(html).toContain('<blockquote>');
    expect(html).toContain('text-align: center');
    expect(html).toContain('line-height: 2');
  });
});
