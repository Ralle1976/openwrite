# Serienbrief / Mail Merge

Ein Dokument, viele Empfänger.

One document, many recipients.

---

## Serienbrief / Mail Merge {#f-mail-merge}

Ein Serienbrief schreibt aus einem Dokument und einer Liste von Datensätzen viele Briefe: einen je Datensatz.

A mail merge writes many letters from one document and a list of records: one letter per record.

**Wo:** Import → Serienbrief-Quelle… · Einfügen → Serienbrief / Import → Mail merge source… · Insert → Mail Merge

### Schritte / Steps
1. Schreibe das Dokument und setze Felder in doppelten geschweiften Klammern, zum Beispiel `{{Anrede}} {{Name}}`. / Write the document and put fields in double braces, for example `{{Salutation}} {{Name}}`.
2. Lade unter Import → Serienbrief-Quelle… eine CSV-Datei mit Komma oder ein JSON-Array, oder füge Tabellenzellen direkt ein. / Under Import → Mail merge source…, load a comma-separated CSV file or a JSON array, or paste table cells directly.
3. Blättere mit der Datensatz-Leiste durch die Empfänger; die Live-Vorschau setzt die Werte ein. / Browse the recipients with the record bar; the live preview fills in the values.
4. Exportiere den aktuellen Datensatz oder alle auf einmal, als zusammengefasstes PDF oder als ZIP mit Word-Dateien. / Export the current record or all at once, as a combined PDF or as a ZIP of Word files.

**Tipp:** Eine CSV-Datei trennt ihre Felder mit Komma; Semikolon wird nicht gelesen. Eine Quelle fasst bis zu 2000 Datensätze und 64 MB. / A CSV file separates its fields with commas; semicolons are not read. A source holds up to 2000 records and 64 MB.