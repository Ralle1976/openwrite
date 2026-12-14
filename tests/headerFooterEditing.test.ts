import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportDocxBytes } from '../src/core/docxCodec';
import { exportOdtBytes } from '../src/core/odtCodec';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import {
  bandCaretFromText,
  bandDeletionRange,
  fitBandText,
  insertBandToken,
  moveBandCaret,
  snapBandSelection,
  withBandValue,
} from '../src/core/headerFooterEditing';
import {
  MAX_HEADER_FOOTER_LENGTH,
  findHeaderFooterTokens,
  formatHeaderFooterText,
  headerFooterTokenAt,
  isBandTemplateTooLong,
  sanitizeBandTemplate,
  splitHeaderFooterTemplate,
  type HeaderFooterContext,
} from '../src/core/headerFooterTemplate';
import { DEFAULT_PAGE_SETUP, normalizePageSetup } from '../src/core/pageSetup';
import type { PageSetup } from '../src/types/document';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** The markup of one band inside the ODT master page. */
function odtBand(stylesXml: string, tag: 'header' | 'footer'): string {
  const open = stylesXml.indexOf(`<style:${tag}>`);
  const close = stylesXml.indexOf(`</style:${tag}>`);
  return stylesXml.slice(open, close);
}

// Everything a hostile file or a slips-of-the-paste could bring into a band.
const MARKUP_HALF = '<b>Bold</b> &amp; {foo}';
const URL_HALF = 'javascript:alert(1)';
const SETUP: PageSetup = normalizePageSetup({
  ...DEFAULT_PAGE_SETUP,
  header: { enabled: true, left: MARKUP_HALF, right: URL_HALF },
  footer: { enabled: true, left: 'OpenWrite', right: '{page} of {total}' },
});

const CONTEXT: HeaderFooterContext = {
  title: 'Report',
  page: 1,
  total: 12,
  pageSize: 'A4',
  orientation: 'portrait',
  date: '2026-12-06',
};
const FOOTER = 'Page {page} of {total}';

describe('A half follows one rule set wherever it is changed (AT-E18)', () => {
  it('turns line breaks into single spaces and drops control characters', () => {
    expect(sanitizeBandTemplate('First\r\nSecond')).toBe('First Second');
    expect(sanitizeBandTemplate('First \n\n Second')).toBe('First Second');
    expect(sanitizeBandTemplate(`First\u2028Second\u2029Third`)).toBe('First Second Third');
    // The tab among them: it would push the half onto the tab stop of the right half.
    expect(sanitizeBandTemplate('A\tB\u0000C\u001bD\u0085E\u007f')).toBe('ABCDE');
    // A bidi override would reorder the line on paper.
    expect(sanitizeBandTemplate('A\u202EgdB')).toBe('AgdB');
  });

  it('changes nothing else', () => {
    const template = '  Keep  spacing & {foo} <b> &amp;  ';
    expect(sanitizeBandTemplate(template)).toBe(template);
  });

  it('counts 200 characters, never 200 code units, and cuts none in two', () => {
    const full = `${'a'.repeat(199)}😀`;
    expect(sanitizeBandTemplate(full)).toBe(full);
    expect(sanitizeBandTemplate(`${full}b`)).toBe(full);
    expect(sanitizeBandTemplate('😀'.repeat(150))).toBe('😀'.repeat(150));
    expect(sanitizeBandTemplate('😀'.repeat(207))).toBe('😀'.repeat(200));
    expect(sanitizeBandTemplate('a'.repeat(250))).toHaveLength(MAX_HEADER_FOOTER_LENGTH);

    expect(isBandTemplateTooLong(full)).toBe(false);
    expect(isBandTemplateTooLong(`${full}b`)).toBe(true);
    // Line breaks count as the spaces they become.
    expect(isBandTemplateTooLong('a\n'.repeat(150))).toBe(true);
  });

  it('cuts a longer value a stored session or an imported file brings', () => {
    const setup = normalizePageSetup({
      header: { enabled: true, left: 'x'.repeat(260), right: 'a\nb' },
    });

    expect(setup.header.left).toBe('x'.repeat(MAX_HEADER_FOOTER_LENGTH));
    expect(setup.header.right).toBe('a b');
    // The bands that are not given come from the defaults, cut the same way.
    expect(setup.footer.right).toBe(DEFAULT_PAGE_SETUP.footer.right);
  });

  it('knows one grammar for the page, the fields and every format writer', () => {
    // Only known token names in single or double braces are tokens.
    for (const text of ['{ page }', '{title', '{foo}', '{pageNumber}', '{{page}']) {
      expect(findHeaderFooterTokens(text)).toEqual([]);
      expect(formatHeaderFooterText(text, CONTEXT)).toBe(text);
    }
    // The name of a token does not depend on the case it was typed in.
    expect(formatHeaderFooterText('{PAGE}/{Total}', CONTEXT)).toBe('1/12');
    expect(findHeaderFooterTokens('{Page} {TOTAL}')).toEqual([
      { start: 0, end: 6, token: 'page' },
      { start: 7, end: 14, token: 'total' },
    ]);
    // Double-brace tokens (`{{page}}`, `{{pages}}`, `{{date}}`) are supported directly.
    expect(formatHeaderFooterText('{{page}} / {{pages}}', CONTEXT)).toBe('1 / 12');
    expect(headerFooterTokenAt('{page} of {total}', 3)).toEqual({ start: 0, end: 6, token: 'page' });
    expect(headerFooterTokenAt('{page} of {total}', 0)).toBeNull();
    expect(headerFooterTokenAt('{page} of {total}', 6)).toBeNull();
    expect(headerFooterTokenAt('{pageNumber}', 5)).toBeNull();
  });

  it('fills a template in one pass, so a title that looks like a token stays text', () => {
    const context = { ...CONTEXT, title: 'Plan {page}' };

    expect(formatHeaderFooterText('{title} – {page}/{total}', context)).toBe('Plan {page} – 1/12');
    expect(splitHeaderFooterTemplate('{title} – {page}/{total}', context)).toEqual([
      { kind: 'text', text: 'Plan {page} – ' },
      { kind: 'page' },
      { kind: 'text', text: '/' },
      { kind: 'total' },
    ]);
    expect(formatHeaderFooterText('{size} {date}', CONTEXT)).toBe('A4 2026-12-06');
  });

  it('maps a click in the shown text to a place in the template', () => {
    // The footer shows "Page 1 of 12".
    expect(bandCaretFromText(FOOTER, 5, CONTEXT)).toBe(5);
    expect(bandCaretFromText(FOOTER, 6, CONTEXT)).toBe(11);
    expect(bandCaretFromText(FOOTER, 0, CONTEXT)).toBe(0);
    expect(bandCaretFromText(FOOTER, 12, CONTEXT)).toBe(FOOTER.length);
    expect(bandCaretFromText(FOOTER, 99, CONTEXT)).toBe(FOOTER.length);
    // A two-digit number has no boundary inside it: the nearer edge wins.
    const twoDigits = { ...CONTEXT, page: 10 };
    expect(bandCaretFromText(FOOTER, 6, twoDigits)).toBe(5);
    expect(bandCaretFromText(FOOTER, 7, twoDigits)).toBe(11);
    // A token at the start of the half: the first boundary is its own.
    expect(bandCaretFromText('{title} draft', 0, CONTEXT)).toBe(0);
    expect(bandCaretFromText('{title} draft', 6, CONTEXT)).toBe(7);
  });

  it('never leaves the caret inside a token', () => {
    expect(snapBandSelection(FOOTER, 7, 7)).toEqual({ start: 5, end: 5 });
    expect(snapBandSelection(FOOTER, 9, 9)).toEqual({ start: 11, end: 11 });
    expect(snapBandSelection(FOOTER, 3, 3)).toEqual({ start: 3, end: 3 });
    // A selection grows until both of its ends lie beside whole tokens.
    expect(snapBandSelection(FOOTER, 2, 9)).toEqual({ start: 2, end: 11 });
    expect(snapBandSelection(FOOTER, 17, 13)).toEqual({ start: 13, end: 22 });
    expect(snapBandSelection(FOOTER, 1, 3)).toEqual({ start: 1, end: 3 });
    expect(snapBandSelection(FOOTER, 22, 22)).toEqual({ start: 22, end: 22 });
  });

  it('lets the arrow keys step over a token as over one character', () => {
    expect(moveBandCaret(FOOTER, 11, -1)).toBe(5);
    expect(moveBandCaret(FOOTER, 5, 1)).toBe(11);
    expect(moveBandCaret(FOOTER, 5, -1)).toBe(4);
    expect(moveBandCaret(FOOTER, 4, 1)).toBe(5);
    expect(moveBandCaret(FOOTER, 22, 1)).toBe(22);
    expect(moveBandCaret(FOOTER, 0, -1)).toBe(0);
    // A character outside the basic plane is one step as well.
    expect(moveBandCaret('a😀b', 3, -1)).toBe(1);
    expect(moveBandCaret('a😀b', 1, 1)).toBe(3);
  });

  it('deletes a token whole and otherwise leaves the key to the browser', () => {
    // Backspace behind a token, Delete in front of it.
    expect(bandDeletionRange(FOOTER, { start: 11, end: 11 }, 'character', -1)).toEqual({ start: 5, end: 11 });
    expect(bandDeletionRange(FOOTER, { start: 5, end: 5 }, 'character', 1)).toEqual({ start: 5, end: 11 });
    expect(bandDeletionRange(FOOTER, { start: 4, end: 4 }, 'character', -1)).toBeNull();
    expect(bandDeletionRange(FOOTER, { start: 12, end: 12 }, 'character', 1)).toBeNull();
    // A selection lies beside whole tokens already.
    expect(bandDeletionRange(FOOTER, { start: 3, end: 8 }, 'character', -1)).toBeNull();
  });

  it('deletes by word without cutting a token', () => {
    expect(bandDeletionRange(FOOTER, { start: 22, end: 22 }, 'word', -1)).toEqual({ start: 15, end: 22 });
    expect(bandDeletionRange(FOOTER, { start: 11, end: 11 }, 'word', -1)).toEqual({ start: 5, end: 11 });
    expect(bandDeletionRange(FOOTER, { start: 15, end: 15 }, 'word', 1)).toEqual({ start: 15, end: 22 });
    // A word that runs into a token takes the token with it.
    expect(bandDeletionRange('x{page}y', { start: 7, end: 7 }, 'word', -1)).toEqual({ start: 0, end: 7 });
    // Behind spaces only the spaces go; at the start nothing is left to take.
    expect(bandDeletionRange('a  {page}', { start: 3, end: 3 }, 'word', -1)).toEqual({ start: 1, end: 3 });
    expect(bandDeletionRange(FOOTER, { start: 0, end: 0 }, 'word', -1)).toEqual({ start: 0, end: 0 });
    // A selection is deleted as it is.
    expect(bandDeletionRange(FOOTER, { start: 5, end: 11 }, 'word', -1)).toBeNull();
  });

  it('lets an inserted token replace the selection and leave the caret behind it', () => {
    // A typed page number gives way to the field.
    expect(insertBandToken('Page 1 of', { start: 5, end: 6 }, 'page')).toEqual({
      template: 'Page {page} of',
      caret: 11,
      inserted: true,
    });
    // In the middle of a word the token splits the word.
    expect(insertBandToken('Report', { start: 3, end: 3 }, 'page')).toEqual({
      template: 'Rep{page}ort',
      caret: 9,
      inserted: true,
    });
    expect(insertBandToken('Page {page} of ', { start: 15, end: 15 }, 'total')).toEqual({
      template: 'Page {page} of {total}',
      caret: 22,
      inserted: true,
    });
  });

  it('leaves a token out that does not fit, because a cut token would turn into text', () => {
    const roomForOne = 'a'.repeat(193);

    expect(insertBandToken(roomForOne, { start: 0, end: 0 }, 'total')).toEqual({
      template: `{total}${roomForOne}`,
      caret: 7,
      inserted: true,
    });
    expect(insertBandToken(roomForOne, { start: roomForOne.length, end: roomForOne.length }, 'total')).toEqual({
      template: `${roomForOne}{total}`,
      caret: MAX_HEADER_FOOTER_LENGTH,
      inserted: true,
    });

    const full = 'a'.repeat(MAX_HEADER_FOOTER_LENGTH);
    expect(insertBandToken(full, { start: 0, end: 0 }, 'total')).toEqual({ template: full, caret: 0, inserted: false });
    // Counted in characters: an emoji is one, and a replaced selection makes room.
    expect(insertBandToken('😀'.repeat(193), { start: 0, end: 0 }, 'title').inserted).toBe(true);
    expect(insertBandToken(full, { start: 0, end: 6 }, 'page').inserted).toBe(true);
  });

  it('cuts pasted and dropped text to one line and to what fits', () => {
    expect(fitBandText('ab', { start: 1, end: 1 }, 'x\ny')).toEqual({ text: 'x y', cut: false });
    expect(fitBandText('Report', { start: 0, end: 0 }, 'A\tB')).toEqual({ text: 'AB', cut: false });
    expect(fitBandText('a'.repeat(198), { start: 0, end: 0 }, 'bcd')).toEqual({ text: 'bc', cut: true });
    expect(fitBandText('a'.repeat(MAX_HEADER_FOOTER_LENGTH), { start: 0, end: 0 }, 'b')).toEqual({
      text: '',
      cut: true,
    });
    expect(fitBandText('a'.repeat(199), { start: 0, end: 0 }, '😀😀')).toEqual({ text: '😀', cut: true });
    // What a replaced selection frees is room for the pasted text.
    expect(fitBandText('a'.repeat(MAX_HEADER_FOOTER_LENGTH), { start: 0, end: 6 }, 'bcdefg')).toEqual({
      text: 'bcdefg',
      cut: false,
    });
  });

  it('changes one half and leaves the other half, the other band and the page untouched', () => {
    const base = normalizePageSetup();
    const next = withBandValue(base, 'header', 'left', 'A\nB');

    expect(next.header).toEqual({ enabled: true, left: 'A B', right: base.header.right });
    expect(next.header.right).toBe(base.header.right);
    expect(next.footer).toBe(base.footer);
    expect(next.marginsMm).toBe(base.marginsMm);
    expect(next.pageSize).toBe(base.pageSize);
    expect(next.orientation).toBe(base.orientation);
    expect(base.header.left).toBe('{title}');
  });
});

describe('A band edited on the page leaves the file as Page Setup would (AT-F16)', () => {
  it('writes the text of a half as characters into the .docx header', async () => {
    const bytes = await exportDocxBytes('My Report', DEFAULT_DOCUMENT_CONTENT, undefined, SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const headerXml = await zip.file('word/header1.xml')!.async('string');

    expect(headerXml).toContain('&lt;b&gt;Bold&lt;/b&gt; &amp;amp; {foo}');
    // Markup stays characters: no bold run, no entity other than the escaping.
    expect(headerXml).not.toMatch(/<w:b\s*\/>/);
    // A URL stays characters: the header gets no link.
    expect(headerXml).toContain(URL_HALF);
    expect(headerXml).not.toContain('<w:hyperlink');
    const headerRels = zip.file('word/_rels/header1.xml.rels');
    expect(headerRels ? await headerRels.async('string') : '').not.toContain('hyperlink');

    const footerXml = await zip.file('word/footer1.xml')!.async('string');
    expect(footerXml).toContain('<w:instrText xml:space="preserve">PAGE</w:instrText>');
    expect(footerXml).toContain('<w:instrText xml:space="preserve">NUMPAGES</w:instrText>');
  });

  it('writes a title that looks like a token as text, not as a page field', async () => {
    const setup = normalizePageSetup({
      ...DEFAULT_PAGE_SETUP,
      header: { enabled: true, left: '{title}', right: '{page}' },
    });

    const docx = await JSZip.loadAsync(
      toArrayBuffer(await exportDocxBytes('Plan {page}', DEFAULT_DOCUMENT_CONTENT, undefined, setup)),
    );
    const headerXml = await docx.file('word/header1.xml')!.async('string');
    expect(headerXml).toContain('Plan {page}');
    expect(headerXml.match(/<w:instrText/g)).toHaveLength(1);

    const odt = await JSZip.loadAsync(
      toArrayBuffer(await exportOdtBytes('Plan {page}', DEFAULT_DOCUMENT_CONTENT, undefined, setup)),
    );
    const header = odtBand(await odt.file('styles.xml')!.async('string'), 'header');
    expect(header).toContain('Plan {page}');
    expect(header.match(/<text:page-number/g)).toHaveLength(1);
  });

  it('writes the text of a half as characters into the .odt band', async () => {
    const bytes = await exportOdtBytes('My Report', DEFAULT_DOCUMENT_CONTENT, undefined, SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const stylesXml = await zip.file('styles.xml')!.async('string');
    const header = odtBand(stylesXml, 'header');

    expect(header).toContain('&lt;b&gt;Bold&lt;/b&gt; &amp;amp; {foo}');
    expect(header).toContain(URL_HALF);
    expect(header).not.toContain('<text:span');
    expect(header).not.toContain('<text:a ');
    expect(odtBand(stylesXml, 'footer')).toContain('<text:page-number text:select-page="current"/>');
  });

  it('exports a half that was cut to the length limit as it was cut', async () => {
    const cut = 'y'.repeat(MAX_HEADER_FOOTER_LENGTH);
    const setup = normalizePageSetup({
      ...SETUP,
      footer: { enabled: true, left: 'OpenWrite', right: `${cut}y` },
    });

    const docx = await JSZip.loadAsync(
      toArrayBuffer(await exportDocxBytes('My Report', DEFAULT_DOCUMENT_CONTENT, undefined, setup)),
    );
    const footerXml = await docx.file('word/footer1.xml')!.async('string');
    expect(footerXml).toContain(cut);
    expect(footerXml).not.toContain(`${cut}y`);

    const odt = await JSZip.loadAsync(
      toArrayBuffer(await exportOdtBytes('My Report', DEFAULT_DOCUMENT_CONTENT, undefined, setup)),
    );
    const footer = odtBand(await odt.file('styles.xml')!.async('string'), 'footer');
    expect(footer).toContain(cut);
    expect(footer).not.toContain(`${cut}y`);
  });
});
