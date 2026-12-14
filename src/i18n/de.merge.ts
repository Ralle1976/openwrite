/**
 * German strings of the mail merge (`AT-F34`, `AT-U28`): the import menu
 * entries, the source modal, the record navigator and the command palette.
 */
export const deMerge = {
  'topbar.importMenu': 'Import',
  'topbar.importMenuTitle': 'Dokument importieren oder Serienbrief-Quelle laden',
  'topbar.importFile': 'Datei importieren…',
  'topbar.importFileTitle': 'Import von .md, .docx, .odt, .html oder .openwrite.json',
  'topbar.importMerge': 'Serienbrief-Quelle…',
  'topbar.importMergeTitle': 'CSV- oder JSON-Quelle für den Serienbrief laden',

  'merge.title': 'Serienbrief-Quelle',
  'merge.fileHint':
    'CSV nach RFC 4180 (kommagetrennt) oder ein JSON-Array von Datensätzen. Die Datei wird lokal gelesen; nichts verlässt diesen Rechner.',
  'merge.typeCsv': 'CSV (kommagetrennt)',
  'merge.typeTsv': 'TSV / Tabelle einfügen (Tab-getrennt)',
  'merge.typeJson': 'JSON-Array',
  'merge.sourceTypeAriaLabel': 'Quellart des Serienbriefs',
  'merge.load': 'Datei laden…',
  'merge.loadSample': 'Beispiel-Liste (4 Empfänger)',
  'merge.pasteLabel': 'Oder CSV / TSV / OpenGrid-Zellen direkt einfügen:',
  'merge.pastePlaceholder': 'Anrede\tVorname\tFirma\tBetrag\nFrau\tElena\tMusterbau Nord GmbH\t2.480,00 EUR',
  'merge.applyPaste': 'Eingefügte Daten übernehmen',
  'merge.openPreviewBtn': 'Live-Vorschau öffnen',
  'merge.loaded': '{records} Datensätze, {fields} Felder',
  'merge.fieldsLabel': 'Felder',
  'merge.removeSource': 'Quelle entfernen',
  'merge.closeTitle': 'Serienbrief-Quelle schließen',
  'merge.barAriaLabel': 'Datensatz-Navigation des Serienbriefs',
  'merge.recordCount': 'Datensatz {current} von {total}',
  'merge.previewToggleLabel': 'Live-Vorschau',
  'merge.previewToggleTitle': 'Zwischen Datensatz-Vorschau und Platzhaltern umschalten',
  'merge.prevTitle': 'Vorheriger Datensatz',
  'merge.nextTitle': 'Nächster Datensatz',
  'merge.closeAriaLabel': 'Serienbrief schließen',
  'merge.fieldsAriaLabel': 'Seriendruckfelder — ein Klick fügt den Platzhalter am Cursor ein',
  'merge.formatAriaLabel': 'Exportformat des Serienbriefs',
  'merge.exportLabel': 'Datensatz exportieren',
  'merge.exportAllLabel': 'Alle exportieren',
  'merge.bundlePdfLabel': 'Sammel-PDF',
  'merge.bundlePdfTitle': 'Alle Datensätze gesammelt in ein mehrseitiges PDF exportieren',
  'merge.bundleZipLabel': 'DOCX-ZIP',
  'merge.bundleZipTitle': 'Alle Datensätze als einzelne .docx-Dateien im ZIP-Archiv exportieren',
  'merge.exportedRecord': 'Datensatz „{name}“ exportiert',
  'merge.exportedAll': '{count} Datensätze exportiert',
  'merge.exportedBundlePdf': 'Sammel-PDF mit {count} Datensätzen exportiert',
  'merge.exportedBundleZip': 'DOCX-ZIP mit {count} Serienbriefen exportiert',
  'merge.unknownFields': 'Unbekannte Seriendruckfelder leer gerendert: {fields}',
  'cmd.mailMerge': 'Serienbrief: Quelle laden (CSV, JSON)',

  // Der Eintrag im Hilfe-Dialog.
  'help.mergeTitle': 'Serienbrief',
  'help.mergeBody':
    'Schreibe einen Brief an viele Empfänger nur einmal: Der Text trägt Platzhalter wie {{name}}, und eine Tabelle füllt sie aus. Öffne „Serienbrief-Quelle …“ im Import-Menü oder drücke Strg+K und lade eine CSV- oder JSON-Datei — die Datei wird nur in diesem Browser gelesen; nichts verlässt den Rechner. Ein Klick auf ein Feld in der Datensatz-Navigation schreibt seinen Platzhalter an den Cursor. Blättere mit den Pfeilen durch die Datensätze: Die Seitenansicht und die Zahlen der Statusleiste beschreiben den Datensatz, auf dem du stehst, während die Schreibseite ihre Platzhalter behält. „Datensatz exportieren“ speichert den aktuellen Datensatz, „Alle exportieren“ speichert jeden Datensatz als eigene Datei, benannt nach Dokumenttitel und Datensatz. Ein Feld, das kein Datensatz füllt, bleibt leer und wird in der Navigation genannt. Esc schließt die Navigation.',

  // Warum eine Quelle den Import beendet — das Quell-Modal nennt jeden Grund in seinem Hinweis.
  'merge.error.tooLarge': 'Die Quelle ist größer als {limit} MB und wurde nicht gelesen.',
  'merge.error.empty': 'Die Quelle enthält keine Felder.',
  'merge.error.noRecords': 'Die Quelle benennt Felder, enthält aber keinen Datensatz.',
  'merge.error.unreadable': 'Die Datei konnte nicht gelesen werden.',
  'merge.error.semicolonHeader': 'Die Kopfzeile verwendet „;“ als Trennzeichen. RFC 4180 verlangt ein Komma.',
  'merge.error.semicolonRow': 'Zeile {row} verwendet „;“ als Trennzeichen. RFC 4180 verlangt ein Komma.',
  'merge.error.duplicateField': 'Die Kopfzeile nennt das Feld „{name}“ zweimal.',
  'merge.error.emptyField': 'Die Kopfzeile hat keinen Namen für Spalte {column}.',
  'merge.error.invalidField':
    'Der Feldname „{name}“ muss mit einem Buchstaben oder Unterstrich beginnen und darf nur Buchstaben, Ziffern und Unterstriche enthalten.',
  'merge.error.rowLength': 'Zeile {row} enthält {fields} Felder; die Kopfzeile nennt {expected}.',
  'merge.error.invalidJson': 'Die Datei ist kein gültiges JSON.',
  'merge.error.jsonNotArray': 'Das JSON muss ein Array von Datensätzen sein.',
  'merge.error.jsonRecord': 'Datensatz {row} des JSON ist kein Objekt.',
  'merge.error.jsonValue': 'Datensatz {row}: Das Feld „{field}“ ist kein Textwert.',
  'merge.error.tooManyRecords': 'Die Quelle enthält mehr als {limit} Datensätze.',
};
