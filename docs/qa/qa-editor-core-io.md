# QA-Nachweis: Modul-Rundgang Dokument-/Tabellen-Kernfunktionen, Import & Export (Modul `editor-core-io`)

## Stand

| | |
|---|---|
| App-Version | OpenWrite v0.6.0 (Statusleiste: `v0.6.0 · fa657d8`) |
| Baseline | `main`, PR #4, Merge-Commit `fa657d8` |
| Art des Durchgangs | Nur Diagnose (Closed-Loop-QA). Der Durchgang hat keinen Produktivcode geändert. |
| Datum | 2026-12-25 |

## Vorgehen

1. **Vor-Triage und Querschnitt.** Gesichtet wurden die Änderungen seit dem letzten Durchgang (PR #4: Dark-Mode-Tokens und Kontrast, SEO-Dateien, Signaturblock). Sie berühren die hier geprüften Kernpfade nicht direkt; geprüft wurde ihr Zusammenspiel mit Import, Export und Tabellen im Light- und Dark-Modus. Die App ist lokal-first: Es gibt keine Auth-, Rollen- oder Serverpfade.
2. **Geführter E2E-Workflow im echten Editor** (Playwright stumm geschaltet, Vorschau-Server auf dem Build): Dokument schreiben (Absatz, Fett, Überschrift), Tabelle (einfügen, Tab-Navigation, Zeile und Spalte einfügen, Kopfzeile, Zellen verbinden, Zellschattierung), Export in allen sechs Formaten, Re-Import jedes Exports, Import-Fehlerpfade, Undo/Redo, „Alles löschen“.
   Viewports: 393×852, 852×393, 820×1180, 1920×1080, jeweils Light und Dark. Telefon-Querformat zusätzlich nachgemessen auf 844×390, 932×430, 780×360 und 667×375.
3. **Unit-Sonden (vitest)** an den Codepfaden von Export und Import, für Befunde, die sich außerhalb der UI schärfer fassen lassen. Zwei unabhängige statische Reviews (Export, Import) lieferten die Kandidaten; jeder Kandidat wurde einzeln per Sonde nachgestellt, bevor er zum Issue wurde.
4. **Screenshot-Inspektion** per `read_file` auf 14 Screenshots (Desktop, Tablet, Telefon-Hochformat und Telefon-Querformat, Light und Dark), danach Vermessen der Boxen mit OmniParser V2 (lokal, Detektor und OCR über die lokale `/parse`-Schnittstelle) und Gegenprüfung auffälliger Paare am annotierten Bild und an den DOM-Maßen.

## Ergebnis im Überblick

- `npm run build` und `npm test` sind auf der Baseline grün (`npm test`: 114 Dateien, 1236 Tests).
- Der Bereinigungslauf über die geprüften Pfade (66 Prüfungen) steht bei **65 bestanden, 1 fehlgeschlagen**. Der Fehlschlag ist der Befund #34.
- **36 bestätigte Abweichungen**, jede als GitHub-Issue mit Label `qa-audit` und dem Präfix `[qa-key:<bereich>:<kurztitel>]`: Issues #5 bis #40, davon 7 High, 20 Medium und 9 Low.

## Geprüft und in Ordnung

| Bereich | Prüfung | Ergebnis |
|---|---|---|
| Start | Editor ist bereit, keine Laufzeitfehler, auf 4 Viewports im Light- und Dark-Modus | bestanden |
| Datenschutz | „Keep“ ist standardmäßig aus, der Hinweis „Nothing is kept in this browser …“ steht in der Statusleiste | bestanden |
| Datenschutz | Kein Request an einen fremden Origin, in allen neun Sitzungen des Laufs | bestanden |
| Datenschutz | „Alles löschen“: kein Rest von Dokument und Titel in localStorage, sessionStorage oder IndexedDB | bestanden |
| Schreiben | Fett-Marke und Überschrift über die Werkzeugleiste | bestanden |
| Tabelle | 3×3 über „Insert 3×3 Table“, Zellen per Tab befüllt, Tabellenleiste erscheint | bestanden |
| Tabelle | Zeile und Spalte einfügen; Mehrfachauswahl aktiviert „Merge cells“, Verbinden ergibt eine 2×1-Zelle | bestanden |
| Export | DOCX (21 Teile, alle XML-Teile wohlgeformt), ODT (5 Teile inklusive `mimetype` und Manifest), standalone HTML, Markdown, Sidecar-JSON, PDF (`%PDF-1.4`) | bestanden |
| Roundtrip | Re-Import von DOCX, ODT, HTML, Markdown und JSON: alle Texte und die 3×3-Tabelle erhalten; der Dokumenttitel kommt zurück (Markdown: Dateiname, siehe #25) | bestanden |
| Import-Sicherheit | Hostiles HTML (script, iframe, `on*`-Attribute, `javascript:`-Link, `svg onload`): nichts Ausführbares im Dokument, der `https`-Link bleibt erhalten | bestanden |
| Import-Fehlerpfad | Kaputtes DOCX meldet „Import failed“, das Dokument bleibt unverändert | bestanden |
| Undo | Ctrl+Z nach einem Import stellt das vorherige Dokument samt ungespeicherter Änderung wieder her | bestanden |
| Layout | Kein horizontaler Überlauf der Seite, auf 4 Viewports im Light- und Dark-Modus | bestanden |
| Layout | Desktop, Tablet und Telefon-Hochformat: keine Textkollisionen in der OCR, keine echten Elementüberlappungen | bestanden |

## Bestätigte Abweichungen

Jedes Issue nennt Ursache, Schritte zum Nachstellen, Beleg und Codefundstellen.

### Import

| Issue | Priorität | Befund |
|---|---|---|
| #5 | High | Nicht unterstützte und binäre Dateien (`.doc`, `.pdf`, `.zip`, Bilder) werden über den Dateiwähler („Alle Dateien“) als Markdown importiert und ersetzen das Dokument |
| #6 | High (Sicherheit) | Der DOCX-Import umgeht die Zip-Grenzen: ein ehrlich zu großer Part wird trotzdem importiert, ein untertreibendes Zentralverzeichnis entpackt 80 MiB |
| #7 | Medium | ODT-Import verliert verschachtelte Tabellen und Bilder in Tabellenzellen |
| #8 | Medium | Ein führender Trennstrich wird als YAML-Frontmatter gelesen und verschluckt Text |
| #9 | Low | Eine Ausnahme im Sidecar-Zweig entzieht sich der Fehlerbehandlung des Imports (Robustheit, kein UI-Nachstellweg bekannt) |
| #10 | Medium | Verschachtelte GFM-Aufgabenlisten bekommen eine zusätzliche leere Aufzählung |
| #11 | Low | Negative Fußnoten-IDs lassen die rohe Markierung ins Dokument |
| #12 | Low | HTML-Import übernimmt Entities unaufgelöst in den Dokumenttitel |
| #13 | Low | Die Import-Fehlermeldungen sind auch in der deutschen Oberfläche englisch |

### Export

| Issue | Priorität | Befund |
|---|---|---|
| #14 | High | DOCX mit Endnote schreibt einen doppelten Endnotes-Teil |
| #15 | High | Steuerzeichen zerstören das handgeschriebene XML von ODT und DOCX-Endnoten |
| #16 | High | DOCX-Export verliert Fußnotenverweise und Kommentar-Anker in Tabellenzellen |
| #17 | High | ODT-Export verliert Kommentare in Tabellenzellen |
| #18 | Medium | Download-Dateinamen: reservierte Namen, keine Längengrenze, nicht-lateinische Titel gehen verloren, Umlaute werden verstümmelt |
| #19 | Medium | Standalone-HTML-Export verliert Fußnotenverweise und hängt die Notentexte als einen Absatz an |
| #20 | Medium | Markdown-Export: ein Codeblock mit drei Backticks bricht aus seiner Umzäunung aus |
| #21 | Medium | Markdown-Export: ein harter Zeilenumbruch in einer Tabellenzelle zerteilt die GFM-Tabellenzeile |
| #22 | Medium | Markdown-Export lässt Text, der wie Markdown aussieht, unmaskiert |
| #23 | Medium | Bereinigter Export behält harte Zeilenumbrüche, deren Löschung verfolgt wurde |
| #24 | Medium | DOCX-Export nutzt die Standard-Überschriftenstile der Bibliothek (blau, nicht fett) |
| #25 | Low | Markdown-Export lässt den Dokumenttitel weg |

### Tabellen

| Issue | Priorität | Befund |
|---|---|---|
| #26 | High | Tabellenformeln tun nichts bei einem Cursor in der Zelle; der einzige funktionierende Zustand hat keine Bediengeste |
| #27 | Medium | Sortieren ignoriert die Spalte des Cursors und sortiert immer die erste Spalte |
| #28 | Medium | In einer Tabelle ohne Kopfzeile überspringen die Formeln die erste Datenzeile |
| #29 | Medium | Zahlenlesen für Formeln: Tausendertrennzeichen, Text mit Ziffern, Datumsangaben, Ergebnisdarstellung unabhängig von der Sprache |
| #30 | Medium | Tabellen mit mehreren Spalten bekommen gleiche feste Breiten: Wörter brechen mittendurch, die Tabelle scrollt nie |
| #31 | Medium | Der Farbton der markierten Zelle bleibt nicht auf die Zelle beschränkt: der ganze Editorinhalt ist getönt |
| #32 | Medium | Die schwebende Tabellenleiste verdeckt auf kurzen Viewports die Zeile, in der gerade geschrieben wird |
| #33 | Medium | Wort- und Zeichenzahl verschmelzen benachbarte Tabellenzellen |

### Editor, Datenschutz, Oberfläche

| Issue | Priorität | Befund |
|---|---|---|
| #34 | Medium | Ctrl+Z holt das Dokument zurück, nachdem „Delete everything“ bestätigt wurde |
| #35 | Medium | Telefon-Querformat: Statusleiste kollidiert, der Hinweis überdruckt die rechtlichen Links, Labels brechen um, Links sind abgeschnitten |
| #36 | Medium | Touch-Ziele unter 44×44 px auf Telefon und Tablet |
| #37 | Low | Der Platzhalter des Titelfelds verfehlt den WCAG-AA-Kontrast im hellen und im dunklen Thema |
| #38 | Low | Die Zoomanzeige zeigt 100 %, während das Blatt auf 69,5 % skaliert ist |
| #39 | Low | Die Schattierungspalette lässt einen einzelnen Farbton allein in der letzten Zeile stehen |
| #40 | Low | Das Exportmenü zeigt nackte Dateiendungen; der beschreibende Name erscheint nur beim Überfahren |

## Nachmessungen zu Layout und Gerätegrößen

- **Telefon-Querformat (#35).** Auf 852×393, 844×390, 932×430, 780×360 und 667×375 hält die Statusleiste alles in einer Zeile ohne Umbruch. Der Hinweis „Nothing is kept in this browser — a reload loses unsaved changes“ steht auf zwei Zeilen in einer rund 30 px hohen Leiste, und der Inhalt der Link-Gruppe läuft unter ihm weiter: Auf 852×393 überdruckt er „Open-Suite Showcase“. Die OCR meldet diese Kollision auf 852×393 (Light und Dark) und auf 932×430; auf 667×375 liegen Boxen am Rand an. „Page 1 of 1“ und „0 words“ brechen auf zwei Zeilen um, auf 667×375 auf drei. Auf 393×852, 820×1180 und im Desktop tritt nichts davon auf.
- **Tabellenleiste (#32).** Sie liegt fest über der Statusleiste und überlagert den Editor. Mit dem Cursor in der zweiten Datenzeile steht die Zeile teilweise darunter: auf 852×393 die unteren 28 px von 66 px, auf 844×390 31 px, auf 780×360 die ganzen 36 px der Leistenhöhe (dort liefert `elementFromPoint` in der Zellenmitte die Leiste), auf 667×375 25 px. Auf 932×430, 393×852 und 820×1180 tritt es in diesem Szenario nicht auf.
- **Spaltenbreiten (#30).** Eine Tabelle mit sechs Spalten misst auf dem Telefon 6×57 px (der Kopf „Region“ steht auf drei Zeilen in einer 57×459 px großen Zelle), auf dem Desktop 6×107 px. Berechnet sind `table-layout: fixed` und ein `min-width` von 150 px; der Tabellenwrapper scrollt nie (`scrollWidth` gleich `clientWidth`). Der Umbruch mitten im Wort kommt aus der Voreinstellung `word-wrap: break-word` des Editors.
- **Schattierungspalette (#39).** 13 Farbfelder in einem Raster mit sechs Spalten, Zeilen 6, 6 und 1; Panel 186×125 px, Feld 24×24 px, auf Telefon und Desktop gleich.
- **OmniParser V2.** Die gemeldeten Elementüberlappungen auf Desktop, Tablet und Hochformat sind Doppelboxen des Detektors (Icon-Box neben der Button-Box), geprüft auf den annotierten Bildern. Keine davon ist eine echte Überlagerung.

## Beobachtungen ohne Issue

- Ein Import ersetzt das geöffnete Dokument ohne Rückfrage. Die Änderung ist per Ctrl+Z wiederherstellbar (gemessen), es geht also nichts verloren. Als UX-Thema notiert.
- Tab in der letzten Zelle hängt eine Zeile an, wie in Word.
- Die oberste Leiste ist im Telefon-Querformat horizontal scrollbar, ohne dass eine Reihe weiterer Schaltflächen angezeigt wird.
- Das Druckfenster wird mit `window.open(url, '_blank')` ohne `noopener` geöffnet (Härtungshinweis, gleicher Origin).
- Der erste Tastendruck direkt nach einem Import kann im selben Frame verloren gehen. Das ist nur programmatisch erreichbar, nicht durch Menschen.

## Grenzen

- Es waren keine echten Geräte verfügbar; die Viewports sind emuliert, Telefon und Tablet mit aktivem Touch.
- Die Druckausgabe (Systemdialog) und der Inhalt der PDF-Datei sind nur am Dateikopf geprüft.
- Der Detektor liefert Icon- und Container-Boxen; jede gemeldete Überlappung wurde einzeln am Bild bewertet.

## Visual-Proof

Die Screenshots wurden im Lauf erzeugt, per `read_file` gesichtet und mit OmniParser V2 vermessen. Die Sondendateien (Skripte, Screenshots, Berichte) sind nach dem Durchgang wieder entfernt worden und liegen nicht im Repo:

- `<worktree>/tests/qa-probe/e2e/out/` — Screenshots und Berichte der Abläufe
- `<worktree>/tests/qa-probe/e2e/out/landscape/` — Telefon-Querformat, fünf Größen im Light- und Dark-Modus
- `<worktree>/tests/qa-probe/e2e/out/omniparser/` — annotierte Bilder, Box- und OCR-Ergebnisse
- `<venv>/` — Python-Umgebung mit OmniParser V2

## Nächste Schritte

Die Korrekturen erfolgen issue-weise über den Auto-Fixer, danach folgt der nächste Re-Verify-Durchgang. Nahegelegt wird diese Reihenfolge: #6 und #15 (Sicherheit und Datenintegrität), #5, #14, #16, #17, #26, danach die übrigen nach Priorität.
