import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { importHtmlDocument, jsonToStandaloneHtml } from '../src/core/htmlCodec';
import {
  isEmptyTextStyle,
  normalizeColor,
  normalizeFontFamily,
  normalizeFontSize,
  normalizeLineHeight,
  normalizeTextAlign,
  paragraphLayoutToCss,
  parseStyleAttribute,
  textStyleToCss,
} from '../src/core/typography';
import { TextStyle } from '../src/extensions/textStyle';
import type { TipTapNode } from '../src/types/document';

const TYPOGRAPHY_DOC: TipTapNode = {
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
          marks: [
            {
              type: 'textStyle',
              attrs: {
                fontFamily: 'Georgia',
                fontSize: 14,
                color: '#c0392b',
                backgroundColor: '#fff3c4',
              },
            },
          ],
          text: 'Beschrifteter Text',
        },
      ],
    },
  ],
};

async function docxXml(bytes: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const file = zip.file('word/document.xml');
  expect(file).not.toBeNull();
  return file!.async('string');
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

describe('typography values are validated before they enter a document', () => {
  it('rejects values that could smuggle CSS into the editor', () => {
    expect(normalizeFontFamily('url(javascript:alert(1))')).toBeNull();
    expect(normalizeFontFamily('Georgia; color: red')).toBeNull();
    expect(normalizeFontFamily('')).toBeNull();
    expect(normalizeColor('rgb(1, 2, 3)')).toBeNull();
    expect(normalizeColor('var(--x)')).toBeNull();
    expect(normalizeColor('#c0392b')).toBe('#c0392b');
    expect(normalizeColor('#ABC')).toBe('#aabbcc');
  });

  it('keeps sizes and line heights inside a usable range', () => {
    expect(normalizeFontSize(999)).toBeNull();
    expect(normalizeFontSize(2)).toBeNull();
    expect(normalizeFontSize(14)).toBe(14);
    expect(normalizeLineHeight(0)).toBeNull();
    expect(normalizeLineHeight(9)).toBeNull();
    expect(normalizeLineHeight(1.5)).toBe(1.5);
    expect(normalizeTextAlign('centre')).toBeNull();
    expect(normalizeTextAlign('justify')).toBe('justify');
  });

  it('reads typography back out of an inline style', () => {
    const { textStyle, layout } = parseStyleAttribute(
      "font-family: 'Georgia'; font-size: 14pt; color: #c0392b; background-color: #fff3c4; text-align: center; line-height: 1.5",
    );
    expect(textStyle).toEqual({
      fontFamily: 'Georgia',
      fontSize: 14,
      color: '#c0392b',
      backgroundColor: '#fff3c4',
    });
    expect(layout).toEqual({ textAlign: 'center', lineHeight: 1.5 });
  });

  it('ignores unknown declarations instead of passing them on', () => {
    const { textStyle, layout } = parseStyleAttribute(
      'position: fixed; background-image: url(evil.png); text-align: right',
    );
    expect(isEmptyTextStyle(textStyle)).toBe(true);
    expect(layout.textAlign).toBe('right');
    expect(textStyleToCss(textStyle)).toBe('');
    expect(paragraphLayoutToCss(layout)).toBe('text-align: right');
  });

  it('refuses a span without typography as a text style', () => {
    const rules = (TextStyle.config.parseHTML as unknown as () => Array<{
      getAttrs: (element: unknown) => unknown;
    }>)();
    const getAttrs = rules[0].getAttrs;
    const element = { getAttribute: () => 'position: fixed' };
    expect(getAttrs(element)).toBe(false);
    const styled = { getAttribute: () => 'font-size: 14pt' };
    expect(getAttrs(styled)).toEqual({});
  });
});

describe('DOCX carries the typography', () => {
  it('writes font, size, colours, alignment and line spacing into the OOXML', async () => {
    const bytes = await exportDocxBytes('Typography', TYPOGRAPHY_DOC);
    const xml = await docxXml(bytes);

    expect(xml).toContain('w:ascii="Georgia"');
    expect(xml).toContain('<w:sz w:val="28"');
    expect(xml).toContain('<w:color w:val="C0392B"');
    expect(xml).toContain('w:fill="FFF3C4"');
    expect(xml).toContain('<w:jc w:val="center"');
    expect(xml).toContain('w:line="360"');
  });

  it('keeps the typography through a DOCX round-trip', async () => {
    const bytes = await exportDocxBytes('Typography', TYPOGRAPHY_DOC);
    const { html } = await importDocxBuffer(toArrayBuffer(bytes));

    expect(html).toContain('text-align: center');
    expect(html).toContain('line-height: 1.5');
    expect(html).toContain("font-family: 'Georgia'");
    expect(html).toContain('font-size: 14pt');
    expect(html).toContain('color: #c0392b');
    expect(html).toContain('background-color: #fff3c4');
  });

  it('leaves a document without typography untouched', async () => {
    const plain: TipTapNode = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nur Text' }] }],
    };
    const bytes = await exportDocxBytes('Plain', plain);
    const { html } = await importDocxBuffer(toArrayBuffer(bytes));

    expect(html).toContain('Nur Text');
    expect(html).not.toContain('style=');
  });
});

describe('HTML carries the typography', () => {
  it('writes the typography into the standalone HTML', () => {
    const html = jsonToStandaloneHtml('Typography', TYPOGRAPHY_DOC);
    expect(html).toContain('text-align: center');
    expect(html).toContain('line-height: 1.5');
    expect(html).toContain("font-family: 'Georgia'");
    expect(html).toContain('font-size: 14pt');
  });

  it('keeps the inline styles when the HTML is imported again', () => {
    const exported = jsonToStandaloneHtml('Typography', TYPOGRAPHY_DOC);
    const imported = importHtmlDocument(exported, 'typography.html');
    expect(imported.html).toContain('text-align: center');
    expect(imported.html).toContain("font-family: 'Georgia'");
  });
});
