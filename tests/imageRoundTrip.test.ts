import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportDocxBytes } from '../src/core/docxCodec';
import { exportOdtBytes } from '../src/core/odtCodec';
import { importOdtBuffer } from '../src/core/odtImport';
import { serializeBlockHtml } from '../src/core/htmlSerializer';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { TipTapNode } from '../src/types/document';

/** A picture of one pixel — a square, so a wrong height would show. */
const SQUARE_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function image(align: string, width: number, caption = ''): TipTapNode {
  return {
    type: 'image',
    attrs: { src: SQUARE_PNG, alt: 'A square', width, caption, align },
  };
}

async function unzip(bytes: Uint8Array, name: string): Promise<string> {
  const zip = await JSZip.loadAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  );
  const file = zip.file(name);
  if (!file) throw new Error(`${name} is missing from the archive`);
  return file.async('string');
}

describe('the picture of a document', () => {
  it('keeps its width, its caption and its alignment in the Word file', async () => {
    const bytes = await exportDocxBytes(
      'Picture',
      { type: 'doc', content: [image('right', 50, 'A caption')] },
      undefined,
      DEFAULT_PAGE_SETUP,
    );
    const xml = await unzip(bytes, 'word/document.xml');

    // The picture stands where the writer put it.
    expect(xml).toMatch(/<w:jc w:val="right"\/>/);
    // The caption follows the picture.
    expect(xml).toContain('A caption');
    // The width is a share of the text area of the page.
    const extent = /<wp:extent cx="(\d+)" cy="(\d+)"\/>/.exec(xml);
    expect(extent).not.toBeNull();
    const width = Number(extent![1]);
    const height = Number(extent![2]);
    // Half of the text width of an A4 page.
    expect(width).toBe(Math.round(Math.round(9638 / 15) * 0.5) * 9525);
    // A square picture stays a square.
    expect(height).toBe(width);
  });

  it('keeps its width, its caption and its alignment in the OpenDocument file', async () => {
    const bytes = await exportOdtBytes(
      'Picture',
      { type: 'doc', content: [image('left', 50, 'A caption')] },
      undefined,
      DEFAULT_PAGE_SETUP,
    );
    const content = await unzip(bytes, 'content.xml');

    // Half of the text width of the page, in millimetres.
    expect(content).toMatch(/svg:width="85\.00mm"/);
    // A square picture stays a square.
    expect(content).toMatch(/svg:height="85\.00mm"/);
    // The picture stands where the writer put it.
    expect(content).toMatch(/fo:text-align="left"/);
    expect(content).toContain('A caption');
  });

  it('keeps its width, its caption and its alignment in the HTML export', () => {
    const html = serializeBlockHtml(image('center', 40, 'A caption'));

    expect(html).toMatch(/<figure style="text-align:center;/);
    expect(html).toMatch(/data-align="center"/);
    expect(html).toMatch(/style="width:40%;/);
    expect(html).toMatch(/<figcaption>A caption<\/figcaption>/);
  });

  it('centers a picture without an alignment of its own', () => {
    const html = serializeBlockHtml({
      type: 'image',
      attrs: { src: SQUARE_PNG, alt: '', width: 75 },
    });

    expect(html).toMatch(/<figure style="text-align:center;/);
  });

  it('reads the picture back with its width, its caption and its alignment', async () => {
    const bytes = await exportOdtBytes(
      'Picture',
      { type: 'doc', content: [image('right', 50, 'A caption')] },
      undefined,
      DEFAULT_PAGE_SETUP,
    );
    const imported = await importOdtBuffer(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    );

    expect(imported.html).toMatch(/<figure data-ow-image/);
    // The width comes back as a share of the text area.
    expect(imported.html).toMatch(/data-width="50"/);
    // The picture stands where the writer put it.
    expect(imported.html).toMatch(/data-align="right"/);
    // The caption belongs to the picture.
    expect(imported.html).toMatch(/<figcaption>A caption<\/figcaption>/);
  });
});
