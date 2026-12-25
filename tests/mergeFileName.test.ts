/**
 * The name a record of the mail merge (`AT-F34`) gives its file.
 */
import { describe, expect, it } from 'vitest';
import { mergeFileTitle, mergeRecordName, recordNamePart } from '../src/core/mergeFileName';
import { parseMergeSource } from '../src/core/mailMergeSource';

describe('the name of a record', () => {
  const source = parseMergeSource('name,city\n Anna Müller ,Berlin\n,Hamburg\n***,X', 'csv');
  const { fieldNames } = source;

  it('is the value of the first field of the source, or the number of the record', () => {
    expect(recordNamePart(source.records[0], fieldNames, 0)).toBe('Anna Müller');
    expect(recordNamePart(source.records[1], fieldNames, 1)).toBe('2');
  });

  it('is safe for a file name, beside the title of the document', () => {
    // The export names keep ASCII letters — a rule of the shared export helper, not of the merge.
    expect(mergeRecordName(source, 0)).toBe('anna-mueller');
    // A value a file name keeps no character of falls back to the number of the record.
    expect(mergeRecordName(source, 2)).toBe('3');
    expect(mergeFileTitle('Brief', source, 0)).toBe('brief-anna-mueller');
    expect(mergeFileTitle('Bericht #1', source, 1)).toBe('bericht-1-2');
    expect(mergeFileTitle('', source, 1)).toBe('untitled-document-2');
  });
});
