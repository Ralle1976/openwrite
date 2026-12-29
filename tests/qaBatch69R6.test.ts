// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';

import { ImageBlockView } from '../src/components/ImageBlockView';
import { sanitizeSidecarDoc } from '../src/core/importGuards';
import { jsonToMarkdown, markdownToHtml } from '../src/core/markdown';
import { applySessionDocument } from '../src/core/sessionHydration';
import { enCore } from '../src/i18n/en.core';
import { LOCALE_STORAGE_KEY } from '../src/i18n/context';
import { ImageBlock } from '../src/extensions/imageBlock';
import type { TipTapNode } from '../src/types/document';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SRC = 'https://example.com/picture.png';
const BLOCKED_SRC = 'data:image/svg+xml;base64,PHN2Zy8+';
const PLACEHOLDER = enCore['image.blockedPlaceholder'];

/** Alt text that TipTap's default attribute parser reads back as a number or boolean. */
const COERCED = [
  { alt: '2024', saved: 2024 },
  { alt: '0', saved: 0 },
  { alt: 'true', saved: true },
  { alt: 'false', saved: false },
];

const image = (alt: unknown, src: unknown = SRC, caption?: string): TipTapNode => ({
  type: 'image',
  attrs: caption === undefined ? { src, alt } : { src, alt, caption },
});
const doc = (...content: TipTapNode[]): TipTapNode => ({ type: 'doc', content });

describe('#69 R6', () => {
  let editor: Editor | null = null;
  let host: HTMLDivElement | null = null;
  let root: Root | null = null;

  const toMarkdown = (ed: Editor) => jsonToMarkdown(ed.getJSON() as TipTapNode).trim();

  afterEach(async () => {
    editor?.destroy();
    editor = null;
    if (root) {
      await act(() => root!.unmount());
      root = null;
    }
    host?.remove();
    host = null;
    localStorage.clear();
  });

  describe.each(COERCED)('alt text "$alt"', ({ alt, saved }) => {
    it('imports from Markdown as the string it was written as and exports it again', () => {
      editor = new Editor({ extensions: [StarterKit, ImageBlock], content: markdownToHtml(`![${alt}](${SRC})`) });
      const imported = editor.getJSON().content?.find((node) => node.type === 'image');
      expect(imported?.attrs?.alt).toBe(alt);
      expect(editor.getHTML()).toContain(`alt="${alt}"`);
      expect(toMarkdown(editor)).toBe(`![${alt}](${SRC})`);
    });

    it('takes the alt from the <img> of a <figure>', () => {
      editor = new Editor({
        extensions: [StarterKit, ImageBlock],
        content: `<figure><img src="${SRC}" alt="${alt}"><figcaption>KEEPCAP</figcaption></figure>`,
      });
      expect(editor.getHTML()).toContain(`alt="${alt}"`);
      expect(toMarkdown(editor)).toBe(`![${alt}](${SRC})\n*KEEPCAP*`);
    });

    it('reads a saved session whose alt is a number or boolean', () => {
      editor = new Editor({ extensions: [StarterKit, ImageBlock], content: '<p>Start</p>' });
      expect(applySessionDocument(editor, doc(image(saved)))).toBe('applied');
      expect(editor.getJSON().content?.[0]?.attrs?.alt).toBe(alt);
      expect(editor.getHTML()).toContain(`alt="${alt}"`);
      expect(toMarkdown(editor)).toBe(`![${alt}](${SRC})`);
    });

    it('keeps the alt when a sidecar document is sanitized and exported', () => {
      expect(sanitizeSidecarDoc(doc(image(saved)), 'en').content?.[0]?.attrs?.alt).toBe(alt);
      expect(jsonToMarkdown(doc(image(saved))).trim()).toBe(`![${alt}](${SRC})`);
    });

    it('keeps the alt in the placeholder text of a blocked image', () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
      const line = `\\[${PLACEHOLDER} — ${alt}\\] KEEPCAP`;
      expect(jsonToMarkdown(doc(image(saved, BLOCKED_SRC, 'KEEPCAP'))).trim()).toBe(line);

      const placeholder = sanitizeSidecarDoc(doc(image(saved, BLOCKED_SRC, 'KEEPCAP')), 'en')
        .content?.[0];
      expect(placeholder?.type).toBe('paragraph');
      expect(placeholder?.content?.[0]?.text).toBe(`[${PLACEHOLDER} — ${alt}] KEEPCAP`);
    });
  });

  it('still drops an alt that is not text and a src that is not a string', () => {
    const hostile = { toString: 1, valueOf: 1 };
    const blocked = sanitizeSidecarDoc(
      doc({ type: 'image', attrs: { src: hostile, alt: hostile, caption: 'KEEPCAP' } }),
      'en',
    ).content?.[0];
    expect(blocked?.type).toBe('paragraph');
    expect(blocked?.content?.[0]?.text).toBe(`[${PLACEHOLDER}] KEEPCAP`);

    for (const alt of [['a'], () => 'a', null, { text: 'a' }]) {
      expect(sanitizeSidecarDoc(doc(image(alt)), 'en').content?.[0]?.attrs?.alt).toBeUndefined();
    }
  });

  it('ImageBlockView gives the <img> a numeric alt and shows a boolean alt in the placeholder', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    const render = (attrs: Record<string, unknown>) =>
      act(() => {
        root!.render(
          React.createElement(ImageBlockView, {
            node: { attrs } as never,
            selected: false,
            updateAttributes: () => {},
            deleteNode: () => {},
            editor: { isEditable: false } as unknown as Editor,
            getPos: () => 0,
            decorations: [] as never,
            innerDecorations: [] as never,
            extension: ImageBlock as never,
            HTMLAttributes: {},
            view: {} as never,
          }),
        );
      });

    render({ src: SRC, alt: 2024, width: 75, caption: '', align: 'center' });
    expect(host.querySelector('img')?.getAttribute('alt')).toBe('2024');

    render({ src: '', alt: false, width: 75, caption: 'KEEPCAP', align: 'center' });
    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('.ow-image-placeholder-alt')?.textContent).toBe('false');
  });

  describe.each([
    {
      where: 'quote inside a quote',
      wrap: (inner: string) =>
        `<blockquote><p>Outer</p><blockquote><p>Inner</p>${inner}</blockquote></blockquote>`,
      lines: ['> Outer', '> > Inner'],
      pad: '> > ',
    },
    {
      where: 'quote inside a list item',
      wrap: (inner: string) => `<ul><li><p>Item</p><blockquote><p>Quoted</p>${inner}</blockquote></li></ul>`,
      lines: ['- Item', '  > Quoted'],
      pad: '  > ',
    },
    {
      where: 'list inside a quote',
      wrap: (inner: string) => `<blockquote><p>Quoted</p><ul><li><p>Item</p>${inner}</li></ul></blockquote>`,
      lines: ['> Quoted', '> - Item'],
      pad: '>   ',
    },
  ])('Markdown export of a figure inside a $where', ({ wrap, lines, pad }) => {
    it.each([
      { kind: 'valid', src: SRC },
      { kind: 'blocked', src: BLOCKED_SRC },
    ])('keeps a $kind image and its caption', ({ src }) => {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
      const figure = `<figure><img src="${src}" alt="Chart alt"><figcaption>KEEPCAP</figcaption></figure>`;

      editor = new Editor({ extensions: [StarterKit, ImageBlock], content: figure });
      const topLevel = toMarkdown(editor).trim();

      editor.commands.setContent(wrap(figure));
      const md = toMarkdown(editor);

      expect(md.split('\n')).toEqual([...lines, ...topLevel.split('\n').map((line) => `${pad}${line}`)]);
      expect(markdownToHtml(md)).toContain('KEEPCAP');
    });
  });

  it('writes the list marker on the image line only, so its caption does not open a second item', () => {
    const md = jsonToMarkdown(
      doc(
        { type: 'bulletList', content: [{ type: 'listItem', content: [image('Chart', SRC, 'KEEPCAP')] }] },
        { type: 'orderedList', content: [{ type: 'listItem', content: [image('Chart', SRC, 'KEEPCAP')] }] },
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: false },
              content: [image('Chart', SRC, 'KEEPCAP')],
            },
          ],
        },
      ),
    ).trim();
    const imageLine = `![Chart](${SRC})`;
    expect(md.split('\n')).toEqual([
      `- ${imageLine}`,
      '  *KEEPCAP*',
      '',
      `1. ${imageLine}`,
      '   *KEEPCAP*',
      '',
      `- [ ] ${imageLine}`,
      '  *KEEPCAP*',
    ]);
    expect(markdownToHtml(md).split('<li').length - 1).toBe(3);
  });
});
