// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';

import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';

import { dropFile } from '../src/components/canvasDrop';
import { ImageBlockView } from '../src/components/ImageBlockView';
import { InsertGroup } from '../src/components/InsertGroup';
import { PagedPreview } from '../src/components/PagedPreview';
import { RibbonInsertTab } from '../src/components/ribbon/InsertTab';
import { sanitizeHtmlUrl, sanitizeImportedHtml } from '../src/core/htmlSanitizer';
import { SidecarDepthError } from '../src/core/importGuards';
import { KEEP_SETTING_KEY } from '../src/core/keepSetting';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import {
  applySessionDocument,
  guardSessionDocStore,
  parseHtmlSessionDocument,
  parseSessionDocument,
} from '../src/core/sessionHydration';
import { ImageBlock } from '../src/extensions/imageBlock';
import { createLinkExtension, useDocumentEditor } from '../src/hooks/useDocumentEditor';
import { useDocumentIO, type DocumentIO } from '../src/hooks/useDocumentIO';
import { useDocumentLibrary, type UseDocumentLibrary } from '../src/hooks/useDocumentLibrary';
import { createLocalSessionStore, type AsyncKeyValueBackend } from '../src/core/sessionStore';
import { I18nProvider, LOCALE_STORAGE_KEY } from '../src/i18n/context';
import type { TipTapNode } from '../src/types/document';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SAFE_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const SAFE_AVIF = 'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUI=';

describe('QA Batch #69-#70 editor, view, and preview security hardening', () => {
  let host: HTMLDivElement | null = null;
  let root: Root | null = null;
  let editor: Editor | null = null;

  afterEach(async () => {
    if (editor) {
      editor.destroy();
      editor = null;
    }
    if (root) {
      await act(() => root!.unmount());
      root = null;
    }
    host?.remove();
    host = null;
    localStorage.clear();
  });

  it('#69: TipTap Link extension rejects javascript:, vbscript:, entity-encoded, and data: URLs while allowing safe links', () => {
    editor = new Editor({
      extensions: [StarterKit, createLinkExtension()],
      content: '<p>Click me</p>',
    });

    editor.commands.setTextSelection({ from: 1, to: 9 });
    for (const unsafeUrl of [
      'javascript:alert(1)',
      'vbscript:msgbox(1)',
      '&#106;avascript:alert(1)',
      'java\tscript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      'ftp://files.example.com/a',
    ]) {
      const ok = editor.commands.setLink({ href: unsafeUrl });
      expect(ok, unsafeUrl).toBe(false);
      expect(editor.getHTML(), unsafeUrl).not.toContain('href=');
    }

    for (const safeUrl of [
      'https://example.com/docs',
      'http://example.com',
      'mailto:team@example.com',
      'tel:+49123456',
      '#section-1',
      '/docs/guide.html',
    ]) {
      const ok = editor.commands.setLink({ href: safeUrl });
      expect(ok, safeUrl).toBe(true);
      expect(editor.getHTML(), safeUrl).toContain(`href="${safeUrl}"`);
    }
  });

  it('#69: parseSessionDocument sanitizes unsafe link/image URLs before building ProseMirror nodes', () => {
    editor = new Editor({
      extensions: [StarterKit, Link.configure({ openOnClick: false }), ImageBlock],
      content: '<p>Base</p>',
    });

    const hostileDoc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Bad', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] },
            { type: 'text', text: ' ' },
            { type: 'text', text: 'Good', marks: [{ type: 'link', attrs: { href: 'https://example.com' } }] },
          ],
        },
        { type: 'image', attrs: { src: 'data:image/svg+xml;base64,PHN2Zy8+', alt: 'Bad SVG' } },
        { type: 'image', attrs: { src: SAFE_PNG, alt: 'Good PNG' } },
      ],
    };

    const parsed = parseSessionDocument(editor.schema, hostileDoc);
    expect(parsed).not.toBeNull();
    const json = parsed!.toJSON() as TipTapNode;
    const serialized = JSON.stringify(json);
    expect(serialized).not.toContain('javascript:');
    expect(serialized).not.toContain('data:image/svg+xml');
    expect(serialized).toContain('https://example.com');
    expect(serialized).toContain(SAFE_PNG);
  });

  it('#69: ImageBlock rejects unsafe src in setImageBlock, parseHTML, and renderHTML', () => {
    editor = new Editor({
      extensions: [StarterKit, ImageBlock],
      content: '<p>Intro</p>',
    });

    for (const badSrc of [
      'javascript:alert(1)',
      'vbscript:msgbox(1)',
      'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+',
      'data:text/html,<script>alert(1)</script>',
    ]) {
      expect(editor.commands.setImageBlock({ src: badSrc, alt: 'Bad' }), badSrc).toBe(false);
    }
    expect(editor.getHTML()).not.toContain('<img');

    // Direct HTML parse also drops unsafe src
    editor.commands.setContent('<img src="data:image/svg+xml;base64,PHN2Zy8+" alt="Bad"><p>Kept</p>');
    expect(editor.getHTML()).not.toContain('data:image/svg+xml');
    expect(editor.getHTML()).toContain('Kept');

    // Safe raster PNG image succeeds
    expect(editor.commands.setImageBlock({ src: SAFE_PNG, alt: 'Safe PNG' })).toBe(true);
    expect(editor.getHTML()).toContain(SAFE_PNG);
  });

  it('#69: ImageBlockView refuses to render unsafe src attributes into <img>', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    const fakeEditor = { isEditable: false } as unknown as Editor;
    const renderNode = async (src: string) => {
      await act(async () => {
        root!.render(
          React.createElement(ImageBlockView, {
            node: { attrs: { src, alt: 'Test', width: 75, caption: '', align: 'center' } } as never,
            selected: false,
            updateAttributes: () => {},
            deleteNode: () => {},
            editor: fakeEditor,
            getPos: () => 0,
            decorations: [] as never,
            innerDecorations: [] as never,
            extension: ImageBlock as never,
            HTMLAttributes: {},
            view: {} as never,
          }),
        );
      });
    };

    await renderNode('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+');
    expect(host.querySelector('img')).toBeNull();

    await renderNode('javascript:alert(1)');
    expect(host.querySelector('img')).toBeNull();

    await renderNode(SAFE_PNG);
    const safeImg = host.querySelector('img');
    expect(safeImg).not.toBeNull();
    expect(safeImg?.getAttribute('src')).toBe(sanitizeHtmlUrl(SAFE_PNG, true));
  });

  it('#69: PagedPreview sanitizes unsafe links and images before dangerouslySetInnerHTML while keeping safe content', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    const hostileHtml = [
      '<p><a href="javascript:alert(1)">Bad JS Link</a> <a href="vbscript:msgbox(1)">Bad VBS</a> <a href="https://example.com/ok">Good Link</a></p>',
      '<figure data-ow-image="" data-align="center"><img src="data:image/svg+xml;base64,PHN2Zy8+" alt="Bad SVG"></figure>',
      `<figure data-ow-image="" data-align="center"><img src="${SAFE_PNG}" alt="Good PNG"></figure>`,
      '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><input type="checkbox" checked="" disabled=""> Task kept</li></ul>',
    ].join('');

    await act(async () => {
      root!.render(
        React.createElement(
          I18nProvider,
          null,
          React.createElement(PagedPreview, {
            title: 'Security Preview',
            html: hostileHtml,
            sources: [
              {
                id: 's1',
                citationKey: 'bad',
                author: 'Author',
                title: 'Source',
                year: '2026',
                publisher: '',
                url: 'javascript:alert(1)',
              },
            ],
            pageSetup: DEFAULT_PAGE_SETUP,
            templatePageSetup: DEFAULT_PAGE_SETUP,
            zoom: 100,
            author: 'Reviewer',
          }),
        ),
      );
    });

    const anchors = Array.from(host.querySelectorAll('a'));
    for (const anchor of anchors) {
      const href = anchor.getAttribute('href') ?? '';
      expect(href).not.toMatch(/^\s*(javascript|vbscript|data):/i);
    }
    expect(anchors.some((a) => a.getAttribute('href') === 'https://example.com/ok')).toBe(true);

    const imgs = Array.from(host.querySelectorAll('img'));
    for (const img of imgs) {
      const src = img.getAttribute('src') ?? '';
      expect(src).not.toContain('data:image/svg+xml');
    }
    expect(imgs.some((img) => img.getAttribute('src') === SAFE_PNG)).toBe(true);
    expect(host.querySelector('input[type="checkbox"]')).not.toBeNull();
  });

  it('#69 R2: parseSessionDocument preserves AVIF, keeps visible placeholder+caption for SVG, and rejects depth > 64', () => {
    editor = new Editor({
      extensions: [StarterKit, Link.configure({ openOnClick: false }), ImageBlock],
      content: '<p>Base</p>',
    });

    const mixedDoc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'image', attrs: { src: SAFE_AVIF, alt: 'AVIF ok', caption: 'AVIF caption' } },
        {
          type: 'image',
          attrs: {
            src: 'data:image/svg+xml;base64,PHN2Zy8+',
            alt: 'Legacy icon',
            caption: 'Kept SVG caption',
          },
        },
      ],
    };

    const parsed = parseSessionDocument(editor.schema, mixedDoc);
    expect(parsed).not.toBeNull();
    const serialized = JSON.stringify(parsed!.toJSON());
    expect(serialized).toContain(SAFE_AVIF);
    expect(serialized).not.toContain('data:image/svg+xml');
    expect(serialized).toContain('Kept SVG caption');

    let deepNode: TipTapNode = {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Deep leaf' }],
    };
    for (let i = 0; i < 66; i += 1) {
      deepNode = { type: 'blockquote', content: [deepNode] };
    }
    expect(parseSessionDocument(editor.schema, { type: 'doc', content: [deepNode] })).toBeNull();
  });

  it('#69 R2: ImageBlock allows AVIF and ImageBlockView shows visible placeholder when src is blocked', async () => {
    editor = new Editor({
      extensions: [StarterKit, ImageBlock],
      content: '<p>Intro</p>',
    });

    expect(editor.commands.setImageBlock({ src: SAFE_AVIF, alt: 'Safe AVIF' })).toBe(true);
    expect(editor.getHTML()).toContain(SAFE_AVIF);

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    const fakeEditor = { isEditable: false } as unknown as Editor;
    await act(async () => {
      root!.render(
        React.createElement(ImageBlockView, {
          node: {
            attrs: {
              src: 'data:image/svg+xml;base64,PHN2Zy8+',
              alt: 'Vector chart',
              width: 75,
              caption: 'Chart caption',
              align: 'center',
            },
          } as never,
          selected: false,
          updateAttributes: () => {},
          deleteNode: () => {},
          editor: fakeEditor,
          getPos: () => 0,
          decorations: [] as never,
          innerDecorations: [] as never,
          extension: ImageBlock as never,
          HTMLAttributes: {},
          view: {} as never,
        }),
      );
    });

    expect(host.querySelector('img')).toBeNull();
    const placeholder = host.querySelector('.ow-image-placeholder');
    expect(placeholder).not.toBeNull();
    expect(host.textContent).toContain('Chart caption');
  });

  it('#69 R2: InsertGroup, RibbonInsertTab, and canvasDrop narrow accept to safe formats and surface status on rejected image', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    editor = new Editor({
      extensions: [StarterKit, ImageBlock],
      content: '<p>Body</p>',
    });

    const onStatus = vi.fn();
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    await act(async () => {
      root!.render(
        React.createElement(
          I18nProvider,
          null,
          React.createElement(
            React.Fragment,
            null,
            React.createElement(InsertGroup, { editor, onStatusMessage: onStatus }),
            React.createElement(RibbonInsertTab, {
              editor: editor!,
              onNewDocument: () => {},
              onInvalidLink: () => {},
              onOpenPageSetup: () => {},
              onEditHeader: () => {},
              onEditFooter: () => {},
              onOpenMerge: () => {},
              onOpenLibrary: () => {},
              onStatusMessage: onStatus,
            }),
          ),
        ),
      );
    });

    const fileInputs = Array.from(host.querySelectorAll<HTMLInputElement>('input[type="file"]'));
    expect(fileInputs).toHaveLength(2);
    for (const input of fileInputs) {
      const accept = input.getAttribute('accept') ?? '';
      expect(accept).not.toBe('image/*');
      expect(accept).toContain('image/png');
      expect(accept).toContain('image/avif');
      expect(accept).not.toContain('image/svg+xml');
    }

    // Selecting an SVG via either file input triggers a visible status message instead of failing silently.
    const svgFile = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'diagram.svg', {
      type: 'image/svg+xml',
    });
    for (const input of fileInputs) {
      Object.defineProperty(input, 'files', { value: [svgFile], configurable: true });
      await act(async () => {
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 40));
      });
    }
    expect(onStatus).toHaveBeenCalledTimes(2);
    expect(onStatus.mock.calls[0][0]).toContain('AVIF');

    // Dropping an unsupported SVG image triggers the rejection callback instead of failing silently.
    const onRejected = vi.fn();
    const dropEvent = {
      defaultPrevented: false,
      preventDefault: vi.fn(),
      dataTransfer: { files: [svgFile] },
    } as unknown as React.DragEvent<HTMLElement>;

    dropFile(dropEvent, editor, () => {}, onRejected);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onRejected).toHaveBeenCalledTimes(1);
    expect(editor.getHTML()).not.toContain('<img');
  });

  it('#69 R2: useDocumentEditor surfaces status message on rejected SVG paste and drop', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    const setStatusMessage = vi.fn();
    let capturedEditor: Editor | null = null;
    const noop = () => {};
    const store = createLocalSessionStore<unknown>({
      key: 'test-doc-r2',
      fallback: { type: 'doc', content: [{ type: 'paragraph' }] },
      backend: null,
    });

    const Harness: React.FC = () => {
      const hydratedRef = React.useRef(true);
      const ed = useDocumentEditor({
        content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hi' }] }] },
        hydratedRef,
        docStore: store,
        setDocSnapshot: noop,
        setActiveHeadingIndex: noop,
        setCanCommentSelection: noop,
        setActiveCommentId: noop,
        setStatusMessage,
      });
      capturedEditor = ed;
      return null;
    };

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(React.createElement(I18nProvider, null, React.createElement(Harness)));
    });

    expect(capturedEditor).not.toBeNull();
    const ed = capturedEditor as unknown as Editor;
    ed.setEditable(true, false);

    const svgFile = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'bad.svg', {
      type: 'image/svg+xml',
    });

    const handlePaste = ed.options.editorProps.handlePaste!;
    const pasteHandled = handlePaste(
      ed.view,
      { clipboardData: { files: [svgFile] } } as unknown as ClipboardEvent,
      {} as never,
    );
    expect(pasteHandled).toBe(true);

    const handleDrop = ed.options.editorProps.handleDrop!;
    const dropHandled = handleDrop(
      ed.view,
      { preventDefault: vi.fn(), dataTransfer: { files: [svgFile] } } as unknown as DragEvent,
      {} as never,
      false,
    );
    expect(dropHandled).toBe(true);

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });

    expect(setStatusMessage).toHaveBeenCalledTimes(2);
    expect(String(setStatusMessage.mock.calls[0][0])).toContain('AVIF');
    expect(String(setStatusMessage.mock.calls[1][0])).toContain('AVIF');
    expect(ed.getHTML()).not.toContain('<img');
  });

  it('#69 R3: ImageBlockView and ImageBlock.renderHTML handle hostile object width without TypeError', async () => {
    const hostileObj = { toString: 1, valueOf: 1 };
    editor = new Editor({
      extensions: [StarterKit, ImageBlock],
      content: {
        type: 'doc',
        content: [
          {
            type: 'image',
            attrs: { src: SAFE_PNG, alt: 'Safe', width: hostileObj, caption: 'Cap' },
          },
        ],
      } as unknown as TipTapNode,
    });
    expect(editor.getHTML()).toContain('data-width="75"');

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    const fakeEditor = { isEditable: false } as unknown as Editor;

    await act(async () => {
      root!.render(
        React.createElement(ImageBlockView, {
          node: {
            attrs: { src: SAFE_PNG, alt: 'Safe', width: hostileObj, caption: 'Cap', align: 'center' },
          } as never,
          selected: false,
          updateAttributes: () => {},
          deleteNode: () => {},
          editor: fakeEditor,
          getPos: () => 0,
          decorations: [] as never,
          innerDecorations: [] as never,
          extension: ImageBlock as never,
          HTMLAttributes: {},
          view: {} as never,
        }),
      );
    });

    const frame = host.querySelector<HTMLDivElement>('.ow-image-frame');
    expect(frame?.style.width).toBe('75%');
    expect(host.querySelector('img')?.getAttribute('src')).toBe(SAFE_PNG);
  });

  it('#69 R3: HTML import/paste preserves visible placeholder with alt and caption for blocked figures and images', () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    editor = new Editor({
      extensions: [StarterKit, ImageBlock],
      content: '<p>Start</p>',
    });

    // Direct paste of figure[data-ow-image] with blocked SVG src
    editor.commands.setContent(
      '<figure data-ow-image="" data-align="center"><img src="data:image/svg+xml;base64,PHN2Zy8+" alt="Vector chart"><figcaption>Figure 1: Architecture</figcaption></figure><p>After</p>',
    );
    const directHtml = editor.getHTML();
    expect(directHtml).not.toContain('<img');
    expect(directHtml).not.toContain('data:image/svg+xml');
    expect(directHtml).toContain('ow-image-placeholder');
    expect(directHtml).toContain('Vector chart');
    expect(directHtml).toContain('Figure 1: Architecture');
    expect(directHtml).toContain('After');

    // Sanitized HTML import path (sanitizeImportedHtml strips unsafe src attribute from <img>)
    const sanitized = sanitizeImportedHtml(
      '<figure><img src="data:image/svg+xml;base64,PHN2Zy8+" alt="Imported SVG"><figcaption>Figure 2: Imported</figcaption></figure><img src="javascript:alert(1)" alt="Bare JS Img"><p>Tail</p>',
    );
    editor.commands.setContent(sanitized);
    const importedHtml = editor.getHTML();
    expect(importedHtml).not.toContain('<img');
    expect(importedHtml).not.toContain('javascript:');
    expect(importedHtml).toContain('ow-image-placeholder');
    expect(importedHtml).toContain('Imported SVG');
    expect(importedHtml).toContain('Figure 2: Imported');
    expect(importedHtml).toContain('Bare JS Img');
    expect(importedHtml).toContain('Tail');
  });

  it('#69 R3: saveActiveToLibrary visibly rejects documents nested deeper than 64 levels (33+ list levels)', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    localStorage.setItem(KEEP_SETTING_KEY, 'on');
    let list: TipTapNode = {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Nested item' }],
    };
    for (let i = 0; i < 33; i += 1) {
      list = { type: 'bulletList', content: [{ type: 'listItem', content: [list] }] };
    }
    const deepDoc: TipTapNode = { type: 'doc', content: [list] };

    const setStatusMessage = vi.fn();
    let capturedLibrary: UseDocumentLibrary | null = null;
    const noop = () => {};

    const Harness: React.FC = () => {
      capturedLibrary = useDocumentLibrary({
        editor: null,
        docSnapshot: deepDoc,
        title: 'Deep List Doc',
        comments: [],
        sources: [],
        pageSetup: DEFAULT_PAGE_SETUP,
        wordCount: 2,
        keeping: true,
        setTitle: noop,
        setComments: noop,
        setSources: noop,
        setPageSetup: noop,
        setDocSnapshot: noop,
        setPendingDraft: noop,
        setActiveCommentId: noop,
        setActiveModal: noop,
        setStatusMessage,
      });
      return null;
    };

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(React.createElement(I18nProvider, null, React.createElement(Harness)));
    });

    expect(capturedLibrary).not.toBeNull();
    await act(async () => {
      capturedLibrary!.saveActiveToLibrary();
    });

    expect(capturedLibrary!.entries).toHaveLength(0);
    expect(setStatusMessage).toHaveBeenCalledTimes(1);
    expect(String(setStatusMessage.mock.calls[0][0]).toLowerCase()).toContain('depth');
    expect(String(setStatusMessage.mock.calls[0][0]).toLowerCase()).not.toContain('stored');
  });

  it('#69 R4: generic <figure> rule preserves multi-image, text+table+image, and nested figure galleries', () => {
    const SAFE_PNG_2 =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    editor = new Editor({
      extensions: [StarterKit, Table, TableRow, TableHeader, TableCell, ImageBlock],
      content: '<p>Start</p>',
    });

    // 1. Two PNGs inside one <figure> must keep both images.
    editor.commands.setContent(
      `<figure><img src="${SAFE_PNG}" alt="First"><img src="${SAFE_PNG_2}" alt="Second"><figcaption>Pair</figcaption></figure>`,
    );
    const twoImgJson = JSON.stringify(editor.getJSON());
    expect(twoImgJson).toContain(SAFE_PNG);
    expect(twoImgJson).toContain(SAFE_PNG_2);
    expect(twoImgJson).toContain('Pair');

    // 2. Text + table + image inside one <figure> must keep all three.
    editor.commands.setContent(
      `<figure><p>Lead paragraph</p><table><tr><th>Col</th></tr><tr><td>CellVal</td></tr></table><img src="${SAFE_PNG}" alt="Diagram"></figure>`,
    );
    const mixedJson = JSON.stringify(editor.getJSON());
    expect(mixedJson).toContain('Lead paragraph');
    expect(mixedJson).toContain('CellVal');
    expect(mixedJson).toContain('"type":"table"');
    expect(mixedJson).toContain(SAFE_PNG);

    // 3. Nested figure gallery must preserve every nested figure, its caption, and gallery title.
    editor.commands.setContent(
      `<figure><figure><img src="${SAFE_PNG}" alt="One"><figcaption>Cap 1</figcaption></figure><figure><img src="${SAFE_PNG_2}" alt="Two"><figcaption>Cap 2</figcaption></figure><figcaption>Gallery Title</figcaption></figure>`,
    );
    const galleryJson = editor.getJSON() as TipTapNode;
    const galleryImages = (galleryJson.content ?? []).filter((n) => n.type === 'image');
    expect(galleryImages).toHaveLength(2);
    expect(galleryImages[0]?.attrs?.src).toBe(SAFE_PNG);
    expect(galleryImages[0]?.attrs?.caption).toBe('Cap 1');
    expect(galleryImages[1]?.attrs?.src).toBe(SAFE_PNG_2);
    expect(galleryImages[1]?.attrs?.caption).toBe('Cap 2');
    expect(JSON.stringify(galleryJson)).toContain('Gallery Title');

    // 4. Control: single-image <figure> still parses as one ImageBlock with caption.
    editor.commands.setContent(
      `<figure><img src="${SAFE_PNG}" alt="Solo"><figcaption>Solo caption</figcaption></figure>`,
    );
    const soloJson = editor.getJSON() as TipTapNode;
    expect(soloJson.content).toHaveLength(1);
    expect(soloJson.content?.[0]?.type).toBe('image');
    expect(soloJson.content?.[0]?.attrs?.alt).toBe('Solo');
    expect(soloJson.content?.[0]?.attrs?.caption).toBe('Solo caption');
  });

  it('#69 R4: single-<img> paste sanitizes unsafe src directly in editor JSON (never keeps javascript: or svg)', () => {
    editor = new Editor({
      extensions: [StarterKit, ImageBlock],
      content: '<p>Start</p>',
    });

    editor.commands.setContent(
      '<img src="javascript:alert(1)" alt="JS Img"><img src="data:image/svg+xml;base64,PHN2Zy8+" alt="SVG Img"><p>After</p>',
    );
    const json = editor.getJSON() as TipTapNode;
    const serialized = JSON.stringify(json);
    expect(serialized).not.toContain('javascript:');
    expect(serialized).not.toContain('data:image/svg+xml');
    const images = (json.content ?? []).filter((n) => n.type === 'image');
    expect(images).toHaveLength(2);
    expect(images[0]?.attrs?.src).toBe('');
    expect(images[0]?.attrs?.alt).toBe('JS Img');
    expect(images[1]?.attrs?.src).toBe('');
    expect(images[1]?.attrs?.alt).toBe('SVG Img');
  });

  it('#69 R4: HTML import, guarded autosave, and session hydration agree on depth <= 64 round-trip', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    localStorage.setItem(KEEP_SETTING_KEY, 'on');

    const buildNestedListHtml = (levels: number) =>
      `${'<ul><li>Item '.repeat(levels)}Leaf ${levels}${'</li></ul>'.repeat(levels)}`;

    editor = new Editor({
      extensions: [StarterKit, ImageBlock],
      content: '<p>Original doc</p>',
    });

    const setStatusMessage = vi.fn();
    let capturedIO: DocumentIO | null = null;
    const noop = () => {};

    const Harness: React.FC = () => {
      capturedIO = useDocumentIO({
        editor: editor as never,
        title: 'Base',
        comments: [],
        pageSetup: DEFAULT_PAGE_SETUP,
        author: 'Tester',
        tracking: false,
        cleanExport: false,
        setTitle: noop,
        setComments: noop,
        setPageSetup: noop,
        setTracking: noop,
        setAuthor: noop,
        setPendingDraft: noop,
        setActiveCommentId: noop,
        setDocSnapshot: noop,
        setActiveModal: noop,
        setStatusMessage,
      });
      return null;
    };

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(React.createElement(I18nProvider, null, React.createElement(Harness)));
    });

    const map = new Map<string, unknown>();
    const backend: AsyncKeyValueBackend = {
      name: 'memory',
      async get(key) {
        return map.get(key) as never;
      },
      async set(key, value) {
        map.set(key, value);
      },
    };
    const docStore = guardSessionDocStore(
      createLocalSessionStore<unknown>({
        key: 'openwrite.document.v1',
        fallback: { type: 'doc', content: [{ type: 'paragraph' }] },
        backend,
      }),
    );

    // 31 nested list levels -> ProseMirror depth 64: accepted at HTML import, saved, and re-hydrated.
    const validHtml = buildNestedListHtml(31);
    expect(parseHtmlSessionDocument(editor.schema, validHtml)).not.toBeNull();
    const validFile = new File([validHtml], 'valid31.html', { type: 'text/html' });
    await act(async () => {
      await capturedIO!.handleImportFile(validFile);
    });
    expect(editor.getText()).toContain('Leaf 31');
    const validJson = editor.getJSON() as TipTapNode;
    const saveValid = await docStore.save(validJson);
    expect(saveValid.ok).toBe(true);
    const reloadedValid = await docStore.load();
    expect(applySessionDocument(editor, reloadedValid.value)).toBe('applied');
    expect(editor.getText()).toContain('Leaf 31');

    // 33 nested list levels -> ProseMirror depth 68 > 64: rejected at HTML import with visible error,
    // preserving existing editor content and stored session; guarded docStore.save also rejects it.
    const deepHtml = buildNestedListHtml(33);
    expect(parseHtmlSessionDocument(editor.schema, deepHtml)).toBeNull();
    setStatusMessage.mockClear();
    const deepFile = new File([deepHtml], 'deep33.html', { type: 'text/html' });
    await act(async () => {
      await capturedIO!.handleImportFile(deepFile);
    });
    expect(editor.getText()).toContain('Leaf 31');
    expect(editor.getText()).not.toContain('Leaf 33');
    expect(String(setStatusMessage.mock.calls[0]?.[0] ?? '').toLowerCase()).toContain('depth');

    // Even if constructed directly as JSON, guarded docStore.save rejects depth > 64 without clobbering.
    let deepNode: TipTapNode = { type: 'paragraph', content: [{ type: 'text', text: 'Too deep' }] };
    for (let i = 0; i < 33; i += 1) {
      deepNode = { type: 'bulletList', content: [{ type: 'listItem', content: [deepNode] }] };
    }
    const saveDeep = await docStore.save({ type: 'doc', content: [deepNode] });
    expect(saveDeep.ok).toBe(false);
    expect(saveDeep.error).toBeInstanceOf(SidecarDepthError);
    const stillValid = await docStore.load();
    expect(applySessionDocument(editor, stillValid.value)).toBe('applied');
    expect(editor.getText()).toContain('Leaf 31');
  });
});
