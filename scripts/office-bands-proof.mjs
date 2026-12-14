/**
 * scripts/office-bands-proof.mjs — the bands of the title page and of the
 * backs of the sheets through LibreOffice
 *
 * A section of `office-roundtrip-proof.mjs`. A document with a head of its
 * own on the title page and on the even pages — and no foot there — is
 * exported as .docx and .odt and opened with LibreOffice. The file the office
 * suite writes back says whether it took the bands over: it names the head of
 * the first page and the one of the even pages, and the foot of the document
 * does not leak onto either. That file is then read again by this product,
 * the way a document comes back when a colleague saves it in the office suite.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { check, convert, convertToOdt, toArrayBuffer } from './office-proof-lib.mjs';

const TITLE = 'Office Round-Trip Proof';
const TITLE_PAGE_HEAD = 'Title page of the proof';
const BACK_HEAD = 'Back of the sheet';
const FOOT_LEFT = 'OpenWrite';

const OWN_PAGE_SETUP = {
  pageSize: 'A4',
  orientation: 'portrait',
  marginsMm: { top: 18, right: 20, bottom: 18, left: 20 },
  header: { enabled: true, left: '{title}', right: '{size}' },
  footer: { enabled: true, left: FOOT_LEFT, right: 'Page {page} of {total}' },
  firstPage: {
    header: { enabled: true, left: TITLE_PAGE_HEAD, right: 'Proof' },
    footer: { enabled: false, left: '', right: '' },
  },
  evenPage: {
    header: { enabled: true, left: BACK_HEAD, right: '' },
    footer: { enabled: false, left: '', right: '' },
  },
};

/** The attributes and the inner XML of a band of the master page; null when the page names none. */
function readBand(flat, tag) {
  const match = new RegExp(`<style:${tag}((?:\\s[^>]*?)?)(?:/>|>([\\s\\S]*?)</style:${tag}>)`).exec(flat);
  return match ? { attrs: match[1], xml: match[2] ?? '' } : null;
}

/**
 * Run the proof and return the number of checks that failed.
 *
 * `codecs` are the bundled codecs; the exporters are those of this product.
 */
export async function proveOwnPageBands({ office, workDir, codecs, exportDocxBytes, exportOdtBytes }) {
  let failures = 0;
  const doc = {
    type: 'doc',
    content: Array.from({ length: 60 }, (_, index) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: `Paragraph ${index + 1} of the proof.` }],
    })),
  };

  for (const [label, exportBytes] of [
    ['.docx', exportDocxBytes],
    ['.odt', exportOdtBytes],
  ]) {
    console.log(`[office-proof] ${label} — the bands of the title page and of the even pages`);
    const file = path.join(workDir, `bands${label}`);
    writeFileSync(file, await exportBytes(TITLE, doc, undefined, OWN_PAGE_SETUP));
    const outDir = path.join(workDir, `bands-converted-${label.slice(1)}`);
    mkdirSync(outDir, { recursive: true });
    const flat = convert(office, file, outDir);

    // What the office suite made of the file: its own form of the master page
    // and of the page it lays out.
    const masterPage =
      flat.match(/<style:master-page[\s\S]*?<\/style:master-page>/)?.[0] ?? '(no master page)';
    const written = `${masterPage.replace(/\s+/g, ' ').slice(0, 1400)} ${
      flat.match(/<style:page-layout-properties[^>]*>/)?.[0] ?? ''
    }`;
    console.log(`  …  written back: ${written}`);

    const carriesNoFoot = (band) => !band?.xml.includes(FOOT_LEFT);
    failures +=
      check(
        `${label} keeps the head of the title page`,
        readBand(flat, 'header-first')?.xml.includes(TITLE_PAGE_HEAD),
        written,
      )
        ? 0
        : 1;
    failures +=
      check(
        `${label} keeps the foot off the title page`,
        carriesNoFoot(readBand(flat, 'footer-first')),
        written,
      )
        ? 0
        : 1;
    failures +=
      check(
        `${label} keeps the head of the even pages`,
        readBand(flat, 'header-left')?.xml.includes(BACK_HEAD),
        written,
      )
        ? 0
        : 1;
    failures +=
      check(
        `${label} keeps the foot off the even pages`,
        carriesNoFoot(readBand(flat, 'footer-left')),
        written,
      )
        ? 0
        : 1;

    // The file LibreOffice wrote is read again by this product.
    const backDir = path.join(outDir, 'back');
    mkdirSync(backDir, { recursive: true });
    const backBytes = convertToOdt(office, path.join(outDir, 'bands.fodt'), backDir);
    const { importOdtBuffer } = await import(`file://${codecs.odt}`);
    const { pageSetup, losses } = await importOdtBuffer(toArrayBuffer(backBytes), 'bands.odt');
    const read = JSON.stringify({
      first: pageSetup?.firstPage,
      even: pageSetup?.evenPage,
      losses,
    });
    console.log(`  …  read back:    ${read}`);
    failures +=
      check(
        `${label} — the bands come back from the file LibreOffice wrote`,
        pageSetup?.firstPage?.header?.left === TITLE_PAGE_HEAD &&
          pageSetup?.evenPage?.header?.left === BACK_HEAD &&
          pageSetup?.firstPage?.footer?.enabled === false &&
          pageSetup?.evenPage?.footer?.enabled === false &&
          pageSetup?.footer.left === FOOT_LEFT,
        read,
      )
        ? 0
        : 1;
  }
  return failures;
}
