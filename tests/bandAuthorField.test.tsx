// @vitest-environment happy-dom
/**
 * The `{author}` placeholder of a running header or footer: the author of the
 * change-tracking session, written as a live field in Word and OpenDocument,
 * drawn on the page of a PDF, and empty — never literal braces — when no
 * author is set.
 */
import JSZip from 'jszip';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BandContextRow } from '../src/components/BandContextRow';
import { PageSetupModal } from '../src/components/PageSetupModal';
import { I18nProvider } from '../src/i18n/context';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { readDocxBandText } from '../src/core/docxBandText';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { DEFAULT_PAGE_SETUP, bandsCarryAuthor } from '../src/core/pageSetup';
import { bandTokenForField } from '../src/core/headerFooterImport';
import { HEADER_FOOTER_TOKENS, insertBandToken } from '../src/core/headerFooterEditing';
import {
  findHeaderFooterTokens,
  resolveHeaderFooter,
  resolveHeaderFooterSegments,
  type HeaderFooterContext,
} from '../src/core/headerFooterTemplate';
import { exportPdfBytes } from '../src/core/pdf/exportPdf';
import type { BandHalfRevisions, BandRevision, PageSetup, TipTapNode } from '../src/types/document';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const DATE = '2026-12-11T10:00:00.000Z';

const CONTEXT: HeaderFooterContext = {
  title: 'Bericht',
  page: 1,
  total: 1,
  pageSize: 'A4',
  orientation: 'portrait',
  author: 'Ada',
};

const PLAIN_CONTEXT: HeaderFooterContext = { ...CONTEXT, author: '' };

/** The running head is "Von {author}"; `revisions` may mark the placeholder as a change. */
function setupWithAuthor(left = 'Von {author}', revisions?: BandHalfRevisions): PageSetup {
  return {
    ...DEFAULT_PAGE_SETUP,
    header: { enabled: true, left, right: '', ...(revisions ? { revisions } : {}) },
  };
}

const insertionOf = (start: number, end: number): BandHalfRevisions => ({
  left: [{ kind: 'insertion', changeId: 'c-ins', author: 'Ada', date: DATE, start, end }],
});
const deletionOf = (start: number, end: number): BandHalfRevisions => ({
  left: [{ kind: 'deletion', changeId: 'c-del', author: 'Ada', date: DATE, start, end }],
});

/** The XML of one part of an exported .docx, or null when the file has no such part. */
async function docxPart(bytes: Uint8Array, name: string): Promise<string | null> {
  const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
  return (await zip.file(name)?.async('string')) ?? null;
}

const creatorOf = (coreXml: string | null): string | null =>
  coreXml?.match(/<dc:creator>([^<]*)<\/dc:creator>/)?.[1] ?? null;

/** An OpenDocument file whose master page carries the given bands. */
async function odtFile(masterPage: string): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
  zip.file(
    'content.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2">
  <office:body><office:text><text:p>First paragraph</text:p></office:text></office:body>
</office:document-content>`,
  );
  zip.file(
    'styles.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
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

describe('the author placeholder of a band (AT-F31)', () => {
  it('is one of the placeholders a band knows, whatever the case of its braces', () => {
    expect(HEADER_FOOTER_TOKENS).toContain('author');
    expect(bandTokenForField('AUTHOR')).toBe('{author}');
    expect(findHeaderFooterTokens('Von {author}, {AUTHOR} und {authorx}')).toEqual([
      { start: 4, end: 12, token: 'author' },
      { start: 14, end: 22, token: 'author' },
    ]);
    expect(insertBandToken('Von ', { start: 4, end: 4 }, 'author')).toEqual({
      template: 'Von {author}',
      caret: 12,
      inserted: true,
    });
  });

  it('shows the author on the page, and nothing when none is set', () => {
    const band = { enabled: true, left: 'Von {author}', right: '' };
    expect(resolveHeaderFooter(band, CONTEXT)).toEqual({ left: 'Von Ada', right: '' });
    expect(resolveHeaderFooter(band, PLAIN_CONTEXT)).toEqual({ left: 'Von ', right: '' });
    const { author: _author, ...withoutAuthor } = CONTEXT;
    expect(resolveHeaderFooter(band, withoutAuthor)).toEqual({ left: 'Von ', right: '' });
  });

  it('stays apart from the literal text, so a format writer makes a field of it', () => {
    const band = { enabled: true, left: 'Von {author} · {page}', right: '' };
    expect(resolveHeaderFooterSegments(band, CONTEXT)).toEqual({
      left: [
        { kind: 'text', text: 'Von ' },
        { kind: 'author', name: 'Ada' },
        { kind: 'text', text: ' · ' },
        { kind: 'page' },
      ],
      right: [],
    });
    // A field even for an author that is not set: the placeholder survives a round trip.
    expect(resolveHeaderFooterSegments({ enabled: true, left: '{author}', right: '' }, PLAIN_CONTEXT)).toEqual({
      left: [{ kind: 'author', name: '' }],
      right: [],
    });
  });
});

describe('the author placeholder in a Word file (AT-F31)', () => {
  const AUTHOR_FIELD =
    '<w:fldChar w:fldCharType="begin"/><w:instrText xml:space="preserve"> AUTHOR </w:instrText>' +
    '<w:fldChar w:fldCharType="separate"/>';

  it('is the AUTHOR field of Word, and the document names the author', async () => {
    const bytes = await exportDocxBytes('Bericht', DEFAULT_DOCUMENT_CONTENT, [], setupWithAuthor(), { author: 'Ada' });
    const headerXml = (await docxPart(bytes, 'word/header1.xml'))!;

    expect(headerXml).toContain(`${AUTHOR_FIELD}<w:t xml:space="preserve">Ada</w:t><w:fldChar w:fldCharType="end"/>`);
    expect(headerXml).not.toContain('{author}');
    expect(creatorOf(await docxPart(bytes, 'docProps/core.xml'))).toBe('Ada');
  });

  it('is an empty field when no author is set, never literal braces', async () => {
    const bytes = await exportDocxBytes('Bericht', DEFAULT_DOCUMENT_CONTENT, [], setupWithAuthor());
    const headerXml = (await docxPart(bytes, 'word/header1.xml'))!;

    expect(headerXml).toContain(`${AUTHOR_FIELD}<w:fldChar w:fldCharType="end"/>`);
    expect(headerXml).not.toContain('{author}');
    expect(creatorOf(await docxPart(bytes, 'docProps/core.xml'))).toBeNull();
  });

  it('names the author only when a band carries the placeholder', async () => {
    const firstPageBand: PageSetup = {
      ...DEFAULT_PAGE_SETUP,
      firstPage: { header: { enabled: true, left: '{author}', right: '' } },
    };
    const switchedOff: PageSetup = {
      ...DEFAULT_PAGE_SETUP,
      header: { enabled: false, left: '{author}', right: '' },
    };

    const plain = await exportDocxBytes('Bericht', DEFAULT_DOCUMENT_CONTENT, [], DEFAULT_PAGE_SETUP, { author: 'Ada' });
    const off = await exportDocxBytes('Bericht', DEFAULT_DOCUMENT_CONTENT, [], switchedOff, { author: 'Ada' });
    const own = await exportDocxBytes('Bericht', DEFAULT_DOCUMENT_CONTENT, [], firstPageBand, { author: 'Ada' });

    // A document without the placeholder keeps the name of the program as its creator.
    expect(creatorOf(await docxPart(plain, 'docProps/core.xml'))).toBe('OpenWrite');
    expect(creatorOf(await docxPart(off, 'docProps/core.xml'))).toBe('OpenWrite');
    expect(creatorOf(await docxPart(own, 'docProps/core.xml'))).toBe('Ada');
    expect(bandsCarryAuthor(DEFAULT_PAGE_SETUP)).toBe(false);
    expect(bandsCarryAuthor(switchedOff)).toBe(false);
    expect(bandsCarryAuthor(firstPageBand)).toBe(true);
    // The deleted words of a band count: a deleted field keeps the name it last showed.
    expect(bandsCarryAuthor(setupWithAuthor('Von {author}', deletionOf(4, 12)))).toBe(true);
  });

  it('is a field inside the change when it is inserted or deleted', async () => {
    const inserted = await exportDocxBytes(
      'Bericht',
      DEFAULT_DOCUMENT_CONTENT,
      [],
      setupWithAuthor('Von {author}', insertionOf(4, 12)),
      { author: 'Ada' },
    );
    const insertedXml = (await docxPart(inserted, 'word/header1.xml'))!;
    expect(insertedXml).toMatch(/<w:ins [^>]*w:author="Ada"[^>]*><w:r>(?:(?!<\/w:ins>).)*<w:instrText xml:space="preserve"> AUTHOR <\/w:instrText>/);
    expect(insertedXml).toMatch(/<w:ins [^>]*><w:r>(?:(?!<\/w:ins>).)*<w:t xml:space="preserve">Ada<\/w:t>/);

    const deleted = await exportDocxBytes(
      'Bericht',
      DEFAULT_DOCUMENT_CONTENT,
      [],
      setupWithAuthor('Von {author}', deletionOf(4, 12)),
      { author: 'Ada' },
    );
    const deletedXml = (await docxPart(deleted, 'word/header1.xml'))!;
    // A deleted field keeps the instruction, and its text is the text of a deletion.
    expect(deletedXml).toMatch(/<w:del [^>]*>(?:(?!<\/w:del>).)*<w:delInstrText xml:space="preserve"> AUTHOR <\/w:delInstrText>/);
    expect(deletedXml).toMatch(/<w:del [^>]*>(?:(?!<\/w:del>).)*<w:delText xml:space="preserve">Ada<\/w:delText>/);
  });

  it('comes back as the placeholder, inside its change', async () => {
    for (const revisions of [undefined, insertionOf(4, 12), deletionOf(4, 12)]) {
      const bytes = await exportDocxBytes(
        'Bericht',
        DEFAULT_DOCUMENT_CONTENT,
        [],
        setupWithAuthor('Von {author}', revisions),
        { author: 'Ada' },
      );
      const { pageSetup } = await importDocxBuffer(toArrayBuffer(bytes));

      expect(pageSetup?.header.left).toBe('Von {author}');
      // The id is new for every import; the change itself is the same.
      const withoutId = ({ changeId: _changeId, ...change }: BandRevision) => change;
      if (revisions?.left) {
        expect(pageSetup?.header.revisions?.left).toMatchObject(revisions.left.map(withoutId));
      } else {
        expect(pageSetup?.header.revisions).toBeUndefined();
      }
    }
  });

  it('keeps the instruction of a deleted field, the page field among them', async () => {
    const bytes = await exportDocxBytes('Bericht', DEFAULT_DOCUMENT_CONTENT, [], setupWithAuthor('Page {page}', deletionOf(5, 11)));
    const { pageSetup } = await importDocxBuffer(toArrayBuffer(bytes));

    expect(pageSetup?.header.left).toBe('Page {page}');
    expect(pageSetup?.header.revisions?.left).toMatchObject([{ kind: 'deletion', start: 5, end: 11 }]);
  });

  it('reads the author field of a foreign file, written the way Word writes it', () => {
    const word = `<?xml version="1.0" encoding="UTF-8"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p>
  <w:r><w:t xml:space="preserve">Von </w:t></w:r>
  <w:r><w:fldChar w:fldCharType="begin"/></w:r>
  <w:r><w:instrText xml:space="preserve"> AUTHOR </w:instrText></w:r>
  <w:r><w:fldChar w:fldCharType="separate"/></w:r>
  <w:r><w:t>Grace</w:t></w:r>
  <w:r><w:fldChar w:fldCharType="end"/></w:r>
  <w:fldSimple w:instr=" PAGE "><w:r><w:t>2</w:t></w:r></w:fldSimple>
</w:p></w:hdr>`;
    expect(readDocxBandText(word).text).toBe('Von {author}{page}');

    const deleted = `<?xml version="1.0" encoding="UTF-8"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p>
  <w:del w:id="1" w:author="Grace" w:date="2026-01-02T09:00:00Z">
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:delInstrText xml:space="preserve"> AUTHOR </w:delInstrText></w:r>
    <w:r><w:fldChar w:fldCharType="separate"/></w:r>
    <w:r><w:delText>Grace</w:delText></w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
  </w:del>
</w:p></w:hdr>`;
    expect(readDocxBandText(deleted)).toMatchObject({
      text: '{author}',
      parts: [{ kind: 'deletion', text: '{author}', author: 'Grace' }],
    });
  });
});

describe('the author placeholder in an OpenDocument file (AT-F31)', () => {
  const zipOf = async (pageSetup: PageSetup, author?: string) => {
    const bytes = await exportOdtBytes('Bericht', DEFAULT_DOCUMENT_CONTENT, [], pageSetup, { author });
    return JSZip.loadAsync(toArrayBuffer(bytes));
  };

  it('is the author field of the master page, and the document names the author', async () => {
    const zip = await zipOf(setupWithAuthor(), 'Ada');

    expect(await zip.file('styles.xml')!.async('string')).toMatch(
      /<style:header><text:p [^>]*>Von <text:author-name\/><\/text:p><\/style:header>/,
    );
    expect(await zip.file('meta.xml')!.async('string')).toContain('<meta:initial-creator>Ada</meta:initial-creator>');
  });

  it('names the author only when a band carries the placeholder', async () => {
    const unset = await zipOf(setupWithAuthor());
    expect(await unset.file('styles.xml')!.async('string')).toContain('<text:author-name/>');
    expect(await unset.file('meta.xml')!.async('string')).not.toContain('meta:initial-creator');

    const plain = await zipOf(DEFAULT_PAGE_SETUP, 'Ada');
    expect(await plain.file('meta.xml')!.async('string')).not.toContain('meta:initial-creator');
  });

  it('is a field inside the change when it is inserted, and comes back as the placeholder', async () => {
    const bytes = await exportOdtBytes(
      'Bericht',
      DEFAULT_DOCUMENT_CONTENT,
      [],
      setupWithAuthor('Von {author}', insertionOf(4, 12)),
      { author: 'Ada' },
    );
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));

    expect(await zip.file('styles.xml')!.async('string')).toMatch(
      /Von <text:change-start [^>]*\/><text:author-name\/><text:change-end [^>]*\/>/,
    );
    const { pageSetup } = await importOdtBuffer(toArrayBuffer(bytes));
    expect(pageSetup?.header.left).toBe('Von {author}');
    expect(pageSetup?.header.revisions?.left).toMatchObject([{ kind: 'insertion', author: 'Ada', start: 4, end: 12 }]);
  });

  it('reads the author field of a foreign file', async () => {
    const { pageSetup } = await importOdtBuffer(
      await odtFile('<style:header><text:p text:style-name="Header">Von <text:author-name/></text:p></style:header>'),
    );

    expect(pageSetup?.header.left).toBe('Von {author}');
  });
});

describe('the author placeholder in a PDF (AT-F31)', () => {
  it('is drawn with the author, and without braces when none is set', async () => {
    const of = async (author?: string) =>
      new TextDecoder('latin1').decode(await exportPdfBytes('Bericht', DEFAULT_DOCUMENT_CONTENT, [], setupWithAuthor(), { author }));

    expect(await of('Ada')).toContain('(Von Ada) Tj');
    const unset = await of();
    expect(unset).toContain('(Von ) Tj');
    expect(unset).not.toContain('{author}');
  });
});

describe('the author placeholder where the user picks it (AT-F31)', () => {
  it('is the sixth button of the band context row, and Page Setup names it', () => {
    const row = renderToStaticMarkup(
      <I18nProvider>
        <BandContextRow
          band="header"
          page={1}
          totalPages={1}
          title="Bericht"
          pageSetup={DEFAULT_PAGE_SETUP}
          author=""
          onInsertToken={vi.fn()}
          onDone={vi.fn()}
        />
      </I18nProvider>,
    );
    const offered = [...row.matchAll(/class="ow-band-token-btn"[^>]*>(\{[a-z]+\})<\/button>/g)].map((match) => match[1]);
    expect(offered).toEqual(['{title}', '{page}', '{total}', '{size}', '{date}', '{author}']);
    expect(row).toContain('Insert: Author of the recorded changes');

    const modal = renderToStaticMarkup(
      <I18nProvider>
        <PageSetupModal pageSetup={DEFAULT_PAGE_SETUP} onChange={vi.fn()} onClose={vi.fn()} />
      </I18nProvider>,
    );
    expect(modal).toContain('<code>{author}</code> — Author of the recorded changes');
  });

  it('stays plain text in the body of the document', async () => {
    const body: TipTapNode = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Signed: {author}' }] }],
    };
    const bytes = await exportDocxBytes('Bericht', body, [], DEFAULT_PAGE_SETUP, { author: 'Ada' });
    const documentXml = (await docxPart(bytes, 'word/document.xml'))!;

    expect(documentXml).toContain('Signed: {author}');
    expect(documentXml).not.toContain(' AUTHOR ');
    // The body names nobody: the document keeps the name of the program.
    expect(creatorOf(await docxPart(bytes, 'docProps/core.xml'))).toBe('OpenWrite');
  });
});
