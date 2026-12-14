#!/usr/bin/env node
/**
 * scripts/office-roundtrip-proof.mjs — Office round-trip proof
 *
 * Exports documents with a running head and foot, opens the results with
 * LibreOffice and checks that the bands survived: the text, the live page
 * number and page count, and the tab stop that carries the right half of a
 * band to the right margin. The bands of the title page and of the even pages
 * (office-bands-proof.mjs) and the marks of tracked changes go the same way.
 *
 * The proof needs a LibreOffice binary. Without one it says so and exits 0 —
 * the CI runner has LibreOffice, a workstation without it is not a failure.
 *
 * With `--require` the skip is reported as such instead: the exit code 3 says
 * "this gate did not run", so a caller that has to know may not read a skipped
 * proof as a green one.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  bundleCodecs,
  check,
  convert,
  convertToOdt,
  findOfficeBinary,
} from './office-proof-lib.mjs';
import { proveOwnPageBands } from './office-bands-proof.mjs';

const TITLE = 'Office Round-Trip Proof';
const HEADER_LEFT = '{title}';
const HEADER_RIGHT = '{size}';
const FOOTER_LEFT = 'OpenWrite';
const FOOTER_RIGHT = 'Page {page} of {total}';

function buildDocument(paragraphs) {
  // A merged and a shaded cell: what a buyer sees when the export is opened
  // in Word or in LibreOffice Writer.
  const mergedTable = {
    type: 'table',
    content: [
      {
        type: 'tableRow',
        content: [
          {
            type: 'tableHeader',
            attrs: { colspan: 2 },
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Wide' }] }],
          },
          {
            type: 'tableHeader',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Third' }] }],
          },
        ],
      },
      {
        type: 'tableRow',
        content: [
          {
            type: 'tableCell',
            attrs: {
              rowspan: 2,
              background: '#F3F1EC',
              borderColor: '#1F5E4B',
              borderStyle: 'solid',
              borderWidth: '2px',
            },
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tall and shaded' }] }],
          },
          {
            type: 'tableCell',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'R1' }] }],
          },
        ],
      },
      {
        type: 'tableRow',
        content: [
          {
            type: 'tableCell',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'R2' }] }],
          },
        ],
      },
    ],
  };

  return {
    type: 'doc',
    content: [
      ...Array.from({ length: paragraphs }, (_, index) => ({
        type: 'paragraph',
        content: [{ type: 'text', text: `Paragraph ${index + 1} of the office round-trip proof.` }],
      })),
      mergedTable,
    ],
  };
}

const PAGE_SETUP = {
  pageSize: 'A4',
  orientation: 'portrait',
  marginsMm: { top: 18, right: 20, bottom: 18, left: 20 },
  header: { enabled: true, left: HEADER_LEFT, right: HEADER_RIGHT },
  footer: { enabled: true, left: FOOTER_LEFT, right: FOOTER_RIGHT },
};

const CHANGE_DATE = '2026-12-07T10:00:00.000Z';

/** The document of the redline section: two marked breaks, one inline insertion. */
function buildRedlineDocument() {
  const marked = (text, kind, changeId) => ({
    type: 'paragraph',
    attrs: {
      markChangeKind: kind,
      markChangeId: changeId,
      markChangeAuthor: 'Ada',
      markChangeDate: CHANGE_DATE,
    },
    content: [{ type: 'text', text }],
  });
  const plain = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });

  return {
    type: 'doc',
    content: [
      marked('Inserted break after this line.', 'insertion', 'c-ins-para'),
      plain('The left side of an inserted break.'),
      marked('Deleted break after this line.', 'deletion', 'c-del-para'),
      plain('The right side of a deleted break.'),
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'An inline ' },
          {
            type: 'text',
            text: 'addition',
            marks: [{ type: 'insertion', attrs: { changeId: 'c-ins-inline', author: 'Ada', date: CHANGE_DATE } }],
          },
          { type: 'text', text: ' in the middle.' },
        ],
      },
    ],
  };
}

const office = findOfficeBinary();
if (!office) {
  console.log('[office-proof] SKIPPED — no LibreOffice binary found (soffice / libreoffice).');
  // The exit code 3 is the "did not run" signal; 0 stays the "not a failure
  // on a machine without LibreOffice" signal.
  process.exit(process.argv.includes('--require') ? 3 : 0);
}

const workDir = mkdtempSync(path.join(tmpdir(), 'openwrite-office-'));
let failures = 0;

try {
  const codecs = await bundleCodecs();
  const { exportDocxBytes } = await import(`file://${codecs.docx}`);
  const { exportOdtBytes } = await import(`file://${codecs.odt}`);

  const doc = buildDocument(160);
  const docxPath = path.join(workDir, 'proof.docx');
  const odtPath = path.join(workDir, 'proof.odt');
  writeFileSync(docxPath, await exportDocxBytes(TITLE, doc, undefined, PAGE_SETUP));
  writeFileSync(odtPath, await exportOdtBytes(TITLE, doc, undefined, PAGE_SETUP));

  for (const [label, file] of [
    ['.docx', docxPath],
    ['.odt', odtPath],
  ]) {
    console.log(`[office-proof] ${label} — opening with ${office}`);
    const outDir = path.join(workDir, `converted-${label.slice(1)}`);
    mkdirSync(outDir, { recursive: true });
    const flat = convert(office, file, outDir);

    const head = flat.match(/<style:header>([\s\S]*?)<\/style:header>/)?.[1] ?? '';
    const foot = flat.match(/<style:footer>([\s\S]*?)<\/style:footer>/)?.[1] ?? '';
    // The page count an office suite resolves — the frozen export said 1.
    const resolvedCount = Number(/text:page-count[^>]*>\s*(\d+)\s*</.exec(foot)?.[1] ?? '0');

    failures += check(`${label} keeps the head text`, head.includes(TITLE), head.slice(0, 120)) ? 0 : 1;
    failures += check(`${label} keeps the foot text`, foot.includes(FOOTER_LEFT), foot.slice(0, 120)) ? 0 : 1;
    failures +=
      check(`${label} shows the live page number`, foot.includes('text:page-number'), foot.slice(0, 160)) ? 0 : 1;
    failures +=
      check(`${label} shows the live page count`, foot.includes('text:page-count'), foot.slice(0, 160)) ? 0 : 1;
    failures +=
      check(
        `${label} resolved the page count to the real document`,
        resolvedCount > 1,
        `page count resolved to ${resolvedCount}`,
      )
      ? 0
      : 1;
    failures +=
      check(
        `${label} keeps the right tab stop of the band`,
        /style:tab-stop[^>]*style:type="right"/.test(flat),
        'no right tab stop in the converted file',
      )
      ? 0
      : 1;
    // The merged and the shaded cell must survive the office suite: the spans
    // it reads back are what a buyer sees in Word or in Writer.
    failures +=
      check(
        `${label} keeps the merged column`,
        flat.includes('table:number-columns-spanned="2"'),
        'no columns-spanned="2" in the converted file',
      )
      ? 0
      : 1;
    failures +=
      check(
        `${label} keeps the merged row`,
        flat.includes('table:number-rows-spanned="2"'),
        'no rows-spanned="2" in the converted file',
      )
      ? 0
      : 1;
    failures +=
      check(
        `${label} keeps the cell shading`,
        /fo:background-color="#f3f1ec"/i.test(flat),
        'no cell shading in the converted file',
      )
      ? 0
      : 1;
    failures +=
      check(
        `${label} keeps the cell border`,
        /fo:border(?:-top|-bottom|-left|-right)?="[^"]*solid #1f5e4b"/i.test(flat),
        'no cell border in the converted file',
      )
      ? 0
      : 1;
  }

  // The title page and the backs of the sheets carry bands of their own: the
  // office suite has to show them where the document does.
  failures += await proveOwnPageBands({ office, workDir, codecs, exportDocxBytes, exportOdtBytes });

  // The marks of the paragraph breaks and one inline insertion travel through
  // a real LibreOffice round-trip: the office suite must keep the regions and
  // hand them back in a file of its own, which this product reads again.
  console.log('[office-proof] redlines — paragraph marks through LibreOffice');
  const redlinePath = path.join(workDir, 'redline.odt');
  writeFileSync(redlinePath, await exportOdtBytes(TITLE, buildRedlineDocument(), undefined, PAGE_SETUP));
  const redlineDir = path.join(workDir, 'converted-redline');
  mkdirSync(redlineDir, { recursive: true });
  const redlineFlat = convert(office, redlinePath, redlineDir);

  const regionCount = (redlineFlat.match(/<text:changed-region\b/g) ?? []).length;
  failures +=
    check(
      'the office suite keeps the change regions',
      regionCount >= 3,
      `${regionCount} regions in the converted file`,
    )
    ? 0
    : 1;
  const creatorCount = (redlineFlat.match(/<dc:creator>Ada<\/dc:creator>/g) ?? []).length;
  failures +=
    check(
      'the office suite keeps the author of every change',
      creatorCount >= 3,
      `${creatorCount} creators in the converted file`,
    )
    ? 0
    : 1;
  failures +=
    check(
      'the office suite keeps the region of a deleted break',
      redlineFlat.includes('<text:deletion>'),
      'no deletion region in the converted file',
    )
    ? 0
    : 1;
  failures +=
    check(
      'the office suite keeps the pair of an inserted break',
      redlineFlat.includes('<text:change-start') && redlineFlat.includes('<text:change-end'),
      'no change-start/change-end pair in the converted file',
    )
    ? 0
    : 1;

  const backDir = path.join(workDir, 'converted-back');
  mkdirSync(backDir, { recursive: true });
  const backBytes = convertToOdt(office, path.join(redlineDir, 'redline.fodt'), backDir);
  const { importOdtBuffer } = await import(`file://${codecs.odt}`);
  const { html } = await importOdtBuffer(
    backBytes.buffer.slice(backBytes.byteOffset, backBytes.byteOffset + backBytes.byteLength),
  );
  failures +=
    check(
      'the paragraph marks come back from the file LibreOffice wrote',
      html.includes('data-mark-kind="insertion"') && html.includes('data-mark-kind="deletion"'),
      html.slice(0, 200),
    )
    ? 0
    : 1;
  failures +=
    check(
      'the inline insertion comes back as an inline change',
      html.includes('<ins data-change-id='),
      html.slice(0, 200),
    )
    ? 0
    : 1;
} catch (error) {
  console.error(`[office-proof] FAIL — ${error instanceof Error ? error.message : String(error)}`);
  failures += 1;
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`[office-proof] FAIL — ${failures} check(s) failed`);
  process.exit(1);
}
console.log('[office-proof] PASS — the exported files keep their bands in the office suite');
