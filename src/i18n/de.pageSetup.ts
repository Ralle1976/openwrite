/**
 * German strings of the page setup dialog.
 *
 * Kept in its own file so the dictionaries stay inside the file-size budget.
 * The keys become part of the `Dictionary` type through the spread in
 * `de.ts`, so a typo here fails the build gate.
 */
export const dePageSetup = {
  'pageSetup.title': 'Seitenlayout, Kopf- und Fußzeilen',
  'pageSetup.closeLabel': 'Seitenlayout schließen',
  'pageSetup.reset': 'Standard zurücksetzen',
  'pageSetup.done': 'Fertig',
  'pageSetup.paperSize': 'Papierformat',
  'pageSetup.a4': 'A4',
  'pageSetup.a5': 'A5',
  'pageSetup.letter': 'Letter',
  'pageSetup.orientation': 'Ausrichtung',
  'pageSetup.orientationAriaLabel': 'Seitenausrichtung',
  'pageSetup.portrait': 'Hochformat',
  'pageSetup.landscape': 'Querformat',
  'pageSetup.margins': 'Ränder (mm)',
  'pageSetup.presetNormal': 'Normal',
  'pageSetup.presetNarrow': 'Eng',
  'pageSetup.presetWide': 'Weit',
  'pageSetup.marginTop': 'Oben',
  'pageSetup.marginRight': 'Rechts',
  'pageSetup.marginBottom': 'Unten',
  'pageSetup.marginLeft': 'Links',
  'pageSetup.marginTopAriaLabel': 'Rand oben in Millimetern',
  'pageSetup.marginRightAriaLabel': 'Rand rechts in Millimetern',
  'pageSetup.marginBottomAriaLabel': 'Rand unten in Millimetern',
  'pageSetup.marginLeftAriaLabel': 'Rand links in Millimetern',
  'pageSetup.showHeader': 'Kopfzeile anzeigen',
  'pageSetup.headerLeft': 'Kopfzeile links',
  'pageSetup.headerRight': 'Kopfzeile rechts',
  'pageSetup.showFooter': 'Fußzeile anzeigen',
  'pageSetup.footerLeft': 'Fußzeile links',
  'pageSetup.footerRight': 'Fußzeile rechts',
  'pageSetup.firstPage': 'Andere erste Seite',
  'pageSetup.firstPageHint':
    'Die erste Seite trägt ihre eigene Kopf- und Fußzeile; alle anderen Seiten zeigen die laufenden.',
  'pageSetup.firstPageHeader': 'Kopfzeile der ersten Seite',
  'pageSetup.firstPageFooter': 'Fußzeile der ersten Seite',
  'pageSetup.showFirstPageHeader': 'Kopfzeile auf der ersten Seite anzeigen',
  'pageSetup.showFirstPageFooter': 'Fußzeile auf der ersten Seite anzeigen',
  'pageSetup.evenPage': 'Andere gerade Seiten',
  'pageSetup.evenPageHint':
    'Die geraden Seiten tragen ihre eigene Kopf- und Fußzeile, etwa für ein Dokument, das doppelseitig gedruckt wird.',
  'pageSetup.evenPageHeader': 'Kopfzeile der geraden Seiten',
  'pageSetup.evenPageFooter': 'Fußzeile der geraden Seiten',
  'pageSetup.showEvenPageHeader': 'Kopfzeile auf den geraden Seiten anzeigen',
  'pageSetup.showEvenPageFooter': 'Fußzeile auf den geraden Seiten anzeigen',
  'pageSetup.tokensLabel': 'Platzhalter',
  'pageSetup.tokensHint':
    'Platzhalter, die in den Feldern für Kopf- und Fußzeile verwendbar sind.',
  'pageSetup.tokenTitle': 'Dokumenttitel',
  'pageSetup.tokenPage': 'Aktuelle Seitenzahl',
  'pageSetup.tokenTotal': 'Gesamte Seitenzahl',
  'pageSetup.tokenSize': 'Seitenformat',
  'pageSetup.tokenDate': 'Aktuelles Datum',
  'pageSetup.tokenAuthor': 'Autor der aufgezeichneten Änderungen',
} as const;
