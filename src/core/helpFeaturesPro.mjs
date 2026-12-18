/**
 * Wave W4 Word Pro parity help entries (Document Compare & Go To).
 * Merged into `HELP_FEATURES` inside `helpContent.mjs`.
 */
export const HELP_FEATURES_PRO = [
  {
    id: 'compare-goto',
    page: 'review',
    commands: ['review.compareDocs', 'nav.goTo'],
    modals: ['compare', 'goto'],
    proofs: [],
    shortcuts: [
      { command: 'nav.goTo', keys: 'Ctrl + G', de: 'Gehe zu Seite oder Überschrift', en: 'Go to page or heading' },
    ],
    de: {
      title: 'Dokumente vergleichen und Gehe zu',
      where: 'Überprüfen → Vergleichen… / Gehe zu… (`Ctrl + G`)',
      summary:
        'Vergleiche das aktuelle Dokument lokal mit einer `.docx`-, `.odt`-, `.md`- oder `.openwrite.json`-Datei, übernimm Abweichungen als Änderungsmarkierungen oder springe direkt zu Seiten und Überschriften.',
      steps: [
        'Klicke auf `Überprüfen → Vergleichen…` und wähle eine lokale Vergleichsdatei.',
        'Prüfe die Unterschiede nebeneinander oder als Änderungsliste und klicke optional auf `Als Änderungsmarkierungen einfügen`.',
        'Drücke `Ctrl + G` oder klicke `Gehe zu…`, um zu einer Seitennummer oder Überschrift (`H1`–`H3`) zu springen.',
      ],
    },
    en: {
      title: 'Compare documents and Go To',
      where: 'Review → Compare… / Go To… (`Ctrl + G`)',
      summary:
        'Compare the active document locally against a `.docx`, `.odt`, `.md`, or `.openwrite.json` file, insert differences as tracked changes, or jump straight to pages and headings.',
      steps: [
        'Open `Review → Compare…` and choose a second local document.',
        'Inspect differences side by side or unified, and optionally apply `Insert as Tracked Changes`.',
        'Press `Ctrl + G` or choose `Go To…` to jump directly to a rendered page number or `H1`–`H3` heading.',
      ],
    },
  },
];
