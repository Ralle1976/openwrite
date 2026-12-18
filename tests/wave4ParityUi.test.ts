// @vitest-environment happy-dom
import fs from 'node:fs';
import path from 'node:path';
import { Editor } from '@tiptap/core';
import Underline from '@tiptap/extension-underline';
import StarterKit from '@tiptap/starter-kit';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { computeDiff, diffToTrackedChanges, extractParagraphs } from '../src/core/docCompare';
import { exportDocxBytes } from '../src/core/docxCodec';
import { renderEquationPngDataUrl } from '../src/core/equationImage';
import { applyFormat, captureFormat, hasCapturedFormat } from '../src/core/formatPainter';
import { exportOdtBytes } from '../src/core/odtCodec';
import {
  pageBorderSurfaceStyle,
  pageColumnsBodyStyle,
  pageWatermarkData,
} from '../src/core/pageLayoutCss';
import { DEFAULT_PAGE_SETUP, normalizePageSetup } from '../src/core/pageSetup';
import { paginateHtmlBlocks, splitTopLevelHtmlBlocks } from '../src/core/pagination';
import { exportPdfBytes } from '../src/core/pdf/exportPdf';
import {
  FormattingMarks,
  getFormattingMarksState,
  isFormattingMarksEnabled,
  setFormattingMarksEnabled,
} from '../src/extensions/formattingMarks';
import { HeadingWithSpacing, ParagraphWithSpacing } from '../src/extensions/paragraphSpacing';
import { Subscript } from '../src/extensions/subscript';
import { Superscript } from '../src/extensions/superscript';
import { TextStyle } from '../src/extensions/textStyle';
import { Deletion, Insertion } from '../src/extensions/trackChanges';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import type { PageSetup, TipTapNode } from '../src/types/document';

function createTestEditor(content: TipTapNode): Editor {
  return new Editor({
    extensions: [
      StarterKit.configure({ paragraph: false, heading: false }),
      ParagraphWithSpacing,
      HeadingWithSpacing,
      TextStyle,
      Underline,
      Subscript,
      Superscript,
      Insertion,
      Deletion,
      FormattingMarks.configure({ enabled: false, showSpaces: true }),
    ],
    content,
  });
}

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSourceFiles(full));
    else if (/\.(ts|tsx|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('Wave W4 Word Pro full parity integration', () => {
  it('converts document comparison diffs into atomic insertion and deletion marks', () => {
    const editor = createTestEditor({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Shared lead paragraph.' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Removed legacy clause.' }] },
      ],
    });
    const oldParas = extractParagraphs(editor.getJSON() as TipTapNode);
    const nextDoc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Shared lead paragraph.' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Updated Pro clause.' }] },
      ],
    };
    const diff = computeDiff(oldParas, extractParagraphs(nextDoc));
    diffToTrackedChanges(diff, editor, 'Reviewer', '2026-12-18T12:00:00.000Z');

    const serialized = JSON.stringify(editor.getJSON());
    expect(serialized).toContain('"type":"deletion"');
    expect(serialized).toContain('Removed legacy clause.');
    expect(serialized).toContain('"type":"insertion"');
    expect(serialized).toContain('Updated Pro clause.');
    editor.destroy();
  });

  it('toggles FormattingMarks plugin state reactively and computes decorations', () => {
    const editor = createTestEditor({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello world' }] }],
    });
    expect(isFormattingMarksEnabled(editor.state)).toBe(false);
    expect(getFormattingMarksState(editor.state)?.find()).toHaveLength(0);

    setFormattingMarksEnabled(editor, true);
    expect(isFormattingMarksEnabled(editor.state)).toBe(true);
    expect((getFormattingMarksState(editor.state)?.find() ?? []).length).toBeGreaterThan(0);

    setFormattingMarksEnabled(editor, false);
    expect(isFormattingMarksEnabled(editor.state)).toBe(false);
    expect(getFormattingMarksState(editor.state)?.find()).toHaveLength(0);
    editor.destroy();
  });

  it('captures and paints character marks including subscript and paragraph spacing/indents', () => {
    const editor = createTestEditor({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { spaceBefore: 12, spaceAfter: 8, firstLineIndent: 10 },
          content: [{ type: 'text', text: 'Styled', marks: [{ type: 'bold' }, { type: 'subscript' }] }],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Target' }],
        },
      ],
    });
    editor.commands.setTextSelection({ from: 2, to: 5 });
    const captured = captureFormat(editor);
    expect(hasCapturedFormat(captured)).toBe(true);
    expect(captured?.marks).toContain('bold');
    expect(captured?.marks).toContain('subscript');
    expect(captured?.layout?.spaceBefore).toBe(12);
    expect(captured?.layout?.firstLineIndent).toBe(10);

    const p2Start = editor.state.doc.child(0).nodeSize + 1;
    editor.commands.setTextSelection({ from: p2Start, to: p2Start + 6 });
    expect(applyFormat(editor, captured!)).toBe(true);

    const second = editor.getJSON().content?.[1] as TipTapNode;
    expect(second.attrs?.spaceBefore).toBe(12);
    expect(second.attrs?.firstLineIndent).toBe(10);
    expect((second.content ?? []).some((n) => n.marks?.some((m) => m.type === 'subscript'))).toBe(true);
    editor.destroy();
  });

  it('rasterizes equations to valid PNG data URLs even without native SVG load', async () => {
    const png = await renderEquationPngDataUrl('<svg></svg>', 'E = mc^2', true);
    expect(png.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('paginates HTML blocks deterministically for GoTo navigation and renders layout CSS', () => {
    const html = Array.from({ length: 45 }, (_, i) => `<p>Paragraph ${i + 1} with deterministic weight.</p>`).join('');
    const blocks = splitTopLevelHtmlBlocks(html);
    const pages = paginateHtmlBlocks(blocks, normalizePageSetup(DEFAULT_PAGE_SETUP));
    expect(pages.length).toBeGreaterThanOrEqual(2);

    const setup: PageSetup = normalizePageSetup({
      ...DEFAULT_PAGE_SETUP,
      columns: { count: 2, gapMm: 10, divider: true },
      watermark: { text: 'CONFIDENTIAL', angle: -45, opacity: 0.2, color: '#94a3b8' },
      pageBorder: { style: 'dashed', widthPt: 1.5, color: '#1F5E4B', tint: '#F8FAFC' },
    });
    expect(pageColumnsBodyStyle(setup)?.columnCount).toBe(2);
    expect(pageColumnsBodyStyle(setup)?.columnRule).toContain('solid');
    expect(pageBorderSurfaceStyle(setup)?.backgroundColor?.toLowerCase()).toBe('#f8fafc');
    expect(String(pageBorderSurfaceStyle(setup)?.border ?? '')).toContain('dashed');
    expect(pageWatermarkData(setup)?.text).toBe('CONFIDENTIAL');
  });

  it('exports W4 columns, watermark, page border, spacing/indents, and sub/sup to DOCX, ODT, and PDF', async () => {
    const setup: PageSetup = normalizePageSetup({
      ...DEFAULT_PAGE_SETUP,
      columns: { count: 2, gapMm: 10, divider: true },
      watermark: { text: 'CONFIDENTIAL', angle: -45, opacity: 0.2, color: '#94A3B8' },
      pageBorder: { style: 'dashed', widthPt: 1.5, color: '#1F5E4B', tint: '#F8FAFC' },
    });
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1, spaceBefore: 16, spaceAfter: 8 },
          content: [{ type: 'text', text: 'Pro Parity Spec' }],
        },
        {
          type: 'paragraph',
          attrs: { spaceBefore: 12, spaceAfter: 10, firstLineIndent: 10 },
          content: [
            { type: 'text', text: 'H' },
            { type: 'text', text: '2', marks: [{ type: 'subscript' }] },
            { type: 'text', text: 'O and x' },
            { type: 'text', text: '2', marks: [{ type: 'superscript' }] },
            { type: 'text', text: ' — '.repeat(25) + 'multi-column flow test.' },
          ],
        },
        {
          type: 'paragraph',
          attrs: { hangingIndent: 8 },
          content: [{ type: 'text', text: 'Hanging indent note in second flow.' }],
        },
      ],
    };

    const docxBytes = await exportDocxBytes('W4 Spec', doc, [], setup);
    const docxZip = await JSZip.loadAsync(docxBytes);
    const docXml = (await docxZip.file('word/document.xml')?.async('string')) ?? '';
    expect(docXml).toContain('<w:cols');
    expect(docXml).toContain('<w:pgBorders');
    expect(docXml).toContain('subscript');
    expect(docXml).toContain('superscript');
    const headerXml = (await docxZip.file('word/header1.xml')?.async('string')) ?? '';
    expect(headerXml).toContain('CONFIDENTIAL');

    const odtBytes = await exportOdtBytes('W4 Spec', doc, [], setup);
    const odtZip = await JSZip.loadAsync(odtBytes);
    const odtStyles = (await odtZip.file('styles.xml')?.async('string')) ?? '';
    const odtContent = (await odtZip.file('content.xml')?.async('string')) ?? '';
    expect(odtStyles).toContain('style:columns');
    expect(odtStyles).toContain('CONFIDENTIAL');
    expect(odtStyles).toContain('fo:border');
    expect(odtContent).toContain('sub 58%');
    expect(odtContent).toContain('super 58%');

    const pdfBytes = await exportPdfBytes('W4 Spec', doc, [], setup);
    const pdfText = new TextDecoder('latin1').decode(pdfBytes);
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText).toContain('(CONFIDENTIAL)');
    expect(pdfText).toContain('re f');
    expect(pdfText).toContain('re S');
  });

  it('keeps EN/DE i18n keys synchronized and every src/ module within 350 lines', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(de).sort());
    const srcDir = path.resolve(process.cwd(), 'src');
    const over = collectSourceFiles(srcDir)
      .map((file) => ({
        file: path.relative(process.cwd(), file),
        lines: fs.readFileSync(file, 'utf8').split(/\r?\n/).length,
      }))
      .filter((entry) => entry.lines > 350);
    expect(over).toEqual([]);
  });
});
