import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportDocxBytes } from '../src/core/docxCodec';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { TipTapNode } from '../src/types/document';

function paragraph(text: string): TipTapNode {
  return { type: 'paragraph', content: [{ type: 'text', text }] };
}

function listItem(text: string, children: TipTapNode[] = []): TipTapNode {
  return { type: 'listItem', content: children.length > 0 ? children : [paragraph(text)] };
}

async function documentXml(doc: TipTapNode): Promise<string> {
  const bytes = await exportDocxBytes('Lists', doc, undefined, DEFAULT_PAGE_SETUP);
  const zip = await JSZip.loadAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  );
  const file = zip.file('word/document.xml');
  if (!file) throw new Error('word/document.xml is missing from the archive');
  return file.async('string');
}

/** The numbering of every list item of a document, in order. */
function listLevels(xml: string): { level: number; numId: number }[] {
  return [...xml.matchAll(/<w:numPr><w:ilvl w:val="(\d+)"\/><w:numId w:val="(\d+)"\/><\/w:numPr>/g)].map(
    (match) => ({ level: Number(match[1]), numId: Number(match[2]) }),
  );
}

describe('the lists of a Word document', () => {
  it('writes a task item as a list item and not as a paragraph', async () => {
    const xml = await documentXml({
      type: 'doc',
      content: [
        {
          type: 'taskList',
          content: [
            listItem('', [paragraph('Buy milk')]),
            { ...listItem('', [paragraph('Call Ada')]), attrs: { checked: true } },
          ],
        },
      ],
    });

    const items = listLevels(xml);
    expect(items.length).toBe(2);
    // The checkbox is the marker of the item, not a character in the text.
    expect(xml).not.toMatch(/☑/);
    expect(xml).not.toMatch(/☐/);
    expect(xml).toContain('Buy milk');
  });

  it('counts a nested list down through its levels', async () => {
    const xml = await documentXml({
      type: 'doc',
      content: [
        {
          type: 'orderedList',
          content: [
            listItem('', [
              paragraph('First'),
              {
                type: 'orderedList',
                content: [
                  listItem('', [
                    paragraph('Second'),
                    {
                      type: 'orderedList',
                      content: [
                        listItem('', [
                          paragraph('Third'),
                          {
                            type: 'orderedList',
                            content: [listItem('', [paragraph('Fourth')])],
                          },
                        ]),
                      ],
                    },
                  ]),
                ],
              },
            ]),
          ],
        },
      ],
    });

    const items = listLevels(xml);
    expect(items.map((item) => item.level)).toEqual([0, 1, 2, 3]);
  });

  it('starts every ordered list of the document on its own', async () => {
    const xml = await documentXml({
      type: 'doc',
      content: [
        { type: 'orderedList', content: [listItem('', [paragraph('One')])] },
        { type: 'orderedList', content: [listItem('', [paragraph('Two')])] },
      ],
    });

    const items = listLevels(xml);
    expect(items.length).toBe(2);
    // The second list has its own numbering, so it begins at 1 again.
    expect(items[0].numId).not.toBe(items[1].numId);
  });

  it('writes a bullet list as a list item', async () => {
    const xml = await documentXml({
      type: 'doc',
      content: [{ type: 'bulletList', content: [listItem('', [paragraph('A point')])] }],
    });

    expect(listLevels(xml).length).toBe(1);
    expect(xml).toContain('A point');
  });

  it('gives every list level of the document a numbering', async () => {
    const bytes = await exportDocxBytes(
      'Lists',
      {
        type: 'doc',
        content: [{ type: 'orderedList', content: [listItem('', [paragraph('One')])] }],
      },
      undefined,
      DEFAULT_PAGE_SETUP,
    );
    const zip = await JSZip.loadAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    );
    const numbering = await zip.file('word/numbering.xml')!.async('string');

    // Nine levels: a list may be nested deeper than Word shows at first.
    const levels = [...numbering.matchAll(/<w:lvl w:ilvl="(\d+)"/g)].map((m) => Number(m[1]));
    expect(new Set(levels).size).toBe(9);
  });
});
