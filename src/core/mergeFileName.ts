/** The name a record of the mail merge (`AT-F34`) gives its file: what tells the files of a batch apart. */
import { sanitizeFilename } from './exportHelpers';
import type { MergeRecord, MergeSource } from './mailMergeSource';

/**
 * The part of a file name that tells the records of a batch apart: the value
 * of the first field of the source, or the one-based record number when the
 * value is empty.
 */
export function recordNamePart(record: MergeRecord, fieldNames: string[], index: number): string {
  const first = fieldNames[0];
  const value = first !== undefined ? (record[first] ?? '').trim() : '';
  return value || String(index + 1);
}

/**
 * The name of a record in the batch — what tells its file apart and what the
 * status bar calls it. A value without a single character a file name keeps
 * falls back to the number of the record.
 */
export function mergeRecordName(source: MergeSource, index: number): string {
  const part = sanitizeFilename(recordNamePart(source.records[index], source.fieldNames, index));
  return part === 'untitled-document' ? String(index + 1) : part;
}

/** The title of one merged file: the document title and the record, both safe for a file name. */
export function mergeFileTitle(title: string, source: MergeSource, index: number): string {
  return `${sanitizeFilename(title)}-${mergeRecordName(source, index)}`;
}
