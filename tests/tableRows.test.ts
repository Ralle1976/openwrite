import { describe, expect, it } from 'vitest';
import { fittingRowCount, sliceTableRows, tableSliceWeight } from '../src/core/tableSlices';
import { isHeaderHtmlRow, splitTableRows, tableRowsWeight } from '../src/core/tableRows';

/** The head of a table the way the editor writes it: its width and a column for each column. */
const HEAD =
  '<table style="width: 300px;"><colgroup><col style="width: 100px;"><col style="width: 200px;"></colgroup>';
const cell = (text: string, tag = 'td'): string => `<${tag}>${text}</${tag}>`;
const row = (left: string, right: string, tag = 'td'): string => `<tr>${cell(left, tag)}${cell(right, tag)}</tr>`;
const headerRow = row('Head A', 'Head B', 'th');

/** A table the editor writes from its rows. */
const markup = (rows: string[]): string => `${HEAD}<tbody>${rows.join('')}</tbody></table>`;

/** A table with a proper header row in <thead>. */
const withHeader = (rows: string[]): string =>
  `${HEAD}<thead>${headerRow}</thead><tbody>${rows.join('')}</tbody></table>`;

const rows = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => row(`a${index}`, `b${index}`));

describe('The rows of a table as the paged preview reads them (AT-F30)', () => {
  it('gives each row its cells and its group, and the table its head', () => {
    const split = splitTableRows(markup([row('a', 'b'), row('c', 'd')]))!;

    expect(split.head).toBe(HEAD);
    expect(split.rows.map((tableRow) => tableRow.group)).toEqual(['tbody', 'tbody']);
    expect(split.rows[0].html).toBe(row('a', 'b'));
    expect(split.rows[0].openTag).toBe('<tr>');
    expect(split.rows[0].tail).toBe('</tr>');
    expect(split.rows[0].cells[0]).toEqual({
      tag: 'td',
      colspan: 1,
      rowspan: 1,
      attrs: [],
      openTag: '<td>',
      html: '<td>a</td>',
    });
  });

  it('keeps the spans and the attributes of a cell', () => {
    const split = splitTableRows(
      markup(['<tr><td colspan="2" rowspan="3" style="background-color: #f3f1ec;">Wide</td></tr>']),
    )!;
    const tableCell = split.rows[0].cells[0];

    expect(tableCell.colspan).toBe(2);
    expect(tableCell.rowspan).toBe(3);
    expect(tableCell.attrs.map((attr) => attr.name)).toEqual(['colspan', 'rowspan', 'style']);
    // A span that is no whole number from one up counts as one, the way a browser reads it.
    expect(splitTableRows(markup(['<tr><td rowspan="0">Zero</td><td rowspan="two">Two</td></tr>']))!.rows[0].cells.map((c) => c.rowspan)).toEqual([1, 1]);
  });

  it('takes a row for a header row only when every cell of it is a th', () => {
    const allTh = splitTableRows(markup([headerRow]))!.rows[0];
    const mixed = splitTableRows(markup([`<tr><th>Head</th><td>Body</td></tr>`]))!.rows[0];

    expect(isHeaderHtmlRow(allTh)).toBe(true);
    expect(isHeaderHtmlRow(mixed)).toBe(false);
    expect(isHeaderHtmlRow(splitTableRows(markup(['<tr></tr>']))!.rows[0])).toBe(false);
    expect(isHeaderHtmlRow(undefined)).toBe(false);
  });

  it('yields no rows for markup that does not close as a table', () => {
    expect(splitTableRows('<p>No table</p>')).toBeNull();
    expect(splitTableRows('</table>')).toBeNull();
    expect(splitTableRows('<table><tbody><tr><td>Open cell</td></tr>')).toBeNull();
    expect(splitTableRows('<table><tbody><tr><td>Open cell</td></tbody></table>')).toBeNull();
    expect(splitTableRows('<table><tbody></tbody></table>')).toBeNull();
    expect(splitTableRows('<table><tbody><tr></table>')).toBeNull();
  });

  it('leaves a table inside a cell to that cell', () => {
    const nested = '<td><table><tbody><tr><td>In</td></tr></tbody></table></td>';
    const split = splitTableRows(markup([`<tr>${nested}<td>Right</td></tr>`, row('c', 'd')]))!;

    expect(split.rows.length).toBe(2);
    expect(split.rows[0].cells[0].html).toBe(nested);
  });

  it('reads a tag the way the tokenizer does: a `>` in a value, a comment, raw text', () => {
    const quoted = '<td title="a > b">Quoted</td>';
    const commented = '<td><!-- </tr></table> --><style>a::after { content: "</table>"; }</style>Text</td>';
    const split = splitTableRows(markup([`<tr>${quoted}${commented}</tr>`, row('c', 'd')]))!;

    expect(split.rows.length).toBe(2);
    expect(split.rows[0].cells[0].openTag).toBe('<td title="a > b">');
    expect(split.rows[0].cells[1].html).toBe(commented);
  });

  it('reads tags in upper case', () => {
    const split = splitTableRows('<TABLE><TBODY><TR><TD>Shout</TD></TR></TBODY></TABLE>')!;

    expect(split.rows[0].cells[0].html).toBe('<TD>Shout</TD>');
  });

  it('weighs a table by its rows', () => {
    expect(tableRowsWeight(1)).toBe(4);
    expect(tableRowsWeight(2)).toBeCloseTo(4.2);
    expect(tableRowsWeight(21)).toBeCloseTo(44.1);
  });
});

describe('A page of a table that runs over more than one page (AT-F30)', () => {
  it('holds the rows of the page and no others; a continuation page opens with the header row', () => {
    const split = splitTableRows(withHeader(rows(4)))!;

    // table.rows array: [0]=header(thead), [1]=a0(tbody), [2]=a1, [3]=a2, [4]=a3
    // sliceTableRows(split, 0, 2): from=0, count=2 -> rows[0] + rows[1] = header + a0
    expect(sliceTableRows(split, 0, 2)).toBe(
      `${HEAD}<thead>${headerRow}</thead><tbody><tr><td>a0</td><td>b0</td></tr></tbody></table>`,
    );
    // Continuation slice (from=2, count=2): repeats header + rows[2], rows[3] = a1, a2
    expect(sliceTableRows(split, 2, 2)).toBe(
      `${HEAD}<thead>${headerRow}</thead><tbody>${rows(4).slice(1, 3).join('')}</tbody></table>`,
    );
  });

  it('opens a continuation page with no header row when the table has none', () => {
    const split = splitTableRows(markup(rows(4)))!;

    expect(sliceTableRows(split, 2, 2)).toBe(`${HEAD}<tbody>${rows(4).slice(2).join('')}</tbody></table>`);
  });

  it('keeps the row groups of a table that groups its rows', () => {
    const grouped = '<table><thead><tr><th>H</th></tr></thead><tbody><tr><td>a</td></tr><tr><td>b</td></tr><tr><td>c</td></tr></tbody></table>';
    const split = splitTableRows(grouped)!;

    expect(split.rows.map((tableRow) => tableRow.group)).toEqual(['thead', 'tbody', 'tbody', 'tbody']);
    // from=1 takes the first tbody row (a), with header repeated.
    expect(sliceTableRows(split, 1, 1)).toBe('<table><thead><tr><th>H</th></tr></thead><tbody><tr><td>a</td></tr></tbody></table>');
  });

  it('gives a row that a cell from the page before covers an empty cell with the look of that cell', () => {
    const tall = '<td rowspan="2" style="background-color: #f3f1ec;" data-background="#f3f1ec">Tall</td>';
    const split = splitTableRows(markup([`<tr>${tall}<td>Right</td></tr>`, '<tr><td>Below</td></tr>', '<tr><td>End</td></tr>']))!;
    const continuation = sliceTableRows(split, 1, 2);

    expect(continuation).toContain(
      '<tr><td style="background-color: #f3f1ec;" data-background="#f3f1ec" colspan="1" rowspan="1"></td><td>Below</td></tr>',
    );
    // The row after the one the cell covered gets no stand-in.
    expect(continuation).toContain('<tr><td>End</td></tr>');
  });

  it('counts the column a cell starts in past the columns cells above it cover', () => {
    const tall = '<td rowspan="3">Tall</td><td rowspan="2">Next</td>';
    const split = splitTableRows(markup([`<tr>${tall}<td>Right</td></tr>`, '<tr><td>Below</td></tr>', '<tr><td>Far</td><td>Last</td></tr>']))!;
    const continuation = sliceTableRows(split, 2, 1);

    expect(continuation).toContain('<tr><td colspan="1" rowspan="1"></td><td>Far</td><td>Last</td></tr>');
  });

  it('lets no cell of the slice reach past its last row', () => {
    const split = splitTableRows(markup(['<tr><td rowspan="5">Tall</td><td>a</td></tr>', '<tr><td>b</td></tr>', '<tr><td>c</td></tr>']))!;

    expect(sliceTableRows(split, 0, 2)).toContain('<td rowspan="2">Tall</td>');
    expect(sliceTableRows(split, 1, 2)).toContain('<td colspan="1" rowspan="2"></td>');
  });

  it('lets the repeated header row cover the rows it covered, as far as the slice reaches', () => {
    const split = splitTableRows(
      markup(['<tr><th rowspan="3">Head</th><th>Head B</th></tr>', '<tr><td>Below</td></tr>', '<tr><td>Last</td></tr>']),
    )!;
    const slice = sliceTableRows(split, 1, 1);

    expect(slice).toBe(`${HEAD}<tbody><tr><th rowspan="2">Head</th><th>Head B</th></tr><tr><td>Below</td></tr></tbody></table>`);
  });

  it('counts the rows a page has room for, the repeated header row and the notes included', () => {
    const split = splitTableRows(withHeader(rows(21)))!;
    const noNotes = Array<number>(22).fill(0);
    const heavyNote = noNotes.slice();
    heavyNote[19] = 3;

    // An A4 page holds a weight of 44; the table has a header row and 21 rows.
    expect(fittingRowCount(split, 0, 44, noNotes)).toBe(20);
    expect(fittingRowCount(split, 21, 44, noNotes)).toBe(1);
    expect(fittingRowCount(split, 21, 4, noNotes)).toBe(0);
    expect(fittingRowCount(split, 0, 44, heavyNote)).toBe(19);
    expect(tableSliceWeight(split, 0, 20, noNotes)).toBeCloseTo(42);
    expect(tableSliceWeight(split, 21, 1, noNotes)).toBeCloseTo(4.2);
  });
});
