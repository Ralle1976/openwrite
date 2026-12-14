import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { PageSetup } from '../src/types/document';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const DATE = '2026-12-08T10:00:00.000Z';

const ODF_NAMESPACES =
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
  'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" ' +
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" ' +
  'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" ' +
  'xmlns:dc="http://purl.org/dc/elements/1.1/"';

/** The change region of a band, the way a producer writes it. */
function changeRegion(
  id: string,
  kind: 'insertion' | 'deletion',
  author: string,
  deletedContent = '',
): string {
  return (
    `<text:changed-region text:id="${id}">` +
    `<text:${kind}>` +
    `<office:change-info><dc:creator>${author}</dc:creator><dc:date>2026-01-02T09:00:00</dc:date></office:change-info>` +
    (deletedContent ? `<text:p>${deletedContent}</text:p>` : '') +
    `</text:${kind}></text:changed-region>`
  );
}

/** An OpenDocument file whose master page carries the given bands. */
async function odtFile(masterPage: string): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
  zip.file(
    'content.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${ODF_NAMESPACES} office:version="1.2">
  <office:body><office:text><text:p>First paragraph</text:p></office:text></office:body>
</office:document-content>`,
  );
  zip.file(
    'styles.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${ODF_NAMESPACES} office:version="1.2">
  <office:automatic-styles>
    <style:page-layout style:name="Mpm1"><style:page-layout-properties fo:page-width="210mm" fo:page-height="297mm" fo:margin-top="20mm" fo:margin-right="20mm" fo:margin-bottom="20mm" fo:margin-left="20mm"/></style:page-layout>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="Mpm1">${masterPage}</style:master-page>
  </office:master-styles>
</office:document-styles>`,
  );
  return toArrayBuffer(await zip.generateAsync({ type: 'uint8array' }));
}

describe('The tracked changes of a band of another producer', () => {
  it('takes a deletion of another producer back as a record of the band', async () => {
    const { pageSetup, losses } = await importOdtBuffer(
      await odtFile(
        '<style:header>' +
          `<text:tracked-changes>${changeRegion('ct9', 'deletion', 'Grace', 'stale ')}</text:tracked-changes>` +
          // ODF keeps the words of a deletion in the region alone; the body
          // carries only the marker, so the import puts the words back in.
          '<text:p>Our <text:change text:change-id="ct9"/>note</text:p>' +
          '</style:header>',
      ),
      'foreign-del.odt',
    );

    expect(pageSetup?.header.enabled).toBe(true);
    expect(pageSetup?.header.left).toBe('Our stale note');
    const revisions = pageSetup?.header.revisions?.left ?? [];
    expect(revisions).toHaveLength(1);
    expect(revisions[0]).toMatchObject({ kind: 'deletion', author: 'Grace', start: 4, end: 10 });
    expect(losses).toEqual([]);
  });

  it('reads the region ids of a producer that writes xml:id', async () => {
    const { pageSetup, losses } = await importOdtBuffer(
      await odtFile(
        '<style:header>' +
          '<text:tracked-changes><text:changed-region xml:id="ct7"><text:deletion>' +
          '<office:change-info><dc:creator>Grace</dc:creator><dc:date>2026-01-02T09:00:00</dc:date></office:change-info>' +
          '<text:p>gone </text:p></text:deletion></text:changed-region></text:tracked-changes>' +
          '<text:p><text:change text:change-id="ct7"/>text</text:p>' +
          '</style:header>',
      ),
      'xml-id.odt',
    );

    expect(pageSetup?.header.left).toBe('gone text');
    expect(pageSetup?.header.revisions?.left).toHaveLength(1);
    expect(losses).toEqual([]);
  });

  it('names the changes a band keeps without a marker in its line', async () => {
    const { pageSetup, losses } = await importOdtBuffer(
      await odtFile(
        '<style:header>' +
          `<text:tracked-changes>${changeRegion('ct5', 'deletion', 'Grace', 'vanished ')}</text:tracked-changes>` +
          '<text:p>Plain line</text:p>' +
          '</style:header>',
      ),
      'orphan-region.odt',
    );

    expect(pageSetup?.header.left).toBe('Plain line');
    expect(losses).toContain('bandRevisions');
  });

  it('carries the changes of the band of the left pages into the even page', async () => {
    const { pageSetup, losses } = await importOdtBuffer(
      await odtFile(
        '<style:header><text:p>Running head</text:p></style:header>' +
          '<style:header-left>' +
          `<text:tracked-changes>${changeRegion('ct3', 'insertion', 'Grace')}</text:tracked-changes>` +
          '<text:p><text:change-start text:change-id="ct3"/>Back of the sheet<text:change-end text:change-id="ct3"/></text:p>' +
          '</style:header-left>',
      ),
      'left-ins.odt',
    );

    expect(pageSetup?.evenPage?.header?.left).toBe('Back of the sheet');
    expect(pageSetup?.evenPage?.header?.revisions?.left).toHaveLength(1);
    expect(pageSetup?.evenPage?.header?.revisions?.left?.[0]).toMatchObject({
      kind: 'insertion',
      author: 'Grace',
      start: 0,
      end: 17,
    });
    // The running band has no changes and stays plain.
    expect(pageSetup?.header.revisions).toBeUndefined();
    expect(losses).toEqual([]);
  });

  it('keeps a hidden band off even when its block of changes is there', async () => {
    const { pageSetup, losses } = await importOdtBuffer(
      await odtFile(
        '<style:header><text:p>Running head</text:p></style:header>' +
          `<style:header-left style:display="false"><text:tracked-changes>${changeRegion('ct4', 'deletion', 'Grace', 'off ')}</text:tracked-changes></style:header-left>`,
      ),
      'hidden-tracked.odt',
    );

    expect(pageSetup?.evenPage?.header?.enabled).toBe(false);
    expect(losses).toEqual([]);
  });
});

describe('The words of a deletion of a band keep their tokens', () => {
  it('keeps a token of a deletion raw in the region of the band', async () => {
    const setup: PageSetup = {
      ...DEFAULT_PAGE_SETUP,
      footer: {
        enabled: true,
        left: 'Page {page}',
        right: '',
        revisions: {
          left: [{ kind: 'deletion', changeId: 'c1', author: 'Ada', date: DATE, start: 5, end: 11 }],
        },
      },
    };
    const bytes = await exportOdtBytes('Roundtrip', DEFAULT_DOCUMENT_CONTENT, [], setup);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const stylesXml = await zip.file('styles.xml')!.async('string');

    // The region keeps "{page}" as it is; the marker sits where the deletion
    // happened, so the template comes back exactly as it went in.
    expect(stylesXml).toContain('<text:p>{page}</text:p>');
    const odt = await importOdtBuffer(toArrayBuffer(bytes));
    expect(odt.pageSetup?.footer.left).toBe('Page {page}');
    expect(odt.pageSetup?.footer.revisions?.left).toHaveLength(1);
    expect(odt.losses).toEqual([]);
  });
});
