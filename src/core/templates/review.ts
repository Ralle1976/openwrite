/**
 * German consulting offer pre-filled with tracked insertions, deletions and margin comments.
 */
import type { DocumentComment, TipTapNode } from '../../types/document';
import { commentSpan, del, h, hr, ins, p, pStyled, t } from './nodes';

export const REVIEW_CONTRACT_DE: TipTapNode = {
  type: 'doc',
  content: [
    pStyled({ styleRole: 'title' }, t('Projektangebot & Beratungsvertrag 2027')),
    pStyled(
      { styleRole: 'subtitle' },
      t('Entwurf zur gemeinsamen Vertragsprüfung (Änderungen verfolgen aktiv)'),
    ),
    hr(),
    p(
      t('Vertragspartner: ', [{ type: 'bold' }]),
      t('Rheinwerk Systeme GmbH (Auftraggeber) & Nordlicht Digital GmbH (Auftragnehmer)'),
    ),
    h(2, '1. Leistungsgegenstand & Abnahme'),
    p(
      t('Der Auftragnehmer liefert die vollständige '),
      commentSpan('Offline-Dokumentenplattform inklusive Word- und PDF-Export', 'rev-c1'),
      t(' gemäß Leistungsbeschreibung. Die Abnahme erfolgt binnen '),
      del('10 Werktagen ', 'rev-del-1', 'Dr. Lena Hartmann', '2026-12-11T14:20:00.000Z'),
      ins('14 Kalendertagen', 'rev-ins-1', 'Dr. Lena Hartmann', '2026-12-11T14:21:00.000Z'),
      t(' nach Bereitstellung auf dem Staging-System.'),
    ),
    h(2, '2. Vergütung & Meilensteine'),
    p(
      t('Das vereinbarte Gesamthonorar beträgt '),
      del('24.500 EUR ', 'rev-del-2', 'Jonas Richter', '2026-12-12T09:10:00.000Z'),
      ins('22.900 EUR netto', 'rev-ins-2', 'Jonas Richter', '2026-12-12T09:11:00.000Z'),
      t(' bei Teilabrechnung nach Abschluss der Phasen 1 und 2. '),
      commentSpan('Reisekosten werden nur nach vorheriger schriftlicher Freigabe erstattet.', 'rev-c2'),
    ),
    h(2, '3. Vertraulichkeit & Datenhaltung'),
    p(
      t('Sämtliche Produktivdaten verbleiben ausschließlich im '),
      ins('europäischen Rechtsraum ohne Telemetrie-Übertragung an Dritte', 'rev-ins-3', 'Dr. Lena Hartmann', '2026-12-12T10:05:00.000Z'),
      t(' und werden nach Projektende auf Wunsch vollständig übergeben.'),
    ),
  ],
};

export const REVIEW_COMMENTS_DE: DocumentComment[] = [
  {
    id: 'rev-c1',
    author: 'Dr. Lena Hartmann',
    quote: 'Offline-Dokumentenplattform inklusive Word- und PDF-Export',
    text: 'Bitte ausdrücklich auch ODT (LibreOffice) als Abnahmekriterium nennen.',
    createdAt: '2026-12-11T14:25:00.000Z',
    resolved: false,
  },
  {
    id: 'rev-c2',
    author: 'Jonas Richter',
    quote: 'Reisekosten werden nur nach vorheriger schriftlicher Freigabe erstattet.',
    text: 'Abgestimmt mit Einkauf — Bahn 2. Klasse als Standardpauschale hinterlegen.',
    createdAt: '2026-12-12T09:15:00.000Z',
    resolved: false,
  },
];

