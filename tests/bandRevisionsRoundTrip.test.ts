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

const DATE = '2026-12-08T10:00:00.000Z';

const SETUP: PageSetup = {
  ...DEFAULT_PAGE_SETUP,
  header: {
    enabled: true,
    left: 'Chapter twohree',
    right: '',
    revisions: {
      left: [
        { kind: 'deletion', changeId: 'c-del', author: 'Ada', date: DATE, start: 9, end: 11 },
        { kind: 'insertion', changeId: 'c-ins', author: 'Ada', date: DATE, start: 11, end: 15 },
      ],
    },
  },
};

describe('The tracked changes of a band survive the Word roundtrip (AT-E35)', () => {
  it('writes the changes of a band as tracked runs of Word', async () => {
    const bytes = await exportDocxBytes('Roundtrip', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const headerXml = await zip.file('word/header1.xml')!.async('string');

    // The deletion keeps its text as w:delText, the insertion is a w:ins run —
    // both carry the author and the date the change was made under.
    expect(headerXml).toContain('Chapter ');
    expect(headerXml).toContain('<w:del ');
    expect(headerXml).toContain('w:author="Ada"');
    expect(headerXml).toContain('<w:delText xml:space="preserve">wo</w:delText>');
    expect(headerXml).toContain('<w:ins ');
    expect(headerXml).toContain('hree');
  });

  it('reads the tracked changes of a Word band back as records of the band', async () => {
    const bytes = await exportDocxBytes('Roundtrip', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const { pageSetup, losses } = await importDocxBuffer(toArrayBuffer(bytes));

    expect(pageSetup?.header.enabled).toBe(true);
    // The template keeps the text of the deletion inline, like the engine does.
    expect(pageSetup?.header.left).toBe('Chapter twohree');
    const revisions = pageSetup?.header.revisions?.left ?? [];
    expect(revisions).toHaveLength(2);
    expect(revisions[0]).toMatchObject({
      kind: 'deletion',
      author: 'Ada',
      date: DATE,
      start: 9,
      end: 11,
    });
    expect(revisions[1]).toMatchObject({
      kind: 'insertion',
      author: 'Ada',
      date: DATE,
      start: 11,
      end: 15,
    });
    // Nothing is accepted in silence any more.
    expect(losses).not.toContain('bandRevisions');
    expect(losses).toEqual([]);
  });

  it('keeps the changes marked when the band is opened and resolved', async () => {
    const bytes = await exportDocxBytes('Roundtrip', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const { pageSetup } = await importDocxBuffer(toArrayBuffer(bytes));

    // The records the file brought back resolve like any band change: the
    // accepted text of the header is the text with the deletion gone.
    const deletion = pageSetup?.header.revisions?.left?.[0];
    expect(deletion).toBeDefined();
    const resolved = pageSetup!.header.left.slice(0, deletion!.start) +
      pageSetup!.header.left.slice(deletion!.end);
    expect(resolved).toBe('Chapter three');
  });
});

describe('The tracked changes of a band survive the OpenDocument roundtrip (AT-E35)', () => {
  it('writes the changes of a band as tracked changes of the master page', async () => {
    const bytes = await exportOdtBytes('Roundtrip', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const stylesXml = await zip.file('styles.xml')!.async('string');

    // The deletion marks its place and keeps its words in the region of the
    // band, the insertion wraps its text in the pair of change markers —
    // both carry the author and the date the change was made under.
    expect(stylesXml).toContain('Chapter t');
    expect(stylesXml).toContain('<text:tracked-changes>');
    expect(stylesXml).toContain('<text:changed-region');
    expect(stylesXml).toContain('<text:deletion>');
    expect(stylesXml).toContain('<text:p>wo</text:p>');
    expect(stylesXml).toContain('<text:change text:change-id=');
    expect(stylesXml).toContain('text:change-start');
    expect(stylesXml).toContain('hree');
    expect(stylesXml).toContain('<dc:creator>Ada</dc:creator>');
    expect(stylesXml).toContain(`<dc:date>${DATE}</dc:date>`);
  });

  it('reads the tracked changes of an OpenDocument band back as records', async () => {
    const bytes = await exportOdtBytes('Roundtrip', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const { pageSetup, losses } = await importOdtBuffer(toArrayBuffer(bytes));

    expect(pageSetup?.header.enabled).toBe(true);
    // The template keeps the text of the deletion inline, like the engine does.
    expect(pageSetup?.header.left).toBe('Chapter twohree');
    const revisions = pageSetup?.header.revisions?.left ?? [];
    expect(revisions).toHaveLength(2);
    expect(revisions[0]).toMatchObject({
      kind: 'deletion',
      author: 'Ada',
      date: DATE,
      start: 9,
      end: 11,
    });
    expect(revisions[1]).toMatchObject({
      kind: 'insertion',
      author: 'Ada',
      date: DATE,
      start: 11,
      end: 15,
    });
    // Nothing is accepted in silence any more.
    expect(losses).not.toContain('bandRevisions');
    expect(losses).toEqual([]);
  });

  it('keeps the changes marked when the band is opened and resolved', async () => {
    const bytes = await exportOdtBytes('Roundtrip', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const { pageSetup } = await importOdtBuffer(toArrayBuffer(bytes));

    // The records the file brought back resolve like any band change: the
    // accepted text of the header is the text with the deletion gone.
    const deletion = pageSetup?.header.revisions?.left?.[0];
    expect(deletion).toBeDefined();
    const resolved = pageSetup!.header.left.slice(0, deletion!.start) +
      pageSetup!.header.left.slice(deletion!.end);
    expect(resolved).toBe('Chapter three');
  });
});
