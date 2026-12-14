/**
 * German strings of the change review.
 *
 * Kept in its own file so the dictionaries stay inside the file-size budget.
 * The keys are checked against the English dictionary when `de.ts` spreads
 * this object, so a typo here fails the build gate.
 */
export const deChanges = {
  // Änderungsverfolgung
  'changes.panelLabel': 'Änderungsverfolgung',
  'changes.title': 'Änderungen',
  'changes.pending': '{count} offen',
  'changes.author': 'Autor',
  'changes.authorPlaceholder': 'Dein Name',
  'changes.empty': 'Keine offenen Änderungen.',
  'changes.insertion': 'Eingefügt',
  'changes.deletion': 'Gelöscht',
  'changes.paragraph': 'Absatzumbruch',
  'changes.accept': 'Annehmen',
  'changes.reject': 'Ablehnen',
  'changes.acceptAll': 'Alle annehmen',
  'changes.rejectAll': 'Alle ablehnen',
  'changes.jumpToChange': 'Die Änderung im Dokument zeigen',
  'changes.trackingOn': 'Änderungen verfolgen EIN',
  'changes.trackingOff': 'Änderungen verfolgen AUS',
  'changes.sidebarAriaLabel': 'Änderungsverfolgung Seitenleiste',
  'changes.sidebarTitle': 'Änderungen verfolgen',
  'changes.closeSidebarAriaLabel': 'Änderungsverfolgung schließen',
  'changes.railAriaLabel': 'Änderungsverfolgung Seitenleiste',
  'changes.railToggleLabel': 'Änderungskarten',
  'changes.railToggleTitle': 'Seitenleiste für Track-Changes-Karten öffnen',
  'changes.railEmptyHint':
    'Aktiviere oben „Änderungen“ oder lade das Beratungsangebot im Review-Modus, um Änderungen pro Karte anzunehmen oder zu verwerfen.',
} as const;
