/**
 * German strings of the proofing panel.
 *
 * Kept in its own file so the dictionaries stay inside the file-size budget.
 * The keys are checked against the English dictionary when `de.ts` spreads
 * this object, so a typo here fails the build instead of the interface.
 */
export const deProofing = {
  'toolbar.proofing': 'Schreibprüfung (F7)',
  'proofing.panelLabel': 'Schreibprüfung',
  'proofing.title': 'Schreibprüfung',
  'proofing.issueOne': '{count} Hinweis',
  'proofing.issueMany': '{count} Hinweise',
  'proofing.language': 'Sprache',
  'proofing.languageAuto': 'Automatisch',
  'proofing.languageEn': 'Englisch',
  'proofing.languageDe': 'Deutsch',
  'proofing.languageOff': 'Aus',
  'proofing.detected': 'Erkannt: {language}',
  'proofing.empty': 'Keine Hinweise.',
  'proofing.emptyOff': 'Die Schreibprüfung ist ausgeschaltet.',
  'proofing.kindRepeated': 'Wortwiederholung',
  'proofing.kindMisspelling': 'Rechtschreibung',
  'proofing.kindPhrase': 'Formulierung',
  'proofing.kindConfusable': 'Verwechslung',
  'proofing.replace': 'Ersetzen durch',
  'proofing.ignore': 'Ignorieren',
  'proofing.ignoredCount': '{count} ignoriert',
  'proofing.resetIgnored': 'Zurücksetzen',
  'proofing.jumpToIssue': 'Hinweis im Dokument zeigen',
  'proofing.dictionary': 'Persönliches Wörterbuch',
  'proofing.dictionaryOne': '{count} Wort',
  'proofing.dictionaryMany': '{count} Wörter',
  'proofing.dictionaryHint':
    'Die Wörter des Wörterbuchs kommen in jeder Sitzung zurück und gelten als richtig geschrieben. Sie bleiben in diesem Browser; ein Export trägt sie auf andere Rechner.',
  'proofing.wordPlaceholder': 'Wort hinzufügen',
  'proofing.addWord': 'Hinzufügen',
  'proofing.didYouMean': 'Meinten Sie:',
  'proofing.removeWord': 'Aus dem Wörterbuch entfernen',
  'proofing.exportWords': 'Exportieren',
  'proofing.importWords': 'Importieren',
  'proofing.importInvalid': 'Diese Datei ist kein OpenWrite-Wörterbuch.',
  'proofing.browserHint':
    'Der Browser prüft jedes Wort gegen sein eigenes Wörterbuch; dieses Panel ergänzt Wortwiederholungen, häufige Tippfehler, Formulierungen und Wörter, die im Zusammenhang verwechselt werden (das/dass, seit/seid, its/it’s).',
  'proofing.engineUnavailable':
    'Die Wörterbücher dieser Sprache sind gerade nicht erreichbar; die geprüften Regeln des Lexikons bleiben wirksam.',
  'cmd.proofingOpen': 'Schreibprüfung öffnen',
  'statusBar.quickfixTitle': 'Schnellkorrektur: {from} -> {to}',
  'statusBar.quickfixApply': 'Fix: {to}',
  'statusBar.quickfixPopoverTitle': 'Live-Prüfung Schnellkorrektur',
  'statusBar.quickfixOpenFull': 'Komplette Prüfung & Wörterbuch (F7)',
};
