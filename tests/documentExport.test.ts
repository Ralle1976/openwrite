/**
 * The one export pipeline (`AT-F34`): the export menu, the print and a record
 * of the mail merge all leave through `buildExportFile`. A merged record is
 * written by it in every format, named after the document and the record, with
 * no placeholder left in the file and no network call.
 */
import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildExportFile, type ExportFormat } from '../src/core/documentExport';
import { applyMergeToDoc, applyMergeToPageSetup } from '../src/core/mailMerge';
import { parseMergeSource } from '../src/core/mailMergeSource';
import { mergeFileTitle } from '../src/core/mergeFileName';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { PageSetup, TipTapNode } from '../src/types/document';

const FORMATS = [
  ['docx', 'docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['odt', 'odt', 'application/vnd.oasis.opendocument.text'],
  ['pdf', 'pdf', 'application/pdf'],
  ['html', 'html', 'text/html;charset=utf-8'],
  ['markdown', 'md', 'text/markdown;charset=utf-8'],
] as const;

/** The text of the container parts of a DOCX or an OpenDocument file: the body and the bands. */
async function containerText(blob: Blob, format: 'docx' | 'odt'): Promise<string> {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const wanted = format === 'docx' ? /^word\/(document|header\d+)\.xml$/ : /^(content|styles)\.xml$/;
  const parts = await Promise.all(
    Object.keys(zip.files)
      .filter((name) => wanted.test(name))
      .map((name) => zip.file(name)?.async('string')),
  );
  return parts.join('\n');
}

describe('the export pipeline', () => {
  const template: TipTapNode = {
    type: 'doc',
    content: [paragraph('Hallo {{name}}'), paragraph('Aus {{city}}')],
  };
  const setup: PageSetup = {
    ...DEFAULT_PAGE_SETUP,
    header: { enabled: true, left: 'An {{name}}', right: '{title}' },
  };
  const source = parseMergeSource('name,city\nAnna,Berlin\nMax,Hamburg', 'csv');

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('writes a merged record in every format through the one pipeline, with no network call', async () => {
    const calls: string[] = [];
    const blocked = (channel: string) => () => {
      calls.push(channel);
      throw new Error(`${channel} is not part of the mail merge`);
    };
    vi.stubGlobal('fetch', blocked('fetch'));
    vi.stubGlobal('XMLHttpRequest', blocked('XMLHttpRequest'));
    vi.stubGlobal('WebSocket', blocked('WebSocket'));
    vi.stubGlobal('EventSource', blocked('EventSource'));

    const record = source.records[0];
    const { doc } = applyMergeToDoc(template, record);
    const { pageSetup } = applyMergeToPageSetup(setup, record);
    const texts: Partial<Record<ExportFormat, string>> = {};
    for (const [format, extension, mimeType] of FORMATS) {
      const file = await buildExportFile({
        format,
        title: mergeFileTitle('Brief', source, 0),
        doc,
        comments: [],
        pageSetup,
        author: 'Ada',
      });
      expect(file.fileName).toBe(`brief-anna.${extension}`);
      expect(file.blob.type).toBe(mimeType);
      if (format === 'docx' || format === 'odt') {
        texts[format] = await containerText(file.blob, format);
      } else if (format === 'pdf') {
        texts[format] = Buffer.from(await file.blob.arrayBuffer()).toString('latin1');
      } else {
        texts[format] = await file.blob.text();
      }
    }

    for (const [format] of FORMATS) {
      expect(texts[format], format).toContain('Hallo Anna');
      expect(texts[format], format).toContain('Aus Berlin');
      expect(texts[format], format).not.toContain('{{');
    }
    expect(texts.docx).toContain('An Anna');
    expect(texts.odt).toContain('An Anna');
    expect(calls).toEqual([]);
  });
});

function paragraph(...content: string[]): TipTapNode {
  return { type: 'paragraph', content: content.map((value) => ({ type: 'text', text: value })) };
}
