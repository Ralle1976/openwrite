import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { importOdtBuffer } from '../src/core/odtCodec';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { bandsForPage, DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const WORD_NAMESPACE = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const RELATIONSHIPS_NAMESPACE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

interface WordBand {
  /** The half of the page the band sits in. */
  kind: 'header' | 'footer';
  /** The pages that show the band. */
  type: 'default' | 'first' | 'even';
  left: string;
  right?: string;
}

/** A Word file with the bands of its section, the rest of its section and its settings. */
async function wordFile(bands: WordBand[], section = '', settings = ''): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(
    toArrayBuffer(await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], DEFAULT_PAGE_SETUP)),
  );
  const references = bands
    .map((band, index) => `<w:${band.kind}Reference w:type="${band.type}" r:id="rIdBand${index}"/>`)
    .join('');
  const relationships = bands
    .map(
      (band, index) =>
        `<Relationship Id="rIdBand${index}" Type="${RELATIONSHIPS_NAMESPACE}/${band.kind}" Target="band${index}.xml"/>`,
    )
    .join('');
  bands.forEach((band, index) => {
    const tag = band.kind === 'header' ? 'hdr' : 'ftr';
    const runs =
      `<w:r><w:t xml:space="preserve">${band.left}</w:t></w:r>` +
      (band.right ? `<w:r><w:tab/></w:r><w:r><w:t xml:space="preserve">${band.right}</w:t></w:r>` : '');
    zip.file(
      `word/band${index}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:${tag} xmlns:w="${WORD_NAMESPACE}"><w:p>${runs}</w:p></w:${tag}>`,
    );
  });
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${WORD_NAMESPACE}" xmlns:r="${RELATIONSHIPS_NAMESPACE}">
  <w:body>
    <w:p><w:r><w:t>First paragraph</w:t></w:r></w:p>
    <w:sectPr>${references}<w:pgSz w:w="11906" w:h="16838"/>${section}</w:sectPr>
  </w:body>
</w:document>`,
  );
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships}</Relationships>`,
  );
  zip.file(
    'word/settings.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="${WORD_NAMESPACE}">${settings}</w:settings>`,
  );
  return toArrayBuffer(await zip.generateAsync({ type: 'uint8array' }));
}

describe('the bands of the even pages in a Word file', () => {
  const RUNNING: WordBand[] = [
    { kind: 'header', type: 'default', left: 'Running head' },
    { kind: 'footer', type: 'default', left: 'Running foot' },
  ];
  const BACK: WordBand = { kind: 'header', type: 'even', left: 'Back of the sheet' };
  const SWITCH = '<w:evenAndOddHeaders/>';

  it('takes the bands of the even pages over when the document uses them', async () => {
    const { pageSetup, losses } = await importDocxBuffer(await wordFile([...RUNNING, BACK], '', SWITCH));

    expect(pageSetup?.evenPage?.header?.left).toBe('Back of the sheet');
    // The file names no foot for the even pages, so Word shows none there.
    expect(pageSetup?.evenPage?.footer?.enabled).toBe(false);
    expect(pageSetup?.header.left).toBe('Running head');
    expect(losses).toEqual([]);
  });

  it('leaves the bands of the even pages in the file when the document does not use them', async () => {
    const { pageSetup, losses } = await importDocxBuffer(await wordFile([...RUNNING, BACK]));

    expect(pageSetup?.evenPage).toBeUndefined();
    expect(pageSetup?.header.left).toBe('Running head');
    expect(losses).toEqual(['evenOddBands']);
  });

  it.each(['false', '0', 'off'])('reads a switch with the value "%s" as off', async (value) => {
    const { pageSetup, losses } = await importDocxBuffer(
      await wordFile([BACK], '', `<w:evenAndOddHeaders w:val="${value}"/>`),
    );

    expect(pageSetup?.evenPage).toBeUndefined();
    expect(losses).toEqual(['evenOddBands']);
  });

  it('reads the switch from the section of an older file', async () => {
    const { pageSetup, losses } = await importDocxBuffer(await wordFile([...RUNNING, BACK], SWITCH));

    expect(pageSetup?.evenPage?.header?.left).toBe('Back of the sheet');
    expect(losses).toEqual([]);
  });

  it('takes only the default band as the one that runs through the document', async () => {
    const { pageSetup } = await importDocxBuffer(await wordFile([BACK], '', SWITCH));

    expect(pageSetup?.evenPage?.header?.left).toBe('Back of the sheet');
    expect(pageSetup?.header.enabled).toBe(false);
  });
});

const ODF_NAMESPACES =
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
  'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" ' +
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" ' +
  'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"';

const A4_WITH_AN_INNER_MARGIN =
  'fo:page-width="210mm" fo:page-height="297mm" fo:margin-top="20mm" ' +
  'fo:margin-right="20mm" fo:margin-bottom="20mm" fo:margin-left="30mm"';

/** An OpenDocument file whose master page carries the given bands. */
async function odtFile(masterPage: string, layout = A4_WITH_AN_INNER_MARGIN): Promise<ArrayBuffer> {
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
    <style:page-layout style:name="Mpm1"><style:page-layout-properties ${layout}/></style:page-layout>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="Mpm1">${masterPage}</style:master-page>
  </office:master-styles>
</office:document-styles>`,
  );
  return toArrayBuffer(await zip.generateAsync({ type: 'uint8array' }));
}

describe('the bands of the even pages in an OpenDocument file', () => {
  const RUNNING =
    '<style:header><text:p>Running head</text:p></style:header>' +
    '<style:footer><text:p>Running foot</text:p></style:footer>';

  it('takes the band of the left pages over', async () => {
    const { pageSetup, losses } = await importOdtBuffer(
      await odtFile(`${RUNNING}<style:header-left><text:p>Back of the sheet</text:p></style:header-left>`),
      'left.odt',
    );

    expect(pageSetup?.evenPage?.header?.left).toBe('Back of the sheet');
    // The file names no foot for the left pages: there the running one stays.
    expect(pageSetup?.evenPage?.footer).toBeUndefined();
    expect(bandsForPage(pageSetup!, 2).footer.left).toBe('Running foot');
    expect(bandsForPage(pageSetup!, 1).header.left).toBe('Running head');
    expect(losses).toEqual([]);
  });

  it('does not run a band of the left pages through the whole document', async () => {
    const { pageSetup, losses } = await importOdtBuffer(
      await odtFile('<style:header-left><text:p>Back of the sheet</text:p></style:header-left>'),
      'only-left.odt',
    );

    // The file names no band for the other pages, so they show none.
    expect(pageSetup?.evenPage?.header?.left).toBe('Back of the sheet');
    expect(pageSetup?.header.enabled).toBe(false);
    expect(losses).toEqual([]);
  });

  it('keeps a hidden band of the left pages off', async () => {
    const { pageSetup, losses } = await importOdtBuffer(
      await odtFile(`${RUNNING}<style:header-left style:display="false"/>`),
      'hidden.odt',
    );

    expect(pageSetup?.evenPage?.header?.enabled).toBe(false);
    expect(losses).toEqual([]);
  });

  it('keeps the page number of the left pages as a token', async () => {
    const { pageSetup } = await importOdtBuffer(
      await odtFile(
        `${RUNNING}<style:header-left><text:p>Sheet <text:page-number>2</text:page-number></text:p></style:header-left>`,
      ),
      'page.odt',
    );

    expect(pageSetup?.evenPage?.header?.left).toBe('Sheet {page}');
  });

  it('names the margins a mirrored layout swaps on the left pages', async () => {
    const { pageSetup, losses } = await importOdtBuffer(
      await odtFile(RUNNING, `${A4_WITH_AN_INNER_MARGIN} style:page-usage="mirrored"`),
      'mirrored.odt',
    );

    expect(pageSetup?.marginsMm.left).toBe(30);
    expect(losses).toEqual(['pageSetupDetails']);
  });

  it('takes asymmetric margins over when the layout does not mirror them', async () => {
    const { pageSetup, losses } = await importOdtBuffer(await odtFile(RUNNING), 'margins.odt');

    expect(pageSetup?.marginsMm.left).toBe(30);
    expect(losses).toEqual([]);
  });
});
