/**
 * What an exported PDF draws where, and the strings it is made of: a page is
 * laid out from its top down and filled from the top, and the header row of a
 * table travels to every page the table continues on.
 */
import { describe, expect, it } from 'vitest';
import { exportPdfBytes } from '../src/core/pdf/exportPdf';
import { pdfTextString, toWinAnsiBytes } from '../src/core/pdf/fonts';
import type { PageSetup, TipTapNode } from '../src/types/document';

const text = (value: string): TipTapNode => ({ type: 'text', text: value });
const paragraph = (...content: TipTapNode[]): TipTapNode => ({ type: 'paragraph', content });
const heading = (level: number, value: string): TipTapNode => ({
  type: 'heading',
  attrs: { level },
  content: [text(value)],
});
const cell = (value: string, type = 'tableCell'): TipTapNode => ({
  type,
  content: [paragraph(text(value))],
});
const tableRow = (...content: TipTapNode[]): TipTapNode => ({ type: 'tableRow', content });
const table = (...rows: TipTapNode[]): TipTapNode => ({ type: 'table', content: rows });

/** A table with the given first row and `count` plain rows below it. */
function longTable(firstRow: TipTapNode[], count: number): TipTapNode {
  const rows = [tableRow(...firstRow)];
  for (let index = 1; index <= count; index += 1) {
    rows.push(tableRow(cell(`Zeile ${index}`), cell(`${index},00 €`)));
  }
  return table(...rows);
}

/** A4 with 20 mm on every side and a head and a foot on every page. */
const SETUP: PageSetup = {
  pageSize: 'A4',
  orientation: 'portrait',
  marginsMm: { top: 20, right: 20, bottom: 20, left: 20 },
  header: { enabled: true, left: 'Kopf links', right: '' },
  footer: { enabled: true, left: '', right: 'Fuss rechts' },
};
const PAGE_HEIGHT = 841.89;
const MARGIN = (20 * 72) / 25.4;
/** The height of the running head. */
const HEAD = 18;
/**
 * The range 0x80..0x9F of WinAnsi, one character per byte, written down from
 * the encoding table of the format. The five bytes the encoding leaves
 * undefined are marked with the control code of their number.
 */
const winAnsiRow =
  '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d' +
  '\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';

/** The file of a document, decoded so that every byte is one character. */
function exportDoc(content: TipTapNode[], title = 'Bericht'): Promise<string> {
  // Byte per character, whatever the engine does with "latin1": the standard
  // makes the label stand for windows-1252, this Node keeps the control codes
  // of Latin-1 — the assertions below read the raw WinAnsi bytes instead, so
  // they hold on both.
  return exportPdfBytes(title, { type: 'doc', content }, [], SETUP).then((bytes) =>
    Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''),
  );
}

/** Every text the pages draw, with the height of its baseline from the bottom edge. */
function drawnTexts(pdf: string): { text: string; y: number }[] {
  return [...pdf.matchAll(/1 0 0 1 [\d.-]+ ([\d.-]+) Tm \((.*)\) Tj ET\n/g)].map((match) => ({
    y: Number(match[1]),
    text: match[2],
  }));
}

/** The baseline of a text the page draws. */
function baselineOf(pdf: string, drawn: string): number {
  const found = drawnTexts(pdf).find((entry) => entry.text === drawn);
  if (!found) throw new Error(`"${drawn}" is not drawn`);
  return found.y;
}

/** The rectangles a page fills or frames, in the order of the file. */
function rectsOf(pdf: string, operator: 'f' | 'S'): { y: number; height: number }[] {
  const pattern = new RegExp(`[\\d.-]+ ([\\d.-]+) ([\\d.-]+) ([\\d.-]+) re ${operator}\\n`, 'g');
  return [...pdf.matchAll(pattern)].map((match) => ({ y: Number(match[1]), height: Number(match[3]) }));
}

/** The objects of the pages, in the order the document reads them. */
function pageNumbers(pdf: string): number[] {
  return [...pdf.matchAll(/(\d+) 0 obj\n<< \/Type \/Page \/Parent/g)].map((match) => Number(match[1]));
}

const count = (pdf: string, part: string): number => pdf.split(part).length - 1;

describe('the page of an exported PDF', () => {
  it('draws the running head above the text and the running foot below it', async () => {
    const pdf = await exportDoc([heading(1, 'Erster Teil'), paragraph(text('Erster Absatz'))]);

    const head = baselineOf(pdf, 'Kopf links');
    const body = baselineOf(pdf, 'Erster Absatz');
    const foot = baselineOf(pdf, 'Fuss rechts');

    // A PDF counts its heights from the bottom edge: the head is the highest text.
    expect(head).toBeCloseTo(PAGE_HEIGHT - MARGIN - 12, 1);
    expect(foot).toBeCloseTo(MARGIN + 5, 1);
    expect(head).toBeGreaterThan(body);
    expect(body).toBeGreaterThan(foot);
    expect(body).toBeLessThan(PAGE_HEIGHT - MARGIN - HEAD);
  });

  it('draws the rows of a table one below the other, the text inside its frame', async () => {
    const pdf = await exportDoc([
      table(
        tableRow(cell('Kopf A', 'tableHeader'), cell('Kopf B', 'tableHeader')),
        tableRow(cell('Zeile eins'), cell('Wert 1')),
        tableRow(cell('Zeile zwei'), cell('Wert 2')),
      ),
    ]);

    const frames = rectsOf(pdf, 'S');
    expect(frames).toHaveLength(6);
    const [first, second, third] = [frames[0], frames[2], frames[4]];
    // A row starts where the frame of the row above ends.
    expect(second.y + second.height).toBeLessThanOrEqual(first.y);
    expect(third.y + third.height).toBeLessThanOrEqual(second.y);

    const inside = (frame: { y: number; height: number }, drawn: string): boolean => {
      const baseline = baselineOf(pdf, drawn);
      return frame.y < baseline && baseline < frame.y + frame.height;
    };
    expect(inside(second, 'Zeile eins')).toBe(true);
    expect(inside(second, 'Wert 1')).toBe(true);
    expect(inside(third, 'Zeile zwei')).toBe(true);

    // The header row carries its tint.
    expect(rectsOf(pdf, 'f').map((rect) => rect.y)).toEqual([first.y, first.y]);
  });

  it('repeats the header row at the top of every page the table continues on', async () => {
    const pdf = await exportDoc([
      longTable([cell('Kopf A', 'tableHeader'), cell('Kopf B', 'tableHeader')], 120),
    ]);

    const pages = pageNumbers(pdf).length;
    expect(pages).toBeGreaterThan(2);
    expect(count(pdf, '(Kopf A) Tj')).toBe(pages);
    expect(count(pdf, '(Zeile 1) Tj')).toBe(1);

    // The header follows the running head on every page, and a row follows the header.
    const drawn = drawnTexts(pdf);
    drawn.forEach((entry, index) => {
      if (entry.text !== 'Kopf A') return;
      expect(drawn[index - 1].text).toBe('Kopf links');
      expect(drawn[index + 1].text).toBe('Kopf B');
      expect(drawn[index + 2].text).toMatch(/^Zeile \d+$/);
    });
  });

  it('does not repeat a first row that is not a header row', async () => {
    const plain = await exportDoc([longTable([cell('Erste Zelle'), cell('Wert 0')], 120)]);
    const mixed = await exportDoc([
      longTable([cell('Halbe Kopfzeile', 'tableHeader'), cell('Wert 0')], 120),
    ]);

    expect(pageNumbers(plain).length).toBeGreaterThan(2);
    expect(count(plain, '(Erste Zelle) Tj')).toBe(1);
    expect(count(mixed, '(Halbe Kopfzeile) Tj')).toBe(1);
  });
});

describe('the strings of an exported PDF', () => {
  it('writes the characters of WinAnsi as one byte each', async () => {
    const pdf = await exportDoc([paragraph(text('Grüße „bei uns“ – 12 €'))]);

    expect(pdf).toContain('(Gr\u00fc\u00dfe \x84bei uns\x93 \x96 12 \x80) Tj');
    expect(pdf).not.toContain('\xc3\xbc');
  });

  it('degrades a character outside WinAnsi to a question mark', async () => {
    const pdf = await exportDoc([paragraph(text('日本 und €'))]);

    expect(pdf).toContain('(?? und \x80) Tj');
    // The encoding has no glyph for a control character either.
    expect(toWinAnsiBytes('\u007f')).toEqual([0x3f]);
  });

  it('encodes every character of WinAnsi as its byte and nothing else', () => {
    for (let byte = 0x80; byte <= 0x9f; byte += 1) {
      const char = winAnsiRow[byte - 0x80];
      // A byte the encoding leaves undefined has no character of its own, so
      // its control code degrades like any character outside the table.
      const expected = char === String.fromCharCode(byte) ? 0x3f : byte;
      expect(toWinAnsiBytes(char), `byte ${byte.toString(16)}`).toEqual([expected]);
    }
    for (let code = 0xa0; code <= 0xff; code += 1) {
      expect(toWinAnsiBytes(String.fromCharCode(code))).toEqual([code]);
    }
  });

  it('writes a line of every special character of WinAnsi into the file byte for byte', async () => {
    const sample = [...winAnsiRow].filter((char) => char > '\u009f').join('') + 'Àéøÿ';
    const pdf = await exportDoc([paragraph(text(sample))]);
    const decoded = drawnTexts(pdf).map((entry) =>
      [...entry.text]
        .map((char) => (char < '\u00a0' ? winAnsiRow[char.charCodeAt(0) - 0x80] : char))
        .join(''),
    );

    expect(decoded).toContain(sample);
  });

  it('writes a title that is not plain ASCII as a UTF-16 string', async () => {
    const pdf = await exportDoc([heading(1, 'Bericht')], 'Monatsbericht „Grüße“');

    expect(pdf).toContain('/Title <FEFF004d006f006e0061007400730062006500720069006300680074');
    expect(pdfTextString('Grüße')).toBe('<FEFF0047007200fc00df0065>');
    expect(pdfTextString('Korb (leer)')).toBe('(Korb \\(leer\\))');
    expect(pdfTextString('\u{1F600}')).toBe('<FEFFd83dde00>');
    expect(pdfTextString('Bericht')).toBe('(Bericht)');
  });
});
