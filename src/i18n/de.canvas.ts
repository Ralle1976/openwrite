/**
 * German strings of on-page band editing, paged preview, quick-start strip, TOC, statistics and template picker.
 */
export const deCanvas = {
  // Header and footer editing at the page — the band is edited where it shows.
  'band.header': 'Kopfzeile',
  'band.firstPage': '{band} der ersten Seite',
  'band.evenPage': '{band} der geraden Seiten',
  'band.footer': 'Fußzeile',
  'band.sideLeft': 'linke',
  'band.sideRight': 'rechte',
  'band.editAria': '{band} bearbeiten, {side} Hälfte',
  'band.fieldAria': '{band}, {side} Hälfte',
  'band.rowAriaLabel': 'Kopf- und Fußzeilen-Werkzeuge',
  'band.insertTokenTitle': 'Einfügen: {token}',
  'band.previewLabel': 'So zeigt die bearbeitete Seite das Band',
  'band.returnButton': 'Fertig',
  'band.returnTitle': 'Zurück zum Dokument',
  'band.doubleClickHint':
    'Klicken oder doppelklicken zum Bearbeiten ({{page}} / {{pages}}, {{date}})',

  // Paged preview
  'preview.ariaLabel': 'Seitenansicht',

  // Leeres Blatt Schnellstart-Leiste
  'starter.ariaLabel': 'Beispieldokumente und Vorlagen zum Schnellstart',
  'starter.label': 'Beispiele & Vorlagen:',
  'starter.allButton': 'Alle Vorlagen…',
  'starter.allTitle': 'Alle 10 Word-reifen Beispiele & Vorlagen öffnen',
  'starter.dismissTitle': 'Leiste ausblenden und auf leerem Blatt schreiben',

  // Automatisches Inhaltsverzeichnis
  'toc.title': 'Inhaltsverzeichnis',
  'toc.insertLabel': 'Inhaltsverzeichnis',
  'toc.insertTitle': 'Klickbares Inhaltsverzeichnis aus H1–H3-Überschriften einfügen',
  'toc.refresh': 'Aktualisieren',
  'toc.refreshTitle': 'Überschriften und Seitenzahlen neu berechnen',
  'toc.removeTitle': 'Inhaltsverzeichnis entfernen',
  'toc.empty': 'Füge H1–H3-Überschriften hinzu, um das Inhaltsverzeichnis zu füllen.',
  'toc.jumpTitle': 'Zur Überschrift im Dokument springen',

  // Wort- & Lesestatistik-Drawer
  'stats.toggleLabel': 'Statistik',
  'stats.toggleTitle': 'Wort-, Lese- und Strukturstatistik öffnen',
  'stats.drawerAriaLabel': 'Dokumentstatistik',
  'stats.drawerTitle': 'Wort- & Lesestatistik',
  'stats.closeTitle': 'Statistik schließen',
  'stats.groupVolume': 'Textumfang',
  'stats.groupPacing': 'Seiten & Lesefluss',
  'stats.groupStructure': 'Dokumentstruktur & Review',
  'stats.selectedWords': 'Markierte Wörter',
  'stats.selectedWordsInline': '{selected} / {total} Wörter',
  'stats.sentences': 'Sätze',
  'stats.speakingTime': 'Sprechzeit',
  'stats.readability': 'Lesbarkeit',
  'stats.readabilityNone': 'Mehr Text hinzufügen',
  'stats.readabilityEasy': '{score} (Leicht)',
  'stats.readabilityStandard': '{score} (Ausgewogen)',
  'stats.readabilityDense': '{score} (Anspruchsvoll)',
  'stats.headings': 'Überschriften',
  'stats.tables': 'Tabellen',
  'stats.images': 'Bilder',
  'stats.footnotes': 'Fußnoten',
  'stats.openChanges': 'Offene Änderungen',
  'stats.openComments': 'Offene Notizen',

  // Template picker
  'templates.title': 'Beispiele & Vorlagen',
  'templates.closeLabel': 'Vorlagenauswahl schließen',
  'templates.hint': 'Ersetzt den aktuellen Editor-Inhalt',
  'templates.cancel': 'Abbrechen',
  'templates.use': 'Vorlage verwenden',
  'templates.lead':
    'Leer starten oder ein Word-reifes Beispieldokument laden. Alles bleibt lokal in deinem Browser.',
  'templates.listAriaLabel': 'Dokumentvorlagen',
  'templates.blank.name': 'Leeres Dokument',
  'templates.blank.category': 'Sauberer Start',
  'templates.blank.description': 'Leeres A4-Arbeitsblatt zum sofortigen Losschreiben.',
  'templates.blank.defaultTitle': 'Unbenanntes Dokument',
  'templates.businessLetter.name': 'Geschäftsbrief DIN 5008',
  'templates.businessLetter.category': 'Korrespondenz',
  'templates.businessLetter.description':
    'Gestalteter Briefkopf, Empfängerfeld, Infoblock mit Aktenzeichen und Bank-/Registerfuß.',
  'templates.businessLetter.defaultTitle': 'Geschäftsbrief DIN 5008',
  'templates.invoiceQuote.name': 'Rechnung & Leistungsnachweis',
  'templates.invoiceQuote.category': 'Finanzen',
  'templates.invoiceQuote.description':
    'Rechnungsvorlage mit Briefkopf, Positionstabelle, Netto/USt./Brutto-Summenblock und Zahlungsziel.',
  'templates.invoiceQuote.defaultTitle': 'Rechnung RE-2026-0412',
  'templates.reviewContract.name': 'Beratungsvertrag (Review-Modus)',
  'templates.reviewContract.category': 'Review-Demo',
  'templates.reviewContract.description':
    'Bereits mit echten Track Changes (Einfügungen/Löschungen) und Margin-Kommentaren zum Annehmen/Ablehnen.',
  'templates.reviewContract.defaultTitle': 'Beratungsangebot im Review',
  'templates.executiveCv.name': 'Moderner Executive-Lebenslauf',
  'templates.executiveCv.category': 'Karriere',
  'templates.executiveCv.description':
    'Klar strukturierter Lebenslauf mit Profil, Kernkompetenzen, Stationen-Tabelle und Qualifikationen.',
  'templates.executiveCv.defaultTitle': 'Executive-Lebenslauf',
  'templates.mailMergeLetter.name': 'Serienbrief + Muster-CSV',
  'templates.mailMergeLetter.category': 'Seriendruck',
  'templates.mailMergeLetter.description':
    'Sofort vorführbarer Serienbrief mit Seriendruckfeldern und 4 geladenen Musterempfängern.',
  'templates.mailMergeLetter.defaultTitle': 'Kundeneinladung (Serienbrief)',
  'templates.handbookToc.name': 'Technisches Handbuch + TOC',
  'templates.handbookToc.category': 'Dokumentation',
  'templates.handbookToc.description':
    'Mehrseitiges Handbuch mit Deckblatt, Kapiteln H1–H3, klickbarem Inhaltsverzeichnis und Seitenkopf.',
  'templates.handbookToc.defaultTitle': 'Betriebshandbuch',
  'templates.projectReport.name': 'Quartals-Projektbericht',
  'templates.projectReport.category': 'Reporting',
  'templates.projectReport.description':
    'Statusbericht für die Geschäftsleitung mit KPI-Tabelle, Meilensteinen und Risikoregister.',
  'templates.projectReport.defaultTitle': 'Quartalsbericht Q4',
  'templates.technicalSpec.name': 'Technische Spezifikation',
  'templates.technicalSpec.category': 'Technik',
  'templates.technicalSpec.description':
    'Architektur-RFC mit Kontext, Zielen, Komponentenmatrix, Schnittstellenvertrag und Rollout-Aufgaben.',
  'templates.technicalSpec.defaultTitle': 'Technische Spezifikation',
  'templates.meetingMinutes.name': 'Besprechungsprotokoll',
  'templates.meetingMinutes.category': 'Organisation',
  'templates.meetingMinutes.description':
    'Strukturiertes Protokoll mit Teilnehmenden, Agenda, Entscheidungsprotokoll und Aufgaben.',
  'templates.meetingMinutes.defaultTitle': 'Besprechungsprotokoll',

};
