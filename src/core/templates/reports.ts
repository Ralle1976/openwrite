/**
 * German mail-merge letter, handbook with table of contents and project report.
 */
import type { TipTapNode } from '../../types/document';
import { h, hr, p, pb, pStyled, richCell, styledText, t, task, td, toc } from './nodes';

export const MAIL_MERGE_DE: TipTapNode = {
  type: 'doc',
  content: [
    p(styledText('Musterbau Nord GmbH · Hafenstraße 42 · 20457 Hamburg', { bold: true, color: '#1f5e4b', fontSize: 10 })),
    hr(),
    p(t('{{Firma}}', [{ type: 'bold' }])),
    p(t('{{Anrede}} {{Vorname}} {{Nachname}}')),
    p(t('{{Strasse}}')),
    p(t('{{PLZ_Ort}}')),
    pStyled({ textAlign: 'right' }, styledText('Hamburg, 12. Dezember 2026', { fontSize: 10, color: '#525866' })),
    h(2, 'Jahresabrechnung zu Vertrag {{Vertragsnummer}}'),
    p(t('Sehr geehrte(r) {{Anrede}} {{Nachname}},')),
    p(
      t(
        'wir bedanken uns herzlich bei {{Firma}} für die vertrauensvolle Zusammenarbeit im laufenden Geschäftsjahr. Für Ihren laufenden Wartungsvertrag {{Vertragsnummer}} ergibt sich für das kommende Quartal ein vereinbarter Abrechnungsbetrag in Höhe von ',
      ),
      t('{{Betrag}}', [{ type: 'bold' }]),
      t('.'),
    ),
    p(
      t(
        'Sie können direkt oben in der Serienbrief-Leiste zwischen Datensatz 1 bis 4 blättern, eine Live-Seitenansicht für jeden Empfänger prüfen und alle Briefe gebündelt als Sammel-PDF oder Einzel-DOCX-ZIP herunterladen.',
      ),
    ),
    p(t('Mit freundlichen Grüßen')),
    p(t('Ihre Kundenbetreuung — Musterbau Nord GmbH', [{ type: 'bold' }])),
  ],
};

export const HANDBOOK_TOC_DE: TipTapNode = {
  type: 'doc',
  content: [
    pStyled({ styleRole: 'title' }, t('Technisches Betriebshandbuch: OpenWrite Suite')),
    pStyled({ styleRole: 'subtitle' }, t('Architektur, Formate, Sicherheits-Gates & Redaktions-Workflow')),
    p(styledText('Version 2.0 · Stand Dezember 2026 · Klassifizierung: Intern / Clean-Room', { fontSize: 9.5, color: '#525866' })),
    hr(),
    toc(),
    pb(),
    h(1, '1. Systemüberblick & Architektur'),
    p(
      t(
        'OpenWrite arbeitet vollständig lokal im Browser ohne Server-Upload. Alle Konvertierungen nach Word (.docx), OpenDocument (.odt) und PDF laufen deterministisch im Arbeitsspeicher des Clients.',
      ),
    ),
    {
      type: 'blockquote',
      content: [
        p(t('Leitprinzip: Kein Netzwerkaufruf im Betrieb, optionale Speicherung per Opt-in und reproduzierbarer A4-Seitenumbruch vor dem Druck.')),
      ],
    },
    h(2, '1.1 Unterstützte Formate'),
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            richCell([p(styledText('Format', { bold: true }))], { background: '#f4f5f7' }, true),
            richCell([p(styledText('Import', { bold: true }))], { background: '#f4f5f7' }, true),
            richCell([p(styledText('Export', { bold: true }))], { background: '#f4f5f7' }, true),
          ],
        },
        { type: 'tableRow', content: [td('Word (.docx)'), td('Ja (inkl. Stile & Änderungen)'), td('Ja (OOXML + Clean Export)')] },
        { type: 'tableRow', content: [td('OpenDocument (.odt)'), td('Ja (inkl. Kopf-/Fußzeilen)'), td('Ja (ODT 1.2)')] },
        { type: 'tableRow', content: [td('PDF (.pdf)'), td('—'), td('Ja (Lesezeichen & TOC-Links)')] },
      ],
    },
    h(1, '2. Redaktionelle Profi-Funktionen'),
    h(2, '2.1 Änderungen verfolgen & Clean Export'),
    p(
      t(
        'Über den Schalter in der Top-Leiste oder im Tab Überprüfen werden Einfügungen grün unterstrichen und Löschungen rot durchgestrichen dokumentiert. Im sauberen PDF- oder Clean-Export erscheint nur der abgestimmte Endtext.',
      ),
    ),
    h(2, '2.2 Serienbrief mit Sammel-PDF & DOCX-ZIP'),
    p(
      t(
        'Tabellendaten aus CSV, TSV (OpenGrid) oder JSON füllen Platzhalter wie {{Vorname}} direkt in der Vorschau und lassen sich als mehrseitiges Sammel-PDF oder gezipptes DOCX-Paket exportieren.',
      ),
    ),
    h(3, '2.2.1 Empfohlene Prüfschritte vor dem Versand'),
    {
      type: 'taskList',
      content: [
        task(true, 'Empfängerliste importieren und Datensatz 1 / N in der Seitenansicht prüfen'),
        task(true, 'Inhaltsverzeichnis aktualisieren und Seitenzahlen abgleichen'),
        task(false, 'Sammel-PDF oder Einzel-DOCX-ZIP herunterladen'),
      ],
    },
    h(1, '3. Sicherheit & Zero-Leak-Qualität'),
    p(t('Vor jedem Release prüft das automatische Gate die gesamte Codebasis auf verbotene Pfade und Tokens.')),
    {
      type: 'codeBlock',
      attrs: { language: 'bash' },
      content: [t('npm test && npm run build && npm run hygiene')],
    },
  ],
};

export const PROJECT_REPORT_DE: TipTapNode = {
  type: 'doc',
  content: [
    pStyled({ styleRole: 'title' }, t('Quartals-Projektbericht Q4/2026')),
    pStyled({ styleRole: 'subtitle' }, t('Status, Meilensteine, Budgetübersicht & Risiken')),
    hr(),
    h(2, '1. Management Summary'),
    p(
      t(
        'Das Projekt Plattform-Konsolidierung liegt im Zeit- und Kostenplan. Alle vier Kernmodule erreichten im vierten Quartal die Produktivreife bei gleichzeitiger Senkung der Betriebskosten um 18 %.',
      ),
    ),
    h(2, '2. Meilenstein- & Budgetstatus'),
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            richCell([p(styledText('Arbeitspaket', { bold: true, color: '#ffffff' }))], { background: '#1f5e4b' }, true),
            richCell([p(styledText('Status', { bold: true, color: '#ffffff' }))], { background: '#1f5e4b' }, true),
            richCell([p(styledText('Budget-Abweichung', { bold: true, color: '#ffffff' }))], { background: '#1f5e4b' }, true),
          ],
        },
        { type: 'tableRow', content: [td('AP 1: Client-Export & PDF'), td('Abgeschlossen'), td('0,0 %')] },
        { type: 'tableRow', content: [td('AP 2: Review- & Serienbrief-Suite'), td('Im Plan'), td('-2,4 %')] },
        { type: 'tableRow', content: [td('AP 3: Sicherheits- & Barrierefreiheitsaudit'), td('In Prüfung'), td('+1,0 %')] },
      ],
    },
    h(2, '3. Nächste Schritte'),
    {
      type: 'taskList',
      content: [
        task(true, 'Abnahmeprotokoll mit Fachbereich unterzeichnen'),
        task(false, 'Abschluss-Präsentation für Lenkungsausschuss exportieren'),
      ],
    },
  ],
};

