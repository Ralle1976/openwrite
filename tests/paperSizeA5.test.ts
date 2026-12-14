import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { PageSetup } from '../src/types/document';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const A5_SETUP: PageSetup = {
  ...DEFAULT_PAGE_SETUP,
  pageSize: 'A5',
  marginsMm: { top: 18, right: 20, bottom: 18, left: 20 },
  header: { enabled: true, left: '{title}', right: '{size}' },
  footer: { enabled: true, left: 'OpenWrite', right: 'Page {page} of {total}' },
};

/** An exported .docx whose sheet is the one of a foreign Word file. */
async function docxWithSheet(sheetXml: string): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(
    toArrayBuffer(await exportDocxBytes('Booklet', DEFAULT_DOCUMENT_CONTENT, [], A5_SETUP)),
  );
  const xml = await zip.file('word/document.xml')!.async('string');
  zip.file('word/document.xml', xml.replace(/<w:pgSz[^>]*\/>/, sheetXml));
  return toArrayBuffer(await zip.generateAsync({ type: 'uint8array' }));
}

describe('The A5 paper (AT-F33)', () => {
  it('is written as 148 x 210 mm into .docx and .odt and read back as A5', async () => {
    const docx = toArrayBuffer(await exportDocxBytes('Booklet', DEFAULT_DOCUMENT_CONTENT, [], A5_SETUP));
    const odt = toArrayBuffer(await exportOdtBytes('Booklet', DEFAULT_DOCUMENT_CONTENT, [], A5_SETUP));

    const documentXml = await (await JSZip.loadAsync(docx)).file('word/document.xml')!.async('string');
    expect(documentXml).toContain('w:w="8391"');
    expect(documentXml).toContain('w:h="11906"');
    const stylesXml = await (await JSZip.loadAsync(odt)).file('styles.xml')!.async('string');
    expect(stylesXml).toContain('fo:page-width="148.0mm" fo:page-height="210.0mm"');

    for (const imported of [await importDocxBuffer(docx), await importOdtBuffer(odt)]) {
      expect(imported.pageSetup?.pageSize).toBe('A5');
      // The size token of a band resolves to the name of the paper.
      expect(imported.pageSetup?.header.right).toBe('A5');
      expect(imported.losses).not.toContain('paperSize');
    }
  });

  it('is taken over from a Word file that prints on A5', async () => {
    const { pageSetup, losses } = await importDocxBuffer(
      await docxWithSheet('<w:pgSz w:w="8391" w:h="11906" w:orient="portrait"/>'),
    );

    expect(pageSetup?.pageSize).toBe('A5');
    expect(losses).not.toContain('paperSize');
  });

  it('leaves a sheet of another size named as a loss', async () => {
    const { pageSetup, losses } = await importDocxBuffer(
      await docxWithSheet('<w:pgSz w:w="12240" w:h="20160" w:orient="portrait"/>'),
    );

    expect(pageSetup?.pageSize).toBe('A4');
    expect(losses).toContain('paperSize');
  });
});
