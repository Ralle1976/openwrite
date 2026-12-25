# Dateien & Aufbewahrung / Files & Keeping

Dateien lesen und schreiben, und was dieser Browser aufbewahrt.

Read and write files, and what this browser keeps.

---

## Dateien importieren / Import Files {#f-import}

OpenWrite liest Word-, OpenDocument-, HTML- und Markdown-Dateien und übernimmt Seitenlayout und Formatvorlagen.

OpenWrite reads Word, OpenDocument, HTML and Markdown files and takes over their page setup and named styles.

**Wo:** Kopfleiste: Import → Datei importieren… / Top bar: Import → Import file…

### Schritte / Steps
1. Wähle Import → Datei importieren… und öffne eine `.docx`-, `.odt`-, `.html`- oder `.md`-Datei. / Choose Import → Import file… and open a `.docx`, `.odt`, `.html` or `.md` file.
2. Das Seitenlayout der Datei wird übernommen: Ränder, Papierformat und Kopf- und Fußzeile. / The page setup of the file is taken over: margins, paper size and header and footer.
3. Benannte Formatvorlagen einer Word-Datei bleiben erhalten. / The named styles of a Word file stay intact.
4. Eine `.openwrite.json`-Datei bringt die Marginnoten und das Seitenlayout eines früheren Exports zurück. / An `.openwrite.json` file brings back the margin notes and the page setup of an earlier export.

**Tipp:** Dateien über 50 MB lehnt OpenWrite ab. / OpenWrite refuses files over 50 MB.

**Tipp:** Eine Datei eines Typs, den OpenWrite nicht liest — ein altes `.doc`, eine Tabelle, ein PDF, ein Bild — wird abgewiesen und der Dateityp wird benannt; das offene Dokument bleibt, wie es war. / A file of a type OpenWrite does not read — a legacy `.doc`, a spreadsheet, a PDF, an image — is turned away with the name of its type, and the open document stays as it was.

---

## Exportieren und drucken / Export and Print {#f-export-print}

Der Export schreibt das Dokument in die Formate Word, OpenDocument, PDF, HTML und Markdown.

The export writes the document to Word, OpenDocument, PDF, HTML and Markdown.

**Wo:** Kopfleiste: `Export` und Schnelldruck / Top bar: `Export` and Quick Print

### Schritte / Steps
1. Öffne das Export-Menü und wähle `.docx`, `.odt`, `.pdf`, `.html` oder `.md`. / Open the export menu and choose `.docx`, `.odt`, `.pdf`, `.html` or `.md`.
2. Die `.json`-Datei ist der Sidecar: Er hält Marginnoten und Seitenlayout neben dem Dokument. / The `.json` file is the sidecar: it keeps the margin notes and the page setup next to the document.
3. Mit Sauberer Export nimmt der Export aufgezeichnete Änderungen an und entfernt Markierungen und Notizen. / With Clean Export, the export accepts the recorded changes and removes the marks and notes.
4. `Ctrl + P` druckt oder speichert ein PDF. / `Ctrl + P` prints or saves a PDF.

**Tipp:** Word und OpenDocument führen Kopf- und Fußzeilen mit lebenden Seitenzahlen weiter. / Word and OpenDocument carry the header and footer on with live page numbers.

**Tastenkürzel / Shortcuts:**
- `Ctrl + P` – Drucken oder als PDF exportieren / Print or export PDF

---

## Merken, speichern und löschen / Keep, Save and Clear {#f-keep-clear}

Voreingestellt speichert OpenWrite nichts: Was du schreibst, lebt nur im offenen Tab. Ein Neuladen oder ein geschlossener Tab verliert ungespeicherte Arbeit.

By default OpenWrite stores nothing: what you write lives in the open tab only. A reload or a closed tab loses unsaved work.

**Wo:** Kopfleiste: `Merken` / `Gemerkt` und `Löschen` / Top bar: `Keep` / `Kept` and `Clear`

### Schritte / Steps
1. Schalte `Merken` ein, um die Sitzung in diesem Browser zu speichern. / Switch on `Keep` to store the session in this browser.
2. `Ctrl + S` speichert eine lokale Momentaufnahme; die Statusleiste meldet den Erfolg. / `Ctrl + S` saves a local snapshot; the status bar reports it.
3. Schaltest du Merken aus, verwirft der Browser die gespeicherte Sitzung. / When you switch Keep off, the browser discards the stored session.
4. `Löschen` fragt nach und entfernt Dokument, Titel, Marginnoten, Seitenlayout, aufgezeichnete Änderungen und die Wörter der Schreibprüfung. Sprache und Tour-Einstellung bleiben. / `Clear` asks and then removes the document, the title, the margin notes, the page setup, the recorded changes and the words of the proofing. The language and the tour setting stay.
5. Kann der Browser ein gespeichertes Dokument nicht mehr lesen, bietet ein Hinweis eine Kopie zum Download an. / When the browser can no longer read a stored document, a notice offers a copy to download.

**Tastenkürzel / Shortcuts:**
- `Ctrl + S` – Lokale Momentaufnahme speichern / Save local snapshot

---

## Dokumentenbibliothek / Document Library {#f-library}

Die Dokumentenbibliothek legt mehrere Dokumente in diesem Browser ab. Sie arbeitet nur, während Merken eingeschaltet ist.

The document library keeps several documents in this browser. It only works while Keep is switched on.

**Wo:** Import → Dokumentbibliothek… / Import → Document library…

### Schritte / Steps
1. Speichere das aktuelle Dokument mit Aktuelles Dokument speichern. / Store the current document with Save current document.
2. Öffne, benenne um, dupliziere oder lösche ein Dokument in der Liste. / Open, rename, duplicate or delete a document in the list.
3. Starte ein leeres Dokument oder eines aus einer Vorlage. / Start a blank document or one from a template.
4. Exportiere die Bibliothek als Backup-Datei und importiere sie auf einem anderen Gerät. / Export the library as a backup file and import it on another device.

**Tipp:** Die Bibliothek fasst bis zu 50 Dokumente mit je 1,5 MiB. / The library holds up to 50 documents of 1.5 MiB each.