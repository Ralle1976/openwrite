// @vitest-environment happy-dom
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSchema } from '@tiptap/core';
import { DOMParser as PMDOMParser } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import TableRow from '@tiptap/extension-table-row';
import { CompareDocsModal } from '../src/components/CompareDocsModal';
import { parseDocToParagraphs } from '../src/core/docCompare';
import { MAX_IMPORT_BYTES, readImportedFile } from '../src/core/documentImport';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { importMarkdownDocument, jsonToMarkdown } from '../src/core/markdown';
import { readFrontMatter } from '../src/core/markdownEscape';
import { importOdtBuffer } from '../src/core/odtCodec';
import { ImageBlock } from '../src/extensions/imageBlock';
import { HeadingWithSpacing, ParagraphWithSpacing } from '../src/extensions/paragraphSpacing';
import { ResizableTable } from '../src/extensions/resizableTable';
import { TableCell, TableHeader } from '../src/extensions/tableCell';
import { TableColumnShares } from '../src/extensions/tableColumnWidths';
import { I18nProvider, LOCALE_STORAGE_KEY } from '../src/i18n/context';
import type { TipTapNode } from '../src/types/document';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ONE_PX_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const ONE_PX_PNG_DATA_URI = `data:image/png;base64,${ONE_PX_PNG_BASE64}`;

const fullSchema = getSchema([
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
]);

function parseHtmlToJson(html: string): TipTapNode {
  const dom = new DOMParser().parseFromString(html, 'text/html');
  return PMDOMParser.fromSchema(fullSchema).parse(dom.body).toJSON() as TipTapNode;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteLength + bytes.byteOffset) as ArrayBuffer;
}

describe('QA Batch #62-#67 regressions', () => {
  let host: HTMLDivElement | null = null;
  let root: Root | null = null;

  afterEach(async () => {
    vi.restoreAllMocks();
    if (root) {
      await act(() => root!.unmount());
      root = null;
    }
    host?.remove();
    host = null;
    localStorage.clear();
  });

  it('#62: recognizes YAML 1.2 front matter with unindented block-sequence lists in import and Document Compare without regressing leading thematic breaks', async () => {
    const obsidianMd = [
      '---',
      'title: Tagged Note',
      'tags:',
      '- alpha',
      '- beta',
      '---',
      '',
      'Body after YAML list.',
    ].join('\n');

    const parsedFm = readFrontMatter(obsidianMd);
    expect(parsedFm.frontmatterTitle).toBe('Tagged Note');
    expect(parsedFm.body.trim()).toBe('Body after YAML list.');

    const imported = importMarkdownDocument(obsidianMd, 'yaml-list.md');
    expect(imported.title).toBe('Tagged Note');
    expect(imported.html).toContain('<p>Body after YAML list.</p>');
    expect(imported.html).not.toContain('tags:');
    expect(imported.html).not.toContain('alpha');
    expect(imported.html).not.toContain('<hr');

    const fileOutcome = await readImportedFile(
      new File([obsidianMd], 'yaml-list.md', { type: 'text/markdown' }),
      () => true,
    );
    expect(fileOutcome.ok).toBe(true);
    if (fileOutcome.ok && fileOutcome.file.content.kind === 'html') {
      expect(fileOutcome.file.title).toBe('Tagged Note');
      expect(fileOutcome.file.content.html).toBe('<p>Body after YAML list.</p>');
    }

    // Document Compare also strips unindented-list YAML front matter
    const comparedParas = await parseDocToParagraphs(
      new File([obsidianMd], 'yaml-list.md', { type: 'text/markdown' }),
    );
    expect(comparedParas.map((p) => [p.nodeType, p.text])).toEqual([
      ['paragraph', 'Body after YAML list.'],
    ]);

    // Title following a zero-indented list and nested object items also parse cleanly
    const complexFmMd = [
      '---',
      'tags:',
      '- alpha',
      '- beta',
      'authors:',
      '- name: Lead',
      '  role: Editor',
      'title: Complex Front Matter',
      '---',
      '',
      'Clean body.',
    ].join('\n');
    const complexImported = importMarkdownDocument(complexFmMd, 'fallback.md');
    expect(complexImported.title).toBe('Complex Front Matter');
    expect(complexImported.html).toBe('<p>Clean body.</p>');

    // Non-regression (#8): leading thematic break followed by bullet list or inline-valued note + bullet is NOT front matter
    const leadingRuleBullets = ['---', '- First bullet', '- Second bullet', '---', '', 'After'].join('\n');
    expect(readFrontMatter(leadingRuleBullets).body).toBe(leadingRuleBullets);

    const inlineKeyThenBullet = ['---', 'Note: summary line', '- Bullet item', '---', '', 'After'].join('\n');
    expect(readFrontMatter(inlineKeyThenBullet).body).toBe(inlineKeyThenBullet);
  });

  it('#63: CompareDocsModal keeps #compare-file-input mounted for Change File, clears stale state on switch, and accepts drag-and-drop', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    const currentDoc: TipTapNode = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Shared paragraph.' }] }],
    };

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    await act(async () => {
      root!.render(
        React.createElement(
          I18nProvider,
          null,
          React.createElement(CompareDocsModal, {
            currentDoc,
            onClose: () => {},
          }),
        ),
      );
    });

    const dropzone = host.querySelector<HTMLElement>('.ow-compare-dropzone');
    expect(dropzone).not.toBeNull();

    // 1. Drag-over feedback + drop loads the dropped document
    const droppedMd = new File(['Shared paragraph.\n\nAdded via drop.'], 'dropped.md', {
      type: 'text/markdown',
    });

    await act(async () => {
      const dragOverEv = new Event('dragover', { bubbles: true, cancelable: true });
      dropzone!.dispatchEvent(dragOverEv);
    });
    expect(dropzone!.classList.contains('is-dragover')).toBe(true);

    await act(async () => {
      const dropEv = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(dropEv, 'dataTransfer', {
        value: { files: [droppedMd] },
      });
      dropzone!.dispatchEvent(dropEv);
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(host.textContent).toContain('dropped.md');
    expect(host.textContent).toContain('Added via drop.');

    // 2. #compare-file-input stays mounted after file load and Change File triggers .click() + value reset
    const fileInput = host.querySelector<HTMLInputElement>('#compare-file-input');
    expect(fileInput).not.toBeNull();
    const clickSpy = vi.spyOn(fileInput!, 'click');

    const buttons = Array.from(host.querySelectorAll('button'));
    const changeBtn = buttons.find((b) => b.textContent?.includes('Change File'));
    expect(changeBtn).toBeDefined();

    await act(async () => {
      changeBtn!.click();
    });
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(fileInput!.value).toBe('');

    // 3. Switching to a disguised binary file clears the previous diff and shows an error, while Change File remains live
    const disguisedPdf = new File(['%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n'], 'disguised.md');
    await act(async () => {
      Object.defineProperty(fileInput!, 'files', { value: [disguisedPdf], configurable: true });
      fileInput!.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(host.querySelector('.ow-compare-error')?.textContent).toBe('Unsupported file type');
    expect(host.querySelectorAll('.ow-diff-row')).toHaveLength(0);

    // Recover from the error via Change File without closing the modal
    const validRecovery = new File(['Shared paragraph.\n\nRecovered paragraph.'], 'recovered.md');
    await act(async () => {
      changeBtn!.click();
      Object.defineProperty(fileInput!, 'files', { value: [validRecovery], configurable: true });
      fileInput!.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 40));
    });
    expect(clickSpy).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.ow-compare-error')).toBeNull();
    expect(host.textContent).toContain('Recovered paragraph.');
  });

  it('#64: parseDocToParagraphs enforces MAX_IMPORT_BYTES, rejects disguised binaries, validates sidecars, and supports .owrite/.txt/.html', async () => {
    // 1. Oversized file rejected before reading bytes
    const oversized = new File(['tiny'], 'huge.md');
    const arrayBufSpy = vi.spyOn(oversized, 'arrayBuffer');
    Object.defineProperty(oversized, 'size', { value: MAX_IMPORT_BYTES + 1 });
    await expect(parseDocToParagraphs(oversized)).rejects.toThrow('File too large');
    expect(arrayBufSpy).not.toHaveBeenCalled();

    // 2. Disguised binary payloads rejected across .md, .markdown, .txt, .html, .json, .owrite
    const disguisedPayloads: File[] = [
      new File(['%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n'], 'disguised.md'),
      new File([Buffer.from(ONE_PX_PNG_BASE64, 'base64')], 'photo.markdown'),
      new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])], 'legacy.txt'),
      new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00])], 'archive.html'),
      new File(['%PDF-1.7\nbinary'], 'fake.json'),
      new File([new Uint8Array([0x7b, 0x00, 0x7d])], 'null-bytes.owrite'),
    ];
    for (const bad of disguisedPayloads) {
      await expect(parseDocToParagraphs(bad)).rejects.toThrow(
        'Unsupported file format for comparison',
      );
    }

    // 3. Invalid JSON or non-OpenWrite JSON rejected cleanly
    await expect(
      parseDocToParagraphs(new File(['{"name":"not-a-doc"}'], 'package.json')),
    ).rejects.toThrow('Invalid OpenWrite JSON');
    await expect(
      parseDocToParagraphs(new File(['{broken'], 'broken.owrite')),
    ).rejects.toThrow('Invalid OpenWrite JSON');

    // 4. Legitimate .owrite, .txt, and .html files compare cleanly
    const owriteParas = await parseDocToParagraphs(
      new File(
        [
          JSON.stringify({
            doc: {
              type: 'doc',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Sidecar body' }] }],
            },
          }),
        ],
        'draft.owrite',
      ),
    );
    expect(owriteParas.map((p) => p.text)).toEqual(['Sidecar body']);

    const txtParas = await parseDocToParagraphs(new File(['Plain note paragraph.'], 'notes.txt'));
    expect(txtParas.map((p) => p.text)).toEqual(['Plain note paragraph.']);

    const htmlParas = await parseDocToParagraphs(
      new File(['<!doctype html><html><body><h2>HTML Heading</h2><p>HTML Body</p></body></html>'], 'page.html'),
    );
    expect(htmlParas.map((p) => [p.nodeType, p.text])).toEqual([
      ['heading', 'HTML Heading'],
      ['paragraph', 'HTML Body'],
    ]);
  });

  it('#65: DOCX and Markdown exports preserve images, nested tables, and lists inside table cells', async () => {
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
            <text:p>Image cell</text:p>
            <text:p><draw:frame draw:name="CellImg" svg:width="40mm" svg:height="30mm"><draw:image xlink:href="Pictures/cell-img.png"/></draw:frame></text:p>
          </table:table-cell>
          <table:table-cell>
            <text:p>Nested table cell</text:p>
            <table:table table:name="InnerTable" table:is-sub-table="true">
              <table:table-row>
                <table:table-cell>
                  <text:p>InnerCellValue</text:p>
                </table:table-cell>
              </table:table-row>
            </table:table>
          </table:table-cell>
          <table:table-cell>
            <text:p>List cell</text:p>
            <text:list>
              <text:list-item><text:p>First item</text:p></text:list-item>
              <text:list-item><text:p>Second item</text:p></text:list-item>
            </text:list>
          </table:table-cell>
        </table:table-row>
      </table:table>
    </office:text>
  </office:body>
</office:document-content>`,
    );

    const odtBytes = await zip.generateAsync({ type: 'uint8array' });
    const importedOdt = await importOdtBuffer(toArrayBuffer(odtBytes), 'cell-parity.odt');
    const doc = parseHtmlToJson(importedOdt.html);

    // 1. DOCX export preserves cell image (word/media + w:drawing), nested w:tbl (with trailing w:p), and list numbering
    const docxBytes = await exportDocxBytes('Cell Parity', doc);
    const docxZip = await JSZip.loadAsync(docxBytes);
    const documentXml = (await docxZip.file('word/document.xml')?.async('string')) ?? '';
    const mediaEntries = Object.keys(docxZip.files).filter(
      (name) => name.startsWith('word/media/') && !docxZip.files[name]?.dir,
    );

    expect(mediaEntries.length).toBeGreaterThanOrEqual(1);
    expect(documentXml.match(/<w:tbl\b/g) ?? []).toHaveLength(2);
    expect(documentXml).toMatch(/<w:drawing\b|<pic:pic\b/);
    expect(documentXml).toContain('InnerCellValue');
    expect(documentXml).toContain('<w:numPr>');
    // ECMA-376 §17.4.66: nested <w:tbl> inside <w:tc> must be followed by a <w:p> before </w:tc>
    expect(documentXml).not.toMatch(/<\/w:tbl>\s*<\/w:tc>/);

    // Round-trip re-import from DOCX preserves cell image, nested table, and list items
    const reimportedDocx = await importDocxBuffer(toArrayBuffer(docxBytes));
    expect(reimportedDocx.html).toContain('data:image/png;base64,');
    expect(reimportedDocx.html).toContain('InnerCellValue');
    expect((reimportedDocx.html.match(/<table\b/gi) ?? []).length).toBe(2);
    expect(reimportedDocx.html).toContain('First item');
    expect(reimportedDocx.html).toContain('Second item');

    // 2. Markdown export emits inline ![CellImg](...) inside the pipe table cell and preserves nested table & list items
    const markdown = jsonToMarkdown(doc);
    expect(markdown).toContain(`![CellImg](${ONE_PX_PNG_DATA_URI})`);
    expect(markdown).toContain('InnerCellValue');
    expect(markdown).toContain('- First item<br>- Second item');
  });

  it('#66 & #67: phone landscape prevents topbar/statusbar overlaps and touchTargets.css enforces >=44x44px across modals and sidebars', () => {
    const phoneCss = fs.readFileSync(path.resolve('src/styles/phone.css'), 'utf8');
    const touchCss = fs.readFileSync(path.resolve('src/styles/touchTargets.css'), 'utf8');

    // #66: .ow-topbar-left clips overflow, .ow-title-input uses min-width: 0 inside .ow-title-field,
    // and .ow-canvas-scroll does not add --ow-statusbar-h to vertical padding
    expect(phoneCss).toMatch(/\.ow-topbar-left\s*\{[^}]*overflow:\s*hidden;/);
    expect(phoneCss).toMatch(/\.ow-title-input\s*\{[^}]*min-width:\s*0;/);
    expect(phoneCss).not.toMatch(/--ow-statusbar-h/);
    expect(phoneCss).toMatch(/\.ow-workbench\s*\{[^}]*overflow:\s*hidden;/);
    // Scoped to .ow-topbar so PageSetupModal segmented paper buttons keep their labels
    expect(phoneCss).toMatch(/\.ow-topbar\s+\.ow-segmented-btn\s*>\s*span/);

    // #67: modals (buttons, inputs, selects, checkboxes, help tabs) and sidebars (outline items, filter pills, rail controls)
    expect(touchCss).toMatch(/\.ow-modal\s+button:not\(\[hidden\]\)/);
    expect(touchCss).toMatch(/\.ow-modal\s+input\[type='checkbox'\][\s\S]*?width:\s*44px;[\s\S]*?height:\s*44px;/);
    expect(touchCss).toMatch(/\.ow-outline-item\s*\{[^}]*min-height:\s*44px;[^}]*min-width:\s*44px;/);
    expect(touchCss).toMatch(/\.ow-filter-pill\s*\{[^}]*min-height:\s*44px;[^}]*min-width:\s*44px;/);
    expect(touchCss).toMatch(/\.ow-comments-rail\s+button:not\(\[hidden\]\)/);
    expect(touchCss).toMatch(/\.ow-help-tab\s*\{[^}]*min-height:\s*44px;[^}]*min-width:\s*44px;/);
  });
});
