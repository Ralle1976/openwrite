/**
 * English strings of the mail merge (`AT-F34`, `AT-U28`): the import menu
 * entries, the source modal, the record navigator and the command palette.
 */
export const enMerge = {
  'topbar.importMenu': 'Import',
  'topbar.importMenuTitle': 'Import a document or a mail merge source',
  'topbar.importFile': 'Import file…',
  'topbar.importFileTitle': 'Import .md, .docx, .odt, .html, or .openwrite.json',
  'topbar.importMerge': 'Mail merge source…',
  'topbar.importMergeTitle': 'Load a CSV or JSON source for the mail merge',

  'merge.title': 'Mail merge source',
  'merge.fileHint':
    'A CSV per RFC 4180 (comma separated) or a JSON array of records. The file is read locally; nothing leaves this machine.',
  'merge.typeCsv': 'CSV (comma separated)',
  'merge.typeTsv': 'TSV / Spreadsheet paste (tab separated)',
  'merge.typeJson': 'JSON array',
  'merge.sourceTypeAriaLabel': 'Source type of the mail merge',
  'merge.load': 'Load file…',
  'merge.loadSample': 'Sample list (4 records)',
  'merge.pasteLabel': 'Or paste CSV / TSV / OpenGrid cells directly:',
  'merge.pastePlaceholder': 'Salutation\tFirstName\tCompany\tAmount\nMs\tElena\tMusterbau Nord GmbH\t2,480.00 EUR',
  'merge.applyPaste': 'Apply pasted table',
  'merge.openPreviewBtn': 'Open Live Preview',
  'merge.loaded': '{records} records, {fields} fields',
  'merge.fieldsLabel': 'Fields',
  'merge.removeSource': 'Remove source',
  'merge.closeTitle': 'Close mail merge source',
  'merge.barAriaLabel': 'Mail merge record navigator',
  'merge.recordCount': 'Record {current} of {total}',
  'merge.previewToggleLabel': 'Live Preview',
  'merge.previewToggleTitle': 'Toggle between live record values and template placeholders',
  'merge.prevTitle': 'Previous record',
  'merge.nextTitle': 'Next record',
  'merge.closeAriaLabel': 'Close mail merge',
  'merge.fieldsAriaLabel': 'Merge fields — a click inserts the placeholder at the caret',
  'merge.formatAriaLabel': 'Export format of the merge',
  'merge.exportLabel': 'Export record',
  'merge.exportAllLabel': 'Export all',
  'merge.bundlePdfLabel': 'Combined PDF',
  'merge.bundlePdfTitle': 'Export all recipients concatenated in one multi-page PDF',
  'merge.bundleZipLabel': 'DOCX ZIP',
  'merge.bundleZipTitle': 'Export individual .docx files for all recipients in a single ZIP archive',
  'merge.exportedRecord': 'Record "{name}" exported',
  'merge.exportedAll': '{count} records exported',
  'merge.exportedBundlePdf': 'Combined PDF exported ({count} records)',
  'merge.exportedBundleZip': 'DOCX ZIP exported ({count} records)',
  'merge.unknownFields': 'Unknown merge fields rendered empty: {fields}',
  'cmd.mailMerge': 'Mail merge: load source (CSV, JSON)',

  // The entry of the help modal.
  'help.mergeTitle': 'Mail merge',
  'help.mergeBody':
    'Write a letter to many recipients once: the text carries placeholders such as {{name}}, and a table fills them in. Open "Mail merge source…" in the Import menu or press Ctrl+K and load a CSV or a JSON file — the file is read in this browser only; nothing leaves the machine. A click on a field in the record navigator writes its placeholder at the caret. Step through the records with the arrows: the paged preview and the counts of the status bar describe the record you are on, while the page you write on keeps its placeholders. "Export record" saves the record you are on, "Export all" saves every record as a file of its own, named after the document title and the record. A field no record fills stays empty and is named in the navigator. Esc closes the navigator.',

  // Why a source ended the import — the source modal words each reason in its alert.
  'merge.error.tooLarge': 'The source is larger than {limit} MB and was not read.',
  'merge.error.empty': 'The source carries no fields.',
  'merge.error.noRecords': 'The source names fields but carries no record.',
  'merge.error.unreadable': 'The file could not be read.',
  'merge.error.semicolonHeader': 'The header row uses ";" as its delimiter. RFC 4180 needs a comma.',
  'merge.error.semicolonRow': 'Row {row} uses ";" as its delimiter. RFC 4180 needs a comma.',
  'merge.error.duplicateField': 'The header row names the field "{name}" twice.',
  'merge.error.emptyField': 'The header row has no name for column {column}.',
  'merge.error.invalidField':
    'The field name "{name}" must start with a letter or an underscore and use letters, digits and underscores only.',
  'merge.error.rowLength': 'Row {row} carries {fields} fields; the header row names {expected}.',
  'merge.error.invalidJson': 'The file is not valid JSON.',
  'merge.error.jsonNotArray': 'The JSON must be an array of records.',
  'merge.error.jsonRecord': 'Record {row} of the JSON is not an object.',
  'merge.error.jsonValue': 'Record {row}: the field "{field}" is not a text value.',
  'merge.error.tooManyRecords': 'The source carries more than {limit} records.',
};
