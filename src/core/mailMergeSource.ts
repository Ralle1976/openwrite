/**
 * Reading the mail merge source — RFC 4180 CSV + JSON Array.
 *
 * The reader never guesses the delimiter: a comma per RFC 4180, and a file
 * that carries a semicolon outside its quotes ends the import with a reason
 * that names it. The caps follow the zipGuards pattern — named constants,
 * checked before the whole source is read — and every reason is a code the
 * interface words in the language of the user. Zero network calls.
 */

/** A record is a map of field name -> plain text value. */
export type MergeRecord = Record<string, string>;

export type MergeSourceType = 'csv' | 'tsv' | 'json';

/** Infer source format from filename or pasted text content. */
export function detectMergeSourceType(text: string, fileName?: string): MergeSourceType {
  const lower = (fileName ?? '').toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.tsv')) return 'tsv';
  const trimmed = text.trimStart();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return 'json';
  const firstLine = trimmed.split(/\r?\n/, 1)[0] ?? '';
  if (firstLine.includes('\t')) return 'tsv';
  return 'csv';
}

/** The parsed source with its field names and records. */
export interface MergeSource {
  fieldNames: string[];
  records: MergeRecord[];
  sourceType: MergeSourceType;
}

/** The most records a source may carry. */
export const MERGE_MAX_RECORDS = 2000;

/** The most bytes a source file may carry. */
export const MERGE_MAX_BYTES = 64 * 1024 * 1024;

/** What a merge field name looks like; the placeholders of a document use the same names. */
const FIELD_NAME_PATTERN = '[A-Za-z_][A-Za-z0-9_]*';
const FIELD_NAME = new RegExp(`^${FIELD_NAME_PATTERN}$`);
const PLACEHOLDER = new RegExp(`\\{\\{(${FIELD_NAME_PATTERN})\\}\\}`, 'g');

/** Why a source ended the import. The interface words each reason. */
export type MergeSourceErrorCode =
  | 'tooLarge'
  | 'empty'
  | 'noRecords'
  | 'unreadable'
  | 'semicolonHeader'
  | 'semicolonRow'
  | 'duplicateField'
  | 'emptyField'
  | 'invalidField'
  | 'rowLength'
  | 'invalidJson'
  | 'jsonNotArray'
  | 'jsonRecord'
  | 'jsonValue'
  | 'tooManyRecords';

/** A source that ended the import: the reason and what it names. */
export class MergeSourceError extends Error {
  readonly code: MergeSourceErrorCode;
  readonly vars: Record<string, string | number>;

  constructor(code: MergeSourceErrorCode, vars: Record<string, string | number> = {}) {
    super(code);
    this.name = 'MergeSourceError';
    this.code = code;
    this.vars = vars;
  }
}

/** What the reader needs of a file: its size before the read, its text after. */
export interface MergeSourceFile {
  size: number;
  text(): Promise<string>;
}

/** Every `{{field}}` of a template, in the order the text meets them. */
export function matchPlaceholders(text: string): RegExpStringIterator<RegExpExecArray> {
  return text.matchAll(PLACEHOLDER);
}

/** The length of a text in UTF-8, counted without a byte copy of it. */
function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && (text.charCodeAt(index + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      index += 1;
    } else bytes += 3;
  }
  return bytes;
}

/**
 * One record of a CSV file: its fields, the line of the file it starts at,
 * and whether a semicolon stood outside the quotes.
 */
interface CsvRecord {
  fields: string[];
  line: number;
  semicolon: boolean;
}

/**
 * The records of a CSV text, one pass over its characters: a line break
 * inside quotes belongs to the field, `""` inside quotes is a quote, and a
 * line that carries nothing is skipped. The reading stops with the record
 * over the cap — the rest of the file is never turned into records.
 */
function readDelimitedRecords(text: string, delimiter: ',' | '\t'): CsvRecord[] {
  const records: CsvRecord[] = [];
  let fields: string[] = [];
  let field = '';
  let quoted = false;
  let sawQuote = false;
  let semicolon = false;
  // The line the reading stands on, and the line the record being read started at.
  let line = 1;
  let recordLine = 1;

  const closeRecord = () => {
    const closed = [...fields, field];
    fields = [];
    field = '';
    const empty = closed.length === 1 && closed[0] === '' && !sawQuote;
    if (!empty) {
      // The first record is the header row; the records behind it are the ones the cap counts.
      if (records.length > MERGE_MAX_RECORDS) {
        throw new MergeSourceError('tooManyRecords', { limit: MERGE_MAX_RECORDS });
      }
      records.push({ fields: closed, line: recordLine, semicolon });
    }
    recordLine = line;
    sawQuote = false;
    semicolon = false;
  };

  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        // A quote followed by a quote is a quote inside the field; alone it closes the field.
        if (text[index + 1] === '"') {
          field += '"';
          index += 2;
        } else {
          quoted = false;
          index += 1;
        }
      } else {
        field += char;
        if (char === '\n' || (char === '\r' && text[index + 1] !== '\n')) line += 1;
        index += 1;
      }
    } else if (char === '"' && field === '') {
      quoted = true;
      sawQuote = true;
      index += 1;
    } else if (char === delimiter) {
      fields.push(field);
      field = '';
      index += 1;
    } else if (char === '\r' || char === '\n') {
      index += char === '\r' && text[index + 1] === '\n' ? 2 : 1;
      line += 1;
      closeRecord();
    } else {
      if (char === ';') semicolon = true;
      field += char;
      index += 1;
    }
  }
  // A last record without a line break behind it.
  if (field !== '' || fields.length > 0 || sawQuote) closeRecord();

  return records;
}

/** End the import for a header row that cannot name fields. */
function checkFieldNames(names: string[], semicolon: boolean): void {
  const offends = names.findIndex((name) => !FIELD_NAME.test(name));
  // A name the pattern rejects next to a semicolon outside the quotes is a
  // file in another delimiter, not a field name gone wrong.
  if (offends !== -1 && semicolon) {
    throw new MergeSourceError('semicolonHeader');
  }
  names.forEach((name, column) => {
    if (name === '') throw new MergeSourceError('emptyField', { column: column + 1 });
    if (names.indexOf(name) !== column) throw new MergeSourceError('duplicateField', { name });
    if (!FIELD_NAME.test(name)) throw new MergeSourceError('invalidField', { name });
  });
}

function parseDelimited(text: string, sourceType: 'csv' | 'tsv'): MergeSource {
  const delimiter = sourceType === 'tsv' ? '\t' : ',';
  const records = readDelimitedRecords(text, delimiter);
  const header = records[0]?.fields;
  if (!header) throw new MergeSourceError('empty');
  checkFieldNames(header, sourceType === 'csv' && records[0].semicolon);
  // A header row alone names fields no record fills: the navigator would
  // stand on "Record 0 of 0" and no export could name a file.
  if (records.length < 2) throw new MergeSourceError('noRecords');

  return {
    fieldNames: header,
    records: records.slice(1).map((record) => {
      if (record.fields.length !== header.length) {
        // The line of the file, as a text editor shows it — the field of a
        // record may carry line breaks of its own, so a record is no line.
        if (sourceType === 'csv' && record.semicolon) {
          throw new MergeSourceError('semicolonRow', { row: record.line });
        }
        throw new MergeSourceError('rowLength', {
          row: record.line,
          fields: record.fields.length,
          expected: header.length,
        });
      }
      // Built field by field: a header named `__proto__` becomes a field of
      // its own, not the prototype of the record.
      return Object.fromEntries(header.map((name, column) => [name, record.fields[column]]));
    }),
    sourceType,
  };
}

/** The text of one JSON value; a record is made of text, numbers and flags. */
function jsonValue(value: unknown, row: number, field: string): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  throw new MergeSourceError('jsonValue', { row, field });
}

function parseJson(text: string): MergeSource {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new MergeSourceError('invalidJson');
  }
  if (!Array.isArray(data)) throw new MergeSourceError('jsonNotArray');
  if (data.length === 0) throw new MergeSourceError('noRecords');
  if (data.length > MERGE_MAX_RECORDS) {
    throw new MergeSourceError('tooManyRecords', { limit: MERGE_MAX_RECORDS });
  }

  const fieldNames: string[] = [];
  data.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new MergeSourceError('jsonRecord', { row: index + 1 });
    }
    // The first record a field appears in decides where the field list names it.
    for (const key of Object.keys(entry)) {
      if (!fieldNames.includes(key)) fieldNames.push(key);
    }
  });
  if (fieldNames.length === 0) throw new MergeSourceError('empty');
  checkFieldNames(fieldNames, false);

  return {
    fieldNames,
    records: data.map((entry, index) => {
      const record = entry as Record<string, unknown>;
      return Object.fromEntries(
        // A record that does not carry a field renders it empty, never the
        // member an object inherits under that name.
        fieldNames.map((name) => [
          name,
          Object.hasOwn(record, name) ? jsonValue(record[name], index + 1, name) : '',
        ]),
      );
    }),
    sourceType: 'json',
  };
}

/** Read a source that is already text. */
export function parseMergeSource(text: string, sourceType: MergeSourceType): MergeSource {
  if (utf8ByteLength(text) > MERGE_MAX_BYTES) {
    throw new MergeSourceError('tooLarge', { limit: MERGE_MAX_BYTES / (1024 * 1024) });
  }
  const clean = text.startsWith('\uFEFF') ? text.slice(1) : text;
  if (sourceType === 'json') return parseJson(clean);
  return parseDelimited(clean, sourceType);
}

/** Read a source file: the byte cap stands before the read, a file over it is never loaded. */
export async function readMergeSourceFile(
  file: MergeSourceFile,
  sourceType: MergeSourceType,
): Promise<MergeSource> {
  if (file.size > MERGE_MAX_BYTES) {
    throw new MergeSourceError('tooLarge', { limit: MERGE_MAX_BYTES / (1024 * 1024) });
  }
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new MergeSourceError('unreadable');
  }
  return parseMergeSource(text, sourceType);
}
