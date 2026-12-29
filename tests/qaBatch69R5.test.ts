// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';

import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';

import { exceedsSidecarDocDepth, sanitizeSidecarDoc } from '../src/core/importGuards';
import { KEEP_SETTING_KEY } from '../src/core/keepSetting';
import { jsonToMarkdown, markdownToHtml } from '../src/core/markdown';
import { createLocalSessionStore, type AsyncKeyValueBackend } from '../src/core/sessionStore';
import { applySessionDocument, guardSessionDocStore } from '../src/core/sessionHydration';
import { enCore } from '../src/i18n/en.core';
import { LOCALE_STORAGE_KEY } from '../src/i18n/context';
import { ImageBlock } from '../src/extensions/imageBlock';
import type { TipTapNode } from '../src/types/document';

const SAFE_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const BLOCKED_SRC = 'data:image/svg+xml;base64,PHN2Zy8+';
const VALID_SRC = 'https://example.com/picture.png';

const figure = (src: string) =>
  `<figure><img src="${src}" alt="Chart alt"><figcaption>KEEPCAP</figcaption></figure>`;

/** Each nesting wraps the figure its own way and marks up the lines of a block inside it. */
const NESTINGS = [
  {
    where: 'table cell',
    wrap: (inner: string) => `<table><tr><td><p>Cell</p>${inner}</td></tr></table>`,
    pad: '',
    join: ' ',
  },
  {
    where: 'list item',
    wrap: (inner: string) => `<ul><li><p>Item</p>${inner}</li></ul>`,
    pad: '  ',
    join: '\n',
  },
  {
    where: 'blockquote',
    wrap: (inner: string) => `<blockquote><p>Quote</p>${inner}</blockquote>`,
    pad: '> ',
    join: '\n',
  },
];

/** A blocked image wrapped in blockquotes so that it sits at `depth`. */
const imageAtDepth = (depth: number): TipTapNode => {
  let node: TipTapNode = {
    type: 'image',
    attrs: { src: BLOCKED_SRC, alt: 'Chart alt', caption: 'KEEPCAP' },
  };
  for (let i = 1; i < depth; i += 1) node = { type: 'blockquote', content: [node] };
  return { type: 'doc', content: [node] };
};

describe('#69 R5', () => {
  let editor: Editor | null = null;

  const createEditor = (content: string) =>
    new Editor({
      extensions: [StarterKit, Table, TableRow, TableHeader, TableCell, ImageBlock],
      content,
    });

  const toMarkdown = (ed: Editor) => jsonToMarkdown(ed.getJSON() as TipTapNode);

  afterEach(() => {
    editor?.destroy();
    editor = null;
    localStorage.clear();
  });

  describe.each(NESTINGS)('Markdown export of a figure inside a $where', ({ wrap, pad, join }) => {
    it.each([
      {
        kind: 'blocked',
        src: BLOCKED_SRC,
        line: `\\[${enCore['image.blockedPlaceholder']} — Chart alt\\] KEEPCAP`,
      },
      { kind: 'valid', src: VALID_SRC, line: `![Chart alt](${VALID_SRC})` },
    ])('writes a $kind image and its caption the way the top level does', ({ src, line }) => {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'en');

      editor = createEditor(figure(src));
      const topLevel = toMarkdown(editor).trim();
      expect(topLevel.split('\n')[0]).toBe(line);
      expect(topLevel).toContain('KEEPCAP');

      editor.commands.setContent(wrap(figure(src)));
      const md = toMarkdown(editor);

      expect(md).toContain(
        topLevel
          .split('\n')
          .map((l) => `${pad}${l}`)
          .join(join),
      );
      expect(markdownToHtml(md)).toContain('KEEPCAP');
    });
  });

  describe('image attributes of a simple <figure>', () => {
    it('take data-width and data-align from the <img> when the <figure> carries neither', () => {
      editor = createEditor('<p>Start</p>');

      editor.commands.setContent(
        `<figure><img src="${SAFE_PNG}" alt="Solo" data-width="40" data-align="right"><figcaption>Solo caption</figcaption></figure>`,
      );
      const image = editor.getJSON().content?.[0];
      expect(image?.type).toBe('image');
      expect(image?.attrs?.width).toBe(40);
      expect(image?.attrs?.align).toBe('right');

      // The attributes of the <figure> itself still win.
      editor.commands.setContent(
        `<figure data-width="55" data-align="left"><img src="${SAFE_PNG}" data-width="40" data-align="right"></figure>`,
      );
      expect(editor.getJSON().content?.[0]?.attrs?.width).toBe(55);
      expect(editor.getJSON().content?.[0]?.attrs?.align).toBe('left');
    });

    it('survive reading OpenWrite HTML back, where only the <img> carries data-width', () => {
      editor = createEditor('<p>Start</p>');
      editor.commands.setImageBlock({ src: SAFE_PNG, width: 40, align: 'right' });
      const html = editor.getHTML();
      expect(html).toContain('data-width="40"');

      editor.commands.setContent(html);
      const image = editor.getJSON().content?.find((node) => node.type === 'image');
      expect(image?.attrs?.width).toBe(40);
      expect(image?.attrs?.align).toBe('right');
    });
  });

  describe('blocked image at the depth cap', () => {
    it('keeps its placeholder text below the cap and stays within it at the cap', () => {
      const belowCap = sanitizeSidecarDoc(imageAtDepth(63), 'en');
      expect(exceedsSidecarDocDepth(belowCap)).toBe(false);
      expect(JSON.stringify(belowCap)).toContain('Chart alt');
      expect(JSON.stringify(belowCap)).toContain('KEEPCAP');

      expect(exceedsSidecarDocDepth(sanitizeSidecarDoc(imageAtDepth(64), 'en'))).toBe(false);
    });

    it('does not make the session unsavable on the next autosave after a reload', async () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
      localStorage.setItem(KEEP_SETTING_KEY, 'on');
      editor = createEditor('<p>Start</p>');

      // 63 nested blockquotes put the image at depth 64, the last level the guards accept.
      editor.commands.setContent(
        `${'<blockquote>'.repeat(63)}${figure(BLOCKED_SRC)}${'</blockquote>'.repeat(63)}`,
      );
      const imported = editor.getJSON() as TipTapNode;
      expect(exceedsSidecarDocDepth(imported)).toBe(false);

      const map = new Map<string, unknown>();
      const backend: AsyncKeyValueBackend = {
        name: 'memory',
        get: (key) => Promise.resolve(map.get(key) as never),
        set: (key, value) => {
          map.set(key, value);
          return Promise.resolve();
        },
      };
      const docStore = guardSessionDocStore(
        createLocalSessionStore<unknown>({
          key: 'openwrite.document.v1',
          fallback: { type: 'doc', content: [{ type: 'paragraph' }] },
          backend,
        }),
      );
      expect((await docStore.save(imported)).ok).toBe(true);

      const reloaded = await docStore.load();
      expect(applySessionDocument(editor, reloaded.value)).toBe('applied');
      expect((await docStore.save(editor.getJSON())).ok).toBe(true);
    });
  });
});
