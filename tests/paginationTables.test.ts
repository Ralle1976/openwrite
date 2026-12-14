import { describe, expect, it } from 'vitest';
import { paginateHtmlBlocks, type PaginatedSlice } from '../src/core/pagination';
import { PAGE_BREAK_HTML } from '../src/core/pageBreakMarker';

/** The head of a table the way the editor writes it: its width and a column for each column. */
const HEAD =
  '<table style="width: 300px;"><colgroup><col style="width: 100px;"><col style="width: 200px;"></colgroup>';
const cell = (text: string, tag = 'td'): string => `<${tag}>${text}</${tag}>`;
const row = (left: string, right: string, tag = 'td'): string => `<tr>${cell(left, tag)}${cell(right, tag)}</tr>`;
const headerRow = row('Head A', 'Head B', 'th');
const rows = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => row(`a${index}`, `b${index}`));

/** A table with a header row and `count` body rows. */
const table = (count: number): string => `${HEAD}<tbody>${headerRow}${rows(count).join('')}</tbody></table>`;
/** A slice of that table: `count` body rows from body row `from`, the header row in front. */
const slice = (count: number, from = 0): string =>
  `${HEAD}<tbody>${headerRow}${rows(count + from).slice(from).join('')}</tbody></table>`;

const paragraph = (text: string): string => `<p>${text}</p>`;
/** A reference to a note and the notes section that holds the note. */
const reference = (id: string): string =>
  `<sup class="ow-footnote-ref" data-footnote-id="${id}" data-footnote-kind="footnote">1</sup>`;
const notesSection = (id: string, text: string): string =>
  `<div class="ow-footnotes" data-ow-footnotes="true"><div class="ow-footnote" data-footnote-id="${id}" data-footnote-kind="footnote"><p>${text}</p></div></div>`;

const rowCount = (page: PaginatedSlice): number => (page.htmlBlocks.join('').match(/<tr\b/gi) ?? []).length;

describe('A table too heavy for a page in the paged preview (AT-F30)', () => {
  it('leaves a table that fits a page in one piece, as before', () => {
    const blocks = [paragraph('Intro'), table(10), paragraph('Outro')];
    const pages = paginateHtmlBlocks(blocks, 'A4');

    expect(pages.length).toBe(1);
    expect(pages[0].htmlBlocks).toEqual(blocks);
  });

  it('moves a table that fits a page but not the rest of its page whole to the next page', () => {
    const pages = paginateHtmlBlocks(
      [...Array<string>(28).fill(paragraph('')), table(10)],
      'A4',
    );

    expect(pages.length).toBe(2);
    expect(pages[0].htmlBlocks.length).toBe(28);
    expect(pages[1].htmlBlocks).toEqual([table(10)]);
  });

  it('cuts the table between its rows and opens every page after the first with the header row', () => {
    const pages = paginateHtmlBlocks([table(30)], 'A4');

    // A4 maxWeightPerPage = 44, TABLE_ROW_WEIGHT = 2.1
    // Max rows per page: floor(44 / 2.1) = 20 rows (including header)
    // table(30) = header + 30 body rows = 31 rows total
    // Page 1: 20 rows (header + 19 body: a0-a18) = slice(19)
    // Page 2: 11 rows (header + 10 body: a19-a29) = slice(11, 19)
    expect(pages.length).toBe(2);
    expect(pages[0].htmlBlocks).toEqual([slice(19)]);
    expect(pages[1].htmlBlocks).toEqual([slice(11, 19)]);
  });

  it('opens the continuation page with no header row when the table has none', () => {
    const noHeader = `${HEAD}<tbody>${rows(30).join('')}</tbody></table>`;
    const pages = paginateHtmlBlocks([noHeader], 'A4');

    // 30 body rows, no header. 20 rows on page 1, 10 on page 2.
    expect(pages.length).toBe(2);
    expect(pages[1].htmlBlocks).toEqual([`${HEAD}<tbody>${rows(30).slice(20).join('')}</tbody></table>`]);
    expect(rowCount(pages[1])).toBe(10);
  });

  it('starts the first slice on the page the table begins on', () => {
    const pages = paginateHtmlBlocks([paragraph('Intro'), table(21)], 'A4');

    // paragraph('Intro') ~1.95 weight, remaining ~42.05
    // Table slice: max 20 rows (42 weight)
    // table(21) = header + 21 body = 22 rows
    // Page 1: Intro + 20 table rows (header + 19 body) = slice(19)
    // Page 2: remaining 2 body rows + repeated header = 3 rows = slice(2, 19)
    expect(pages.length).toBe(2);
    expect(pages[0].htmlBlocks).toEqual([paragraph('Intro'), slice(19)]);
    expect(pages[1].htmlBlocks).toEqual([slice(2, 19)]);
  });

  it('starts the table on a fresh page after a manual page break', () => {
    const pages = paginateHtmlBlocks([paragraph('Intro'), PAGE_BREAK_HTML, table(21)], 'A4');

    // Page 1: Intro
    // Page 2: table starts fresh, 20 rows (header + 19 body) = slice(19)
    // Page 3: remaining 2 body rows + repeated header = 3 rows = slice(2, 19)
    expect(pages.length).toBe(3);
    expect(pages[0].htmlBlocks).toEqual([paragraph('Intro')]);
    expect(pages[1].htmlBlocks).toEqual([slice(19)]);
    expect(pages[2].htmlBlocks).toEqual([slice(2, 19)]);
  });

  it('keeps a heading with the first slice of the table that follows it', () => {
    // lead weight = 36.65, h3 weight = 3.2, total = 39.85
    // Remaining on page 1 = 4.15 < 4.2 (min table slice with header)
    // So table moves to page 2.
    // Page 2: h3 (3.2) + table slice. Remaining = 40.8.
    // Max table rows = floor(40.8 / 2.1) = 19 rows (header + 18 body) = slice(18)
    const lead = [
      ...Array<string>(5).fill(paragraph('Intro')),
      ...Array<string>(17).fill(paragraph('')),
      paragraph('x'.repeat(83)),
    ];
    const pages = paginateHtmlBlocks([...lead, '<h3>H</h3>', table(30)], 'A4');

    expect(pages[0].htmlBlocks).toEqual(lead);
    expect(pages[1].htmlBlocks[0]).toBe('<h3>H</h3>');
    expect(pages[1].htmlBlocks[1]).toBe(slice(18));
  });

  it('keeps a table it cannot read in one piece', () => {
    const unreadable = `${HEAD}<tbody><tr><td>Open cell${rows(30).join('')}</tbody></table>`;
    const pages = paginateHtmlBlocks([paragraph('Intro'), unreadable], 'A4');

    expect(pages.length).toBe(2);
    expect(pages[1].htmlBlocks).toEqual([unreadable]);
  });

  it('puts the note of a row on the page the row is on', () => {
    const lastRow = `<tr>${cell(`Last${reference('fn1')}`)}${cell('b20')}</tr>`;
    const withNote = `${HEAD}<tbody>${headerRow}${rows(20).join('')}${lastRow}</tbody></table>`;
    const pages = paginateHtmlBlocks([withNote, notesSection('fn1', 'A note.')], 'A4');

    expect(pages.length).toBe(2);
    expect(pages[0].notes.length).toBe(0);
    expect(pages[1].notes.length).toBe(1);
    expect(pages[1].htmlBlocks[0]).toContain(lastRow);
  });

  it('gives a row whose note is taller than a page a page of its own and moves on', () => {
    const heavyRow = `<tr>${cell(`Heavy${reference('fn1')}`)}${cell('b1')}</tr>`;
    const withHeavyNote = `${HEAD}<tbody>${headerRow}${rows(1).join('')}${heavyRow}${rows(1).join('')}</tbody></table>`;
    const pages = paginateHtmlBlocks([withHeavyNote, notesSection('fn1', 'x'.repeat(3000))], 'A4');

    expect(pages.length).toBe(3);
    expect(pages[1].notes.length).toBe(1);
    expect(pages[1].htmlBlocks[0]).toContain(heavyRow);
    // Three body rows, the header row and the header again on the two pages after the first.
    expect(pages.reduce((sum, page) => sum + rowCount(page), 0)).toBe(3 + 3);
  });

  it('cuts by the room of the paper: an A5 page holds fewer rows', () => {
    const pages = paginateHtmlBlocks([table(12)], 'A5');

    // A5 maxWeightPerPage = 20, TABLE_ROW_WEIGHT = 2.1
    // Max rows = floor(20 / 2.1) = 9 rows (header + 8 body)
    // table(12) = header + 12 body = 13 rows
    // Page 1: 9 rows (header + 8 body: a0-a7)
    // Page 2: 5 rows (header + 4 body: a8-a11)
    expect(pages.length).toBe(2);
    expect(rowCount(pages[0])).toBe(9);
    expect(rowCount(pages[1])).toBe(5);
  });
});
