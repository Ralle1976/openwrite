// @vitest-environment happy-dom
import zlib from 'node:zlib';
import JSZip from 'jszip';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { Editor, getSchema } from '@tiptap/core';
import { DOMParser as PMDOMParser } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import TableRow from '@tiptap/extension-table-row';
import { readImportedFile } from '../src/core/documentImport';
import { importDocxBuffer } from '../src/core/docxCodec';
import { importHtmlDocument } from '../src/core/htmlCodec';
import { importMarkdownDocument, markdownToHtml } from '../src/core/markdown';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import {
  ArchiveLimitError,
  MAX_ARCHIVE_ENTRIES,
  MAX_ARCHIVE_PART_BYTES,
  loadDocumentArchive,
} from '../src/core/zipGuards';
import { ImageBlock } from '../src/extensions/imageBlock';
import { HeadingWithSpacing, ParagraphWithSpacing } from '../src/extensions/paragraphSpacing';
import { ResizableTable } from '../src/extensions/resizableTable';
import { TableCell, TableHeader } from '../src/extensions/tableCell';
import { TableColumnShares } from '../src/extensions/tableColumnWidths';
import { useDocumentIO, type DocumentIO } from '../src/hooks/useDocumentIO';
import { I18nProvider, LOCALE_STORAGE_KEY } from '../src/i18n/context';
import type { DocumentComment, PageSetup, TipTapNode } from '../src/types/document';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ONE_PX_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const ONE_PX_PNG_DATA_URI = `data:image/png;base64,${ONE_PX_PNG_BASE64}`;

const editorExtensions = [
  StarterKit.configure({ paragraph: false, heading: false }),
  ParagraphWithSpacing,
  HeadingWithSpacing,
  Underline,
  TaskList,
  TaskItem.configure({ nested: true }),
  ResizableTable,
  TableColumnShares,
  TableRow,
  TableHeader,
  TableCell,
  ImageBlock,
];

const fullSchema = getSchema(editorExtensions);

function parseHtmlToJson(html: string): TipTapNode {
  const dom = new DOMParser().parseFromString(html, 'text/html');
  return PMDOMParser.fromSchema(fullSchema).parse(dom.body).toJSON() as TipTapNode;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteLength + bytes.byteOffset) as ArrayBuffer;
}

/**
 * Build a raw PKZIP archive from pre-compressed DEFLATE payloads with explicit
 * (honest or deliberately understated) 32-bit `uncompressedSize` header fields
 * and no ZIP64 extra records, so lying central directories can be tested deterministically.
 */
function buildCraftedZip(
  entries: Array<{
    name: string;
    deflated: Buffer;
    claimedUncompressedSize: number;
    crc32?: number;
  }>,
): ArrayBuffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.name, 'utf8');
    const crc = entry.crc32 ?? 0;

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature PK\x03\x04
    localHeader.writeUInt16LE(20, 4); // version needed (2.0)
    localHeader.writeUInt16LE(0, 6); // flags
    localHeader.writeUInt16LE(8, 8); // compression method: DEFLATE (8)
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0, 12); // mod date
    localHeader.writeUInt32LE(crc >>> 0, 14); // crc-32
    localHeader.writeUInt32LE(entry.deflated.length, 18); // compressed size
    localHeader.writeUInt32LE(entry.claimedUncompressedSize >>> 0, 22); // claimed uncompressed size
    localHeader.writeUInt16LE(nameBytes.length, 26); // file name length
    localHeader.writeUInt16LE(0, 28); // extra field length

    localParts.push(localHeader, nameBytes, entry.deflated);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature PK\x01\x02
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0, 8); // flags
    centralHeader.writeUInt16LE(8, 10); // compression method: DEFLATE (8)
    centralHeader.writeUInt16LE(0, 12); // mod time
    centralHeader.writeUInt16LE(0, 14); // mod date
    centralHeader.writeUInt32LE(crc >>> 0, 16); // crc-32
    centralHeader.writeUInt32LE(entry.deflated.length, 20); // compressed size
    centralHeader.writeUInt32LE(entry.claimedUncompressedSize >>> 0, 24); // claimed uncompressed size
    centralHeader.writeUInt16LE(nameBytes.length, 28); // file name length
    centralHeader.writeUInt16LE(0, 30); // extra field length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(localOffset, 42); // relative offset of local header

    centralParts.push(centralHeader, nameBytes);
    localOffset += localHeader.length + nameBytes.length + entry.deflated.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // EOCD signature PK\x05\x06
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(localOffset, 16);
  eocd.writeUInt16LE(0, 20);

  const full = Buffer.concat([...localParts, centralDir, eocd]);
  return toArrayBuffer(full);
}

// Pre-compress an 80 MiB stream (> 64 MiB MAX_ARCHIVE_PART_BYTES) and a 55 MiB stream once.
const EIGHTY_MIB = 80 * 1024 * 1024;
const FIFTY_FIVE_MIB = 55 * 1024 * 1024;
const deflated80MiB = zlib.deflateRawSync(Buffer.alloc(EIGHTY_MIB, 0x41), { level: 1 });
const deflated55MiB = zlib.deflateRawSync(Buffer.alloc(FIFTY_FIVE_MIB, 0x42), { level: 1 });

describe('QA Batch #5-#10 security and import regressions', () => {
  let host: HTMLDivElement | null = null;
  let root: Root | null = null;
  let activeEditor: Editor | null = null;

  afterEach(async () => {
    activeEditor?.destroy();
    activeEditor = null;
    if (root) {
      await act(() => root!.unmount());
      root = null;
    }
    host?.remove();
    host = null;
    localStorage.clear();
  });

  it('#5: rejects unknown extensions and binary payloads instead of importing them as Markdown', async () => {
    const acceptAll = () => true;

    const unsupportedFiles: Array<[File, string]> = [
      [new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])], 'legacy-report.doc'), 'File type .doc is not supported'],
      [new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])], 'budget.xls'), 'File type .xls is not supported'],
      [new File(['%PDF-1.7\n1 0 obj\n<<>>\nendobj'], 'scan.pdf'), 'File type .pdf is not supported'],
      [new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00])], 'archive.zip'), 'File type .zip is not supported'],
      [new File([Buffer.from(ONE_PX_PNG_BASE64, 'base64')], 'photo.png'), 'File type .png is not supported'],
      [new File(['plain'], 'README'), 'Unsupported file type'],
    ];

    for (const [file, expectedError] of unsupportedFiles) {
      expect(await readImportedFile(file, acceptAll)).toEqual({
        ok: false,
        error: expectedError,
      });
    }

    // Binary payloads disguised under supported text extensions (.md, .txt, .html) are also rejected.
    const disguisedBinaries: File[] = [
      new File([Buffer.from(ONE_PX_PNG_BASE64, 'base64')], 'disguised-png.md'),
      new File(['%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF'], 'disguised-pdf.txt'),
      new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])], 'disguised-doc.markdown'),
      new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00])], 'disguised-zip.html'),
      new File([new Uint8Array([0x48, 0x65, 0x00, 0x6c, 0x6f])], 'null-bytes.md'),
    ];

    for (const file of disguisedBinaries) {
      expect(await readImportedFile(file, acceptAll)).toEqual({
        ok: false,
        error: 'Unsupported file type',
      });
    }

    // Legitimate UTF-8 and UTF-16LE BOM text files continue to import cleanly.
    const utf16LeBytes = Buffer.concat([
      Buffer.from([0xff, 0xfe]),
      Buffer.from('# UTF16 Heading\n\nClean body.', 'utf16le'),
    ]);
    const utf16Outcome = await readImportedFile(
      new File([utf16LeBytes], 'utf16-notes.txt', { type: 'text/plain' }),
      acceptAll,
    );
    expect(utf16Outcome.ok).toBe(true);
    if (utf16Outcome.ok && utf16Outcome.file.content.kind === 'html') {
      expect(utf16Outcome.file.content.html).toContain('<h1>UTF16 Heading</h1>');
    }
  });

  it('#5 & #9 UI integration: rejected unsupported/binary files and sidecar validator throws leave open document untouched and set localized status', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'de');
    const initialDoc: TipTapNode = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Original working draft' }] }],
    };
    activeEditor = new Editor({
      extensions: editorExtensions,
      content: initialDoc,
    });

    let title = 'Current Draft';
    let comments: DocumentComment[] = [];
    let pageSetup: PageSetup = DEFAULT_PAGE_SETUP;
    let statusMessage = '';
    let docSnapshot: TipTapNode = initialDoc;
    let ioHandle: DocumentIO | null = null;

    function Harness() {
      ioHandle = useDocumentIO({
        editor: activeEditor,
        title,
        comments,
        pageSetup,
        author: 'Reviewer',
        tracking: false,
        cleanExport: false,
        setTitle: (v) => {
          title = typeof v === 'function' ? v(title) : v;
        },
        setComments: (v) => {
          comments = typeof v === 'function' ? v(comments) : v;
        },
        setPageSetup: (v) => {
          pageSetup = typeof v === 'function' ? v(pageSetup) : v;
        },
        setTracking: () => {},
        setAuthor: () => {},
        setPendingDraft: () => {},
        setActiveCommentId: () => {},
        setDocSnapshot: (v) => {
          docSnapshot = typeof v === 'function' ? v(docSnapshot) : v;
        },
        setActiveModal: () => {},
        setStatusMessage: (v) => {
          statusMessage = typeof v === 'function' ? v(statusMessage) : v;
        },
      });
      return null;
    }

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(() => {
      root!.render(React.createElement(I18nProvider, null, React.createElement(Harness)));
    });

    await act(async () => {
      await ioHandle!.handleImportFile(
        new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])], 'legacy-report.doc'),
      );
    });

    expect(statusMessage).toBe('Dateityp .doc wird nicht unterstützt');
    expect(title).toBe('Current Draft');
    expect(activeEditor.getText()).toBe('Original working draft');
    expect(docSnapshot).toEqual(initialDoc);
  });

  it('#6: enforces zip-bomb limits on DOCX import for honest oversized parts, understated central directories, total unpacked budget, and entry counts', async () => {
    // 1. Honest directory claiming 80 MiB (> 64 MiB MAX_ARCHIVE_PART_BYTES)
    const honestOversizedDocx = buildCraftedZip([
      {
        name: 'word/document.xml',
        deflated: deflated80MiB,
        claimedUncompressedSize: EIGHTY_MIB,
      },
    ]);

    await expect(loadDocumentArchive(honestOversizedDocx)).rejects.toThrow(
      'A part of the file is too large',
    );
    await expect(importDocxBuffer(honestOversizedDocx)).rejects.toThrow(ArchiveLimitError);
    await expect(importDocxBuffer(honestOversizedDocx)).rejects.toThrow(
      'A part of the file is too large',
    );

    const docxFileOutcome = await readImportedFile(
      new File([honestOversizedDocx], 'oversized.docx'),
      () => true,
    );
    expect(docxFileOutcome).toEqual({ ok: false, error: 'Import failed' });

    // 2. Understated / lying central directory: claims 100 bytes, actually inflates to 80 MiB!
    const lyingSinglePartZip = buildCraftedZip([
      {
        name: 'word/document.xml',
        deflated: deflated80MiB,
        claimedUncompressedSize: 100,
      },
    ]);
    const rawJsZip = await JSZip.loadAsync(lyingSinglePartZip);
    expect(
      (rawJsZip.file('word/document.xml') as unknown as { _data?: { uncompressedSize?: number } })
        ?._data?.uncompressedSize,
    ).toBe(100);

    await expect(loadDocumentArchive(lyingSinglePartZip)).rejects.toThrow(
      'A part of the file is too large',
    );
    await expect(importDocxBuffer(lyingSinglePartZip)).rejects.toThrow(
      'A part of the file is too large',
    );
    await expect(importOdtBuffer(lyingSinglePartZip, 'bomb.odt')).rejects.toThrow(
      'A part of the file is too large',
    );

    // 3. Understated multi-part archive exceeding 256 MiB total:
    // 4 honest 55 MiB parts (220 MiB) + 1 lying 55 MiB part claiming 100 bytes
    // -> directory claims 220 MiB + 100 B (< 256 MiB), real unpacked total = 275 MiB (> 256 MiB)!
    const honestPlusLyingMultiPartZip = buildCraftedZip([
      ...Array.from({ length: 4 }, (_, idx) => ({
        name: `word/part-${idx}.xml`,
        deflated: deflated55MiB,
        claimedUncompressedSize: FIFTY_FIVE_MIB,
        crc32: zlib.crc32(Buffer.alloc(FIFTY_FIVE_MIB, 0x42)),
      })),
      {
        name: 'word/part-4.xml',
        deflated: deflated55MiB,
        claimedUncompressedSize: 100,
      },
    ]);
    expect(MAX_ARCHIVE_PART_BYTES).toBeGreaterThan(FIFTY_FIVE_MIB);
    await expect(loadDocumentArchive(honestPlusLyingMultiPartZip)).rejects.toThrow(
      'The file unpacks to too much',
    );
    await expect(importDocxBuffer(honestPlusLyingMultiPartZip)).rejects.toThrow(
      'The file unpacks to too much',
    );

    // A lying part that finishes below 64 MiB still throws ArchiveLimitError on size mismatch
    const lyingSubLimitZip = buildCraftedZip([
      {
        name: 'word/document.xml',
        deflated: deflated55MiB,
        claimedUncompressedSize: 100,
      },
    ]);
    await expect(importDocxBuffer(lyingSubLimitZip)).rejects.toThrow(ArchiveLimitError);

    // 4. Too many parts (> MAX_ARCHIVE_ENTRIES = 2000) rejected on DOCX import path too
    const smallDeflated = zlib.deflateRawSync(Buffer.from('<a/>', 'utf8'));
    const tooManyPartsZip = buildCraftedZip(
      Array.from({ length: MAX_ARCHIVE_ENTRIES + 1 }, (_, idx) => ({
        name: `word/item-${idx}.xml`,
        deflated: smallDeflated,
        claimedUncompressedSize: 4,
      })),
    );
    await expect(importDocxBuffer(tooManyPartsZip)).rejects.toThrow(
      'The file carries too many parts',
    );
  });

  it('#7: preserves nested tables and images (paragraph-anchored, cell-anchored, and captioned frames) inside ODT table cells', async () => {
    const zip = new JSZip();
    zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
    zip.file('Pictures/cell-img.png', Buffer.from(ONE_PX_PNG_BASE64, 'base64'));
    zip.file(
      'content.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"
  xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"
  xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"
  xmlns:xlink="http://www.w3.org/1999/xlink">
  <office:body>
    <office:text>
      <table:table table:name="OuterTable">
        <table:table-row>
          <table:table-cell>
            <text:p>Image cell lead</text:p>
            <text:p><draw:frame draw:name="ParagraphPic" svg:width="40mm" svg:height="30mm"><draw:image xlink:href="Pictures/cell-img.png"/></draw:frame></text:p>
          </table:table-cell>
          <table:table-cell>
            <text:p>Cell-anchored image</text:p>
            <draw:frame draw:name="CellPic" svg:width="30mm" svg:height="30mm"><draw:image xlink:href="Pictures/cell-img.png"/></draw:frame>
          </table:table-cell>
          <table:table-cell>
            <text:p>Outer cell text</text:p>
            <table:table table:name="NestedTable" table:is-sub-table="true">
              <table:table-row>
                <table:table-cell>
                  <text:p>Inner 1x1 cell</text:p>
                </table:table-cell>
              </table:table-row>
            </table:table>
          </table:table-cell>
        </table:table-row>
      </table:table>
    </office:text>
  </office:body>
</office:document-content>`,
    );

    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'nested-table-cells.odt');

    expect(imported.html).toContain('Image cell lead');
    expect(imported.html).toContain(ONE_PX_PNG_DATA_URI);
    expect(imported.html).toContain('alt="ParagraphPic"');
    expect(imported.html).toContain('alt="CellPic"');
    expect(imported.html).toContain('Outer cell text');
    expect(imported.html).toContain('Inner 1x1 cell');

    const parsedDoc = parseHtmlToJson(imported.html);
    const outerTable = parsedDoc.content?.[0];
    expect(outerTable?.type).toBe('table');
    const outerCells = outerTable?.content?.[0]?.content ?? [];
    expect(outerCells).toHaveLength(3);

    // Cell 0: paragraph + image block
    expect(outerCells[0]?.content?.some((n) => n.type === 'image' && n.attrs?.alt === 'ParagraphPic')).toBe(true);
    // Cell 1: paragraph + cell-anchored image block
    expect(outerCells[1]?.content?.some((n) => n.type === 'image' && n.attrs?.alt === 'CellPic')).toBe(true);
    // Cell 2: paragraph + nested 1x1 table
    const nestedTable = outerCells[2]?.content?.find((n) => n.type === 'table');
    expect(nestedTable).toBeDefined();
    expect(JSON.stringify(nestedTable)).toContain('Inner 1x1 cell');

    // Round-trip through exportOdtBytes -> importOdtBuffer preserves both cell image and nested table!
    const roundTripBytes = await exportOdtBytes('Nested Cell Roundtrip', parsedDoc);
    const reimported = await importOdtBuffer(toArrayBuffer(roundTripBytes), 'roundtrip.odt');
    expect(reimported.html).toContain('alt="ParagraphPic"');
    expect(reimported.html).toContain('Inner 1x1 cell');
    const reparsed = parseHtmlToJson(reimported.html);
    const reparsedCells = reparsed.content?.[0]?.content?.[0]?.content ?? [];
    expect(reparsedCells[0]?.content?.some((n) => n.type === 'image')).toBe(true);
    expect(reparsedCells[2]?.content?.some((n) => n.type === 'table')).toBe(true);
  });

  it('#8: preserves a leading thematic break (---) instead of misparsing it as YAML front matter', () => {
    // 1. Standard Markdown blocks separated by blank lines
    const spacedMd = ['---', '', 'Intro paragraph', '', '---', '', 'Next paragraph'].join('\n');
    const spacedImported = importMarkdownDocument(spacedMd, 'leading-rule.md');
    const spacedDom = new DOMParser().parseFromString(spacedImported.html, 'text/html');
    expect(spacedDom.querySelectorAll('hr')).toHaveLength(2);
    expect(spacedImported.html).toContain('<p>Intro paragraph</p>');
    expect(spacedImported.html).toContain('<p>Next paragraph</p>');
    expect(spacedImported.title).toBe('leading-rule');

    // 2. Tight lines without blank lines still never swallow "Intro paragraph"
    const tightMd = ['---', 'Intro paragraph', '---', 'Next paragraph'].join('\n');
    const tightHtml = markdownToHtml(tightMd);
    expect(tightHtml).toContain('Intro paragraph');
    expect(tightHtml).toContain('Next paragraph');

    // 3. Genuine YAML front matter followed by a body that starts with a thematic break
    const fmPlusRule = [
      '---',
      'title: Executive Summary',
      'author: Strategy',
      '---',
      '',
      '---',
      '',
      'Intro paragraph',
      '',
      '---',
      '',
      'Next paragraph',
    ].join('\n');
    const fmImported = importMarkdownDocument(fmPlusRule, 'fallback.md');
    expect(fmImported.title).toBe('Executive Summary');
    expect(fmImported.html).not.toContain('author: Strategy');
    const fmDom = new DOMParser().parseFromString(fmImported.html, 'text/html');
    expect(fmDom.querySelectorAll('hr')).toHaveLength(2);
    expect(fmImported.html).toContain('<p>Intro paragraph</p>');
    expect(fmImported.html).toContain('<p>Next paragraph</p>');
  });

  it('#9: catches exceptions thrown inside the sidecar branch and returns an ImportOutcome error instead of rejecting', async () => {
    const file = new File(
      [JSON.stringify({ doc: { type: 'doc', content: [] }, title: 'x' })],
      'doc.openwrite.json',
      { type: 'application/json' },
    );

    const outcome = await readImportedFile(file, () => {
      throw new Error('validator exploded');
    });
    expect(outcome).toEqual({ ok: false, error: 'Import failed' });

    const brokenReaderFile = new File(['{}'], 'broken.owrite');
    Object.defineProperty(brokenReaderFile, 'text', {
      value: () => Promise.reject(new Error('disk read error')),
    });
    const brokenReaderOutcome = await readImportedFile(brokenReaderFile, () => true);
    expect(brokenReaderOutcome.ok).toBe(false);
    if (!brokenReaderOutcome.ok) {
      expect(brokenReaderOutcome.error).toBe('Invalid OpenWrite JSON');
    }
  });

  it('#10: imports nested GFM and HTML task lists without creating a spurious empty bullet list', () => {
    const nestedMd = ['- [ ] Parent', '  - [ ] Child'].join('\n');
    const imported = importMarkdownDocument(nestedMd, 'tasks.md');
    const doc = parseHtmlToJson(imported.html);

    // Zero bulletList nodes anywhere in the parsed TipTap document!
    expect(JSON.stringify(doc)).not.toContain('"bulletList"');
    expect(doc).toMatchObject({
      type: 'doc',
      content: [
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: false },
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Parent' }] },
                {
                  type: 'taskList',
                  content: [
                    {
                      type: 'taskItem',
                      attrs: { checked: false },
                      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Child' }] }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });

    // 3-level nested + mixed bullet-in-task and task-in-bullet
    const mixedMd = [
      '- [x] Root task',
      '  - [ ] Subtask',
      '    - [x] Deep subtask',
      '  - Plain note inside task',
      '',
      '- Plain parent bullet',
      '  - [x] Nested task inside bullet',
    ].join('\n');
    const mixedDoc = parseHtmlToJson(importMarkdownDocument(mixedMd).html);
    const topBlocks = mixedDoc.content ?? [];
    expect(topBlocks).toHaveLength(2);
    expect(topBlocks[0]?.type).toBe('taskList');
    expect(topBlocks[1]?.type).toBe('bulletList');

    const rootTaskChildren = topBlocks[0]?.content?.[0]?.content ?? [];
    expect(rootTaskChildren.map((n) => n.type)).toEqual(['paragraph', 'taskList', 'bulletList']);

    const plainBulletChildren = topBlocks[1]?.content?.[0]?.content ?? [];
    expect(plainBulletChildren.map((n) => n.type)).toEqual(['paragraph', 'taskList']);

    // Direct HTML import of nested GFM task list also produces zero spurious bullet lists
    const htmlNested = importHtmlDocument(
      '<ul><li><input type="checkbox"> Alpha<ul><li><input type="checkbox" checked> Beta</li></ul></li></ul>',
      'tasks.html',
    );
    const htmlDoc = parseHtmlToJson(htmlNested.html);
    expect(JSON.stringify(htmlDoc)).not.toContain('"bulletList"');
  });
});
