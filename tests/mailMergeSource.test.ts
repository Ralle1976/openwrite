/**
 * Reading the source of the mail merge (`AT-F34`): a CSV per RFC 4180 or a
 * JSON array, the reasons an import ends, and the caps checked before a source
 * is read. Everything happens in memory — nothing leaves the machine.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  MERGE_MAX_BYTES,
  MERGE_MAX_RECORDS,
  MergeSourceError,
  parseMergeSource,
  readMergeSourceFile,
  type MergeSourceType,
} from '../src/core/mailMergeSource';

/** Why a source ended the import. */
function failureOf(
  source: string,
  type: MergeSourceType = 'csv',
): { code: string; vars: Record<string, string | number> } {
  try {
    parseMergeSource(source, type);
  } catch (error) {
    if (error instanceof MergeSourceError) return { code: error.code, vars: error.vars };
    throw error;
  }
  throw new Error('The source was read.');
}

describe('reading a CSV source', () => {
  it('reads a file per RFC 4180: quoted fields, escaped quotes, commas and semicolons inside a field', () => {
    const source = parseMergeSource(
      'name,city,note\n"Anna, MA",Berlin,"say ""hi"""\nMax,München,"comma, semicolon; ok"',
      'csv',
    );
    expect(source.fieldNames).toEqual(['name', 'city', 'note']);
    expect(source.records).toEqual([
      { name: 'Anna, MA', city: 'Berlin', note: 'say "hi"' },
      { name: 'Max', city: 'München', note: 'comma, semicolon; ok' },
    ]);
    expect(source.sourceType).toBe('csv');
  });

  it('keeps the line breaks of a quoted field, in a file with LF, CRLF or CR line ends', () => {
    const files = [
      ['name,note\nAnna,"first\nsecond"\nMax,plain', 'first\nsecond'],
      ['name,note\r\nAnna,"first\r\nsecond"\r\nMax,plain\r\n', 'first\r\nsecond'],
      ['name,note\rAnna,"first\rsecond"\rMax,plain', 'first\rsecond'],
    ] as const;
    for (const [file, note] of files) {
      expect(parseMergeSource(file, 'csv').records).toEqual([
        { name: 'Anna', note },
        { name: 'Max', note: 'plain' },
      ]);
    }
  });

  it('strips a UTF-8 BOM, skips empty lines and reads a last record without a line break', () => {
    expect(parseMergeSource('\uFEFFname\n\nAnna\n\n\nMax', 'csv').records).toEqual([
      { name: 'Anna' },
      { name: 'Max' },
    ]);
    expect(parseMergeSource('\uFEFF[{"name":"Anna"}]', 'json').records).toEqual([{ name: 'Anna' }]);
  });

  it('ends the import for a header row that cannot name fields', () => {
    expect(failureOf('name,,city\nA,b,c')).toEqual({ code: 'emptyField', vars: { column: 2 } });
    expect(failureOf('name,name\nA,b')).toEqual({ code: 'duplicateField', vars: { name: 'name' } });
    expect(failureOf('E-Mail,city')).toEqual({ code: 'invalidField', vars: { name: 'E-Mail' } });
    expect(failureOf(' ,name')).toEqual({ code: 'invalidField', vars: { name: ' ' } });
  });

  it('names the semicolon instead of guessing a delimiter', () => {
    expect(failureOf('name;city\nAnna;Berlin')).toEqual({ code: 'semicolonHeader', vars: {} });
    expect(failureOf('name,city\nAnna;Berlin')).toEqual({ code: 'semicolonRow', vars: { row: 2 } });
    // A semicolon inside quotes is data.
    expect(parseMergeSource('name,city\n"Anna; Berlin",x', 'csv').records[0].name).toBe('Anna; Berlin');
  });

  it('names the line of the file a record starts at when its field count does not fit the header', () => {
    expect(failureOf('name,city\nAnna')).toEqual({
      code: 'rowLength',
      vars: { row: 2, fields: 1, expected: 2 },
    });
    expect(failureOf('name,city\nAnna,Berlin,extra')).toEqual({
      code: 'rowLength',
      vars: { row: 2, fields: 3, expected: 2 },
    });
    expect(failureOf('name,city\r\nAnna,Berlin\r\nMax')).toEqual({
      code: 'rowLength',
      vars: { row: 3, fields: 1, expected: 2 },
    });
    // A field of the record before carries line breaks of its own: a record is not a line.
    expect(failureOf('name,city\nAnna,"Berlin\nMitte"\nMax')).toEqual({
      code: 'rowLength',
      vars: { row: 4, fields: 1, expected: 2 },
    });
  });

  it('makes every name of the header a field of its own, the ones an object owns included', () => {
    const [record] = parseMergeSource('constructor,__proto__,toString\na,b,c', 'csv').records;
    expect(Object.keys(record)).toEqual(['constructor', '__proto__', 'toString']);
    expect(Object.getPrototypeOf(record)).toBe(Object.prototype);
    expect(record.__proto__).toBe('b');
    expect(record.toString).toBe('c');
  });

  it('ends the import of a file that carries no header row', () => {
    expect(failureOf('')).toEqual({ code: 'empty', vars: {} });
    expect(failureOf('\n\n')).toEqual({ code: 'empty', vars: {} });
  });

  it('ends the import of a header row that no record follows', () => {
    // A source without a record would leave the navigator on "Record 0 of 0"
    // and no export could name a file.
    expect(failureOf('name,city')).toEqual({ code: 'noRecords', vars: {} });
    expect(failureOf('name,city\n')).toEqual({ code: 'noRecords', vars: {} });
    expect(failureOf('name,city\n\n\n')).toEqual({ code: 'noRecords', vars: {} });
  });

  it('stops at the record over the cap, before the rest of the file is read', () => {
    const rows = (count: number) => Array.from({ length: count }, () => 'x').join('\n');
    expect(parseMergeSource(`name\n${rows(MERGE_MAX_RECORDS)}`, 'csv').records).toHaveLength(
      MERGE_MAX_RECORDS,
    );
    const over = { code: 'tooManyRecords', vars: { limit: MERGE_MAX_RECORDS } };
    expect(failureOf(`name\n${rows(MERGE_MAX_RECORDS + 1)}`)).toEqual(over);
    // The record over the cap ends the import; a broken row behind it is never reached.
    expect(failureOf(`name\n${rows(MERGE_MAX_RECORDS + 1)}\nbroken,row`)).toEqual(over);
  });
});

describe('reading a JSON source', () => {
  it('reads an array of records: a field is named where it first appears, an absent one renders empty', () => {
    const source = parseMergeSource(
      '[{"name":"Anna","city":"Berlin","vip":true},{"name":"Max","age":3,"city":null}]',
      'json',
    );
    expect(source.fieldNames).toEqual(['name', 'city', 'vip', 'age']);
    expect(source.records).toEqual([
      { name: 'Anna', city: 'Berlin', vip: 'true', age: '' },
      { name: 'Max', city: '', vip: '', age: '3' },
    ]);
  });

  it('makes every name of a record a field of its own, the ones an object owns included', () => {
    const source = parseMergeSource(
      '[{"name":"Anna","constructor":"x","__proto__":"p"},{"name":"Max"}]',
      'json',
    );
    expect(source.fieldNames).toEqual(['name', 'constructor', '__proto__']);
    const [first, second] = source.records;
    expect(Object.keys(first)).toEqual(['name', 'constructor', '__proto__']);
    expect(first.constructor).toBe('x');
    expect(first.__proto__).toBe('p');
    // The record without the field renders it empty, not the member an object inherits.
    expect(Object.getPrototypeOf(second)).toBe(Object.prototype);
    expect(second.constructor).toBe('');
    expect(second.__proto__).toBe('');
  });

  it('ends the import for what is not an array of records that carry text values', () => {
    expect(failureOf('{"name":"Anna"}', 'json')).toEqual({ code: 'jsonNotArray', vars: {} });
    expect(failureOf('[]', 'json').code).toBe('noRecords');
    expect(failureOf('[{}]', 'json').code).toBe('empty');
    expect(failureOf('no json', 'json').code).toBe('invalidJson');
    expect(failureOf('[{"name":"Anna"},1]', 'json')).toEqual({ code: 'jsonRecord', vars: { row: 2 } });
    expect(failureOf('[{"name":"Anna"},{"name":["a","b"]}]', 'json')).toEqual({
      code: 'jsonValue',
      vars: { row: 2, field: 'name' },
    });
    expect(failureOf('[{"name":{"first":"Anna"}}]', 'json')).toEqual({
      code: 'jsonValue',
      vars: { row: 1, field: 'name' },
    });
    expect(failureOf('[{"E-Mail":"a@b"}]', 'json')).toEqual({ code: 'invalidField', vars: { name: 'E-Mail' } });
  });

  it('keeps the record cap', () => {
    const records = (count: number) =>
      JSON.stringify(Array.from({ length: count }, (_, index) => ({ name: `n${index}` })));
    expect(parseMergeSource(records(MERGE_MAX_RECORDS), 'json').records).toHaveLength(MERGE_MAX_RECORDS);
    expect(failureOf(records(MERGE_MAX_RECORDS + 1), 'json')).toEqual({
      code: 'tooManyRecords',
      vars: { limit: MERGE_MAX_RECORDS },
    });
  });
});

describe('the caps of a source file', () => {
  it('counts bytes, not characters, before a character is parsed', () => {
    // Half the cap in characters, a byte over it in UTF-8.
    const over = 'ü'.repeat(MERGE_MAX_BYTES / 2 + 1);
    expect(over.length).toBeLessThan(MERGE_MAX_BYTES);
    expect(failureOf(over)).toEqual({ code: 'tooLarge', vars: { limit: 64 } });
  });

  it('never reads a file over the byte cap', async () => {
    const atCap = { size: MERGE_MAX_BYTES, text: async () => 'name\nAnna' };
    await expect(readMergeSourceFile(atCap, 'csv')).resolves.toMatchObject({ fieldNames: ['name'] });

    const read = vi.fn();
    const over = { size: MERGE_MAX_BYTES + 1, text: read };
    await expect(readMergeSourceFile(over, 'csv')).rejects.toMatchObject({
      code: 'tooLarge',
      vars: { limit: 64 },
    });
    expect(read).not.toHaveBeenCalled();

    const blocked = { size: 10, text: () => Promise.reject(new Error('blocked by the browser')) };
    await expect(readMergeSourceFile(blocked, 'csv')).rejects.toMatchObject({ code: 'unreadable' });
  });
});
