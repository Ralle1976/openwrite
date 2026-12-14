import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import Underline from '@tiptap/extension-underline';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import Link from '@tiptap/extension-link';
import { CommentMark } from '../src/extensions/commentMark';
import { ImageBlock } from '../src/extensions/imageBlock';
import { PageBreak } from '../src/extensions/pageBreak';
import { HeadingWithLayout, ParagraphWithLayout } from '../src/extensions/paragraphLayout';
import { SearchHighlight } from '../src/extensions/searchHighlight';
import { TextStyle } from '../src/extensions/textStyle';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { applyDocxPageBreaks } from '../src/core/docxPageBreaks';
import type { DocxParagraphTypography } from '../src/core/docxTypography';
import { importHtmlDocument, jsonToStandaloneHtml } from '../src/core/htmlCodec';
import { serializeBlockHtml } from '../src/core/htmlSerializer';
import { jsonToMarkdown } from '../src/core/markdown';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { paginateHtmlBlocks } from '../src/core/pagination';
import {
  hasPageBreakMarker,
  isPageBreakBlock,
  PAGE_BREAK_HTML,
} from '../src/core/pageBreakMarker';
import type { TipTapNode } from '../src/types/document';

const paragraph = (text: string): TipTapNode => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});

const pageBreak = (): TipTapNode => ({ type: 'pageBreak' });

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function docxParagraph(
  text: string,
  flags: Partial<Pick<DocxParagraphTypography, 'pageBreakBefore' | 'pageBreakAfter'>> = {},
): DocxParagraphTypography {
  return {
    text,
    blockCss: '',
    runs: [],
    styleId: '',
    outlineLevel: null,
    pageBreakBefore: flags.pageBreakBefore ?? false,
    pageBreakAfter: flags.pageBreakAfter ?? false,
  };
}

describe('Page-break marker contract', () => {
  it('recognises only a block that consists of the marker', () => {
    expect(isPageBreakBlock(PAGE_BREAK_HTML)).toBe(true);
    expect(isPageBreakBlock(`  ${PAGE_BREAK_HTML}  `)).toBe(true);
    expect(isPageBreakBlock('<div style="page-break-after: always"></div>')).toBe(true);
    expect(isPageBreakBlock('<div class="ow-page-break">Text</div>')).toBe(false);
    expect(isPageBreakBlock('<div class="ow-page-break-wrapper"></div>')).toBe(false);
    expect(isPageBreakBlock('<p>Page break</p>')).toBe(false);
    expect(hasPageBreakMarker('<div data-page-break="true">')).toBe(true);
    expect(hasPageBreakMarker('<div data-page-break="false">')).toBe(false);
  });
});

describe('Manual page breaks in the paginated preview (AT-E17)', () => {
  it('starts a new page at the break and keeps the marker out of the page content', () => {
    const pages = paginateHtmlBlocks(
      ['<p>Alpha</p>', PAGE_BREAK_HTML, '<p>Beta</p>'],
      'A4',
    );

    expect(pages).toHaveLength(2);
    expect(pages[0].htmlBlocks).toEqual(['<p>Alpha</p>']);
    expect(pages[1].htmlBlocks).toEqual(['<p>Beta</p>']);
    expect(pages.flatMap((page) => page.htmlBlocks).join('')).not.toContain('ow-page-break');
  });

  it('ignores a leading break and does not add a blank page behind a trailing one', () => {
    expect(paginateHtmlBlocks([PAGE_BREAK_HTML, '<p>Alpha</p>'], 'A4')).toHaveLength(1);
    expect(paginateHtmlBlocks(['<p>Alpha</p>', PAGE_BREAK_HTML], 'A4')).toHaveLength(1);
    expect(
      paginateHtmlBlocks([PAGE_BREAK_HTML, PAGE_BREAK_HTML, '<p>Alpha</p>'], 'A4'),
    ).toHaveLength(1);
  });

  it('keeps the automatic pagination without a manual break', () => {
    const longParagraph = `<p>${'OpenWrite pagination sentence. '.repeat(12)}</p>`;
    const blocks = Array.from({ length: 18 }, () => longParagraph);
    const automatic = paginateHtmlBlocks(blocks, 'A4');
    expect(automatic.length).toBeGreaterThan(1);
    expect(automatic.flatMap((page) => page.htmlBlocks)).toEqual(blocks);
  });
});

describe('Manual page breaks in HTML (AT-F13)', () => {
  it('exports the marker and restores it on import', () => {
    expect(serializeBlockHtml(pageBreak())).toBe(PAGE_BREAK_HTML);

    const doc: TipTapNode = {
      type: 'doc',
      content: [paragraph('Alpha'), pageBreak(), paragraph('Beta')],
    };
    const html = jsonToStandaloneHtml('Break', doc);
    expect(html).toContain(PAGE_BREAK_HTML);

    const { html: imported } = importHtmlDocument(html);
    expect(imported).toContain(PAGE_BREAK_HTML);
    expect(isPageBreakBlock(PAGE_BREAK_HTML)).toBe(true);
  });
});

describe('Manual page breaks in DOCX (AT-F13)', () => {
  it('writes a page-break run and restores the break between the paragraphs', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [paragraph('Alpha paragraph'), pageBreak(), paragraph('Beta paragraph')],
    };
    const bytes = await exportDocxBytes('Breaks', doc);

    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const documentXml = await zip.file('word/document.xml')!.async('string');
    expect(documentXml).toContain('<w:br w:type="page"/>');

    const { html } = await importDocxBuffer(toArrayBuffer(bytes));
    const marker = html.indexOf(PAGE_BREAK_HTML);
    expect(marker).toBeGreaterThan(html.indexOf('Alpha paragraph'));
    expect(marker).toBeLessThan(html.indexOf('Beta paragraph'));
  });

  it('places a break that follows a paragraph in front of the next block', () => {
    const html = applyDocxPageBreaks('<p>Alpha</p><p>Beta</p><p>Gamma</p>', [
      docxParagraph('Alpha', { pageBreakAfter: true }),
      docxParagraph('', { pageBreakBefore: true }),
      docxParagraph('Beta'),
      docxParagraph('Gamma'),
    ]);

    expect(html).toBe(`<p>Alpha</p>${PAGE_BREAK_HTML}<p>Beta</p><p>Gamma</p>`);
  });

  it('drops a break it cannot match instead of guessing', () => {
    const html = '<p>Something else entirely</p>';
    const withBreak = applyDocxPageBreaks(html, [
      docxParagraph('', { pageBreakBefore: true }),
      docxParagraph('Alpha'),
    ]);
    expect(withBreak).toBe(html);
  });
});

describe('Manual page breaks in ODT (AT-F13)', () => {
  it('writes a break-before paragraph style and restores the break', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [paragraph('Alpha paragraph'), pageBreak(), paragraph('Beta paragraph')],
    };
    const bytes = await exportOdtBytes('Breaks', doc);

    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const stylesXml = await zip.file('styles.xml')!.async('string');
    const contentXml = await zip.file('content.xml')!.async('string');
    expect(stylesXml).toContain('fo:break-before="page"');
    expect(contentXml).toContain('text:style-name="P_page_break"');

    const { html } = await importOdtBuffer(toArrayBuffer(bytes));
    const marker = html.indexOf(PAGE_BREAK_HTML);
    expect(marker).toBeGreaterThan(html.indexOf('Alpha paragraph'));
    expect(marker).toBeLessThan(html.indexOf('Beta paragraph'));
  });
});

describe('Manual page breaks in Markdown', () => {
  it('drops the break because Markdown has no page concept', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [paragraph('Alpha'), pageBreak(), paragraph('Beta')],
    };
    const markdown = jsonToMarkdown(doc);
    expect(markdown).toContain('Alpha');
    expect(markdown).toContain('Beta');
    expect(markdown).not.toContain('page-break');
  });
});

describe('Manual page breaks inside lists and quotes are hoisted to the document level', () => {
  // Mirrors the extension list the editor builds in useDocumentEditor.
  const editorExtensions = [
    StarterKit.configure({ paragraph: false, heading: false }),
    ParagraphWithLayout,
    HeadingWithLayout,
    Underline,
    TaskList,
    TaskItem.configure({ nested: true }),
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    Link.configure({ openOnClick: false }),
    CommentMark,
    ImageBlock,
    PageBreak,
    SearchHighlight,
    TextStyle,
  ];

  type CaretFinder = (doc: ProseMirrorNode) => number;
  type RawCommand = (props: {
    state: EditorState;
    dispatch: (tr: Transaction) => void;
  }) => boolean;

  const run = (json: TipTapNode, caret: CaretFinder) => {
    const schema = getSchema(editorExtensions);
    const doc = schema.nodeFromJSON(json);
    const state = EditorState.create({
      schema,
      doc,
      selection: TextSelection.create(doc, caret(doc)),
    });
    let applied = state;
    let dispatches = 0;
    const command: RawCommand = (
      PageBreak as unknown as {
        config: { addCommands: () => { setPageBreak: () => RawCommand } };
      }
    ).config.addCommands().setPageBreak();
    const ok = command({
      state,
      dispatch: (tr) => {
        dispatches += 1;
        applied = state.apply(tr);
      },
    });
    let breaks = 0;
    applied.doc.descendants((node) => {
      if (node.type.name === 'pageBreak') breaks += 1;
    });
    return { ok, applied, breaks, dispatches };
  };

  const shape = (doc: ProseMirrorNode): string =>
    doc.content.content
      .map((n) =>
        n.type.name === 'pageBreak' ? 'BREAK' : `${n.type.name}[${n.textContent || '-'}]`,
      )
      .join(' ');

  const docJson = (...blocks: TipTapNode[]): TipTapNode => ({ type: 'doc', content: blocks });
  const item = (text: string, checked?: boolean): TipTapNode => {
    const para: TipTapNode = text
      ? paragraph(text)
      : { type: 'paragraph' };
    return checked === undefined
      ? { type: 'listItem', content: [para] }
      : { type: 'taskItem', attrs: { checked }, content: [para] };
  };

  const textCaret = (text: string, offset: number): CaretFinder => (doc) => {
    let found: number | null = null;
    doc.descendants((node, pos) => {
      if (found === null && node.isText && node.textContent.startsWith(text)) {
        found = pos + offset;
      }
    });
    if (found === null) throw new Error(`text node not found: ${text}`);
    return found;
  };
  const emptyParagraphCaret: CaretFinder = (doc) => {
    let found: number | null = null;
    doc.descendants((node, pos) => {
      if (found === null && node.type.name === 'paragraph' && node.content.size === 0) {
        found = pos + 1;
      }
    });
    if (found === null) throw new Error('no empty paragraph');
    return found;
  };

  it('splits a list item mid-text into two lists with one break between them', () => {
    const json = docJson(
      { type: 'bulletList', content: [item('AlphaBeta')] },
      paragraph('Tail'),
    );
    const r = run(json, textCaret('AlphaBeta', 5));
    expect(r.ok).toBe(true);
    expect(r.breaks).toBe(1);
    expect(r.dispatches).toBe(1);
    expect(shape(r.applied.doc)).toBe('bulletList[Alpha] BREAK bulletList[Beta] paragraph[Tail]');
  });

  it('slides the break in front of the list when the caret opens the chain', () => {
    const json = docJson(paragraph('Head'), { type: 'bulletList', content: [item('AlphaBeta')] });
    const r = run(json, textCaret('AlphaBeta', 0));
    expect(r.ok).toBe(true);
    expect(r.breaks).toBe(1);
    expect(shape(r.applied.doc)).toBe('paragraph[Head] BREAK bulletList[AlphaBeta]');
  });

  it('slides the break behind the list when the caret closes the chain', () => {
    const json = docJson(
      { type: 'bulletList', content: [item('AlphaBeta')] },
      paragraph('Tail'),
    );
    const r = run(json, textCaret('AlphaBeta', 9));
    expect(r.ok).toBe(true);
    expect(r.breaks).toBe(1);
    expect(shape(r.applied.doc)).toBe('bulletList[AlphaBeta] BREAK paragraph[Tail]');
  });

  it('splits at the item boundary when the caret starts a follow-up item', () => {
    const json = docJson({
      type: 'bulletList',
      content: [item('First'), item('Second')],
    });
    const r = run(json, textCaret('Second', 0));
    expect(r.ok).toBe(true);
    expect(r.breaks).toBe(1);
    expect(shape(r.applied.doc)).toBe('bulletList[First] BREAK bulletList[Second]');
  });

  it('splits at the item boundary when the caret ends a followed-up item', () => {
    const json = docJson({
      type: 'bulletList',
      content: [item('First'), item('Second')],
    });
    const r = run(json, textCaret('First', 5));
    expect(r.ok).toBe(true);
    expect(r.breaks).toBe(1);
    expect(shape(r.applied.doc)).toBe('bulletList[First] BREAK bulletList[Second]');
  });

  it('keeps an empty item on the far side of the break', () => {
    const json = docJson({
      type: 'bulletList',
      content: [item('First'), item(''), item('Last')],
    });
    const r = run(json, emptyParagraphCaret);
    expect(r.ok).toBe(true);
    expect(r.breaks).toBe(1);
    expect(shape(r.applied.doc)).toBe('bulletList[First] BREAK bulletList[Last]');
    // The caret's own (empty) item stays with 'Last' on the far side; shape()
    // cannot render it, so count the children explicitly.
    const farList = r.applied.doc.content.content[2];
    expect(farList.type.name).toBe('bulletList');
    expect(farList.childCount).toBe(2);
  });

  it('splits a quote mid-text into two quotes with one break between them', () => {
    const json = docJson(
      { type: 'blockquote', content: [paragraph('AlphaBeta')] },
      paragraph('Tail'),
    );
    const r = run(json, textCaret('AlphaBeta', 5));
    expect(r.ok).toBe(true);
    expect(r.breaks).toBe(1);
    expect(shape(r.applied.doc)).toBe('blockquote[Alpha] BREAK blockquote[Beta] paragraph[Tail]');
  });

  it('keeps task item check state on both sides of the break', () => {
    const json = docJson({ type: 'taskList', content: [item('AlphaBeta', true)] });
    const r = run(json, textCaret('AlphaBeta', 5));
    expect(r.ok).toBe(true);
    expect(r.breaks).toBe(1);
    const [before, marker, after] = r.applied.doc.content.content;
    expect(marker.type.name).toBe('pageBreak');
    expect(before.firstChild?.attrs.checked).toBe(true);
    expect(after.firstChild?.attrs.checked).toBe(true);
  });

  it('keeps the break inside a table cell (tables cannot split)', () => {
    const json = docJson(
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [{ type: 'tableCell', content: [paragraph('AlphaBeta')] }],
          },
        ],
      },
      paragraph('Tail'),
    );
    const r = run(json, textCaret('AlphaBeta', 5));
    expect(r.ok).toBe(true);
    expect(r.breaks).toBe(1);
    expect(shape(r.applied.doc)).toBe('table[AlphaBeta] paragraph[Tail]');
    const cell = r.applied.doc.content.content[0].firstChild?.firstChild;
    expect(cell?.childCount).toBe(3);
    expect(cell?.content.content[1].type.name).toBe('pageBreak');
  });

  it('keeps the top-level paragraph cascade unchanged (depth 1)', () => {
    const json = docJson(paragraph('AlphaBeta'), paragraph('Tail'));
    const r = run(json, textCaret('AlphaBeta', 5));
    expect(r.ok).toBe(true);
    expect(r.breaks).toBe(1);
    expect(shape(r.applied.doc)).toBe('paragraph[Alpha] BREAK paragraph[Beta] paragraph[Tail]');
  });
});
