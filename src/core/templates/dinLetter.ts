/**
 * German DIN 5008 business letter: letterhead banner, recipient window, info grid and bank footer.
 */
import type { TipTapNode } from '../../types/document';
import { h, li, p, pStyled, richCell, styledText, t } from './nodes';

export const DIN_LETTER_DE: TipTapNode = {
  type: 'doc',
  content: [
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            richCell(
              [
                p(
                  styledText('MUSTERBAU NORD GMBH', {
                    bold: true,
                    color: '#ffffff',
                    fontSize: 14,
                    fontFamily: 'Georgia',
                  }),
                ),
                p(
                  styledText('Gebäudetechnik · Energieberatung · Projektsteuerung', {
                    color: '#eaf3ef',
                    fontSize: 9,
                  }),
                ),
              ],
              { background: '#1f5e4b', borderColor: '#1f5e4b', paddingMm: 4 },
            ),
            richCell(
              [
                pStyled(
                  { textAlign: 'right' },
                  styledText('Hafenstraße 42 · 20457 Hamburg', {
                    color: '#ffffff',
                    fontSize: 9,
                  }),
                ),
                pStyled(
                  { textAlign: 'right' },
                  styledText('Tel. 040 5550-120 · kontakt@musterbau-nord.example', {
                    color: '#eaf3ef',
                    fontSize: 9,
                  }),
                ),
              ],
              { background: '#1f5e4b', borderColor: '#1f5e4b', paddingMm: 4 },
            ),
          ],
        },
      ],
    },
    p(
      styledText('Musterbau Nord GmbH · Hafenstraße 42 · 20457 Hamburg', {
        underline: true,
        fontSize: 8,
        color: '#525866',
      }),
    ),
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            richCell(
              [
                p(t('Rheinwerk Immobilien AG', [{ type: 'bold' }])),
                p(t('z. Hd. Frau Dr. Sabine Kramer')),
                p(t('Konrad-Adenauer-Ufer 18')),
                p(t('50668 Köln')),
              ],
              { borderStyle: 'none', borderColor: '#ffffff', paddingMm: 2 },
            ),
            richCell(
              [
                pStyled(
                  { textAlign: 'right' },
                  styledText('Datum: ', { bold: true, fontSize: 9.5, color: '#525866' }),
                  styledText('12. Dezember 2026', { fontSize: 9.5 }),
                ),
                pStyled(
                  { textAlign: 'right' },
                  styledText('Unser Zeichen: ', { bold: true, fontSize: 9.5, color: '#525866' }),
                  styledText('MN-2026-418', { fontSize: 9.5 }),
                ),
                pStyled(
                  { textAlign: 'right' },
                  styledText('Kunden-Nr.: ', { bold: true, fontSize: 9.5, color: '#525866' }),
                  styledText('KD-80412', { fontSize: 9.5 }),
                ),
                pStyled(
                  { textAlign: 'right' },
                  styledText('Bearbeiter: ', { bold: true, fontSize: 9.5, color: '#525866' }),
                  styledText('J. Lindner', { fontSize: 9.5 }),
                ),
              ],
              { background: '#f4f5f7', borderColor: '#d5dbe4', paddingMm: 3 },
            ),
          ],
        },
      ],
    },
    h(2, 'Angebot Nr. 2026-418 — Energetische Dachsanierung & Photovoltaik'),
    p(t('Sehr geehrte Frau Dr. Kramer,')),
    p(
      t(
        'vielen Dank für die konstruktive Objektbegehung am vergangenen Dienstag. Gemäß Ihren technischen Vorgaben unterbreiten wir Ihnen hiermit unser verbindliches Festpreisangebot für die energetische Sanierung von Gebäudeteil B.',
      ),
    ),
    {
      type: 'bulletList',
      content: [
        li([
          p(
            t('Leistungsumfang: ', [{ type: 'bold' }]),
            t('Rückbau Altdeckung, 220 mm Aufsparrendämmung (WLG 023) und 48 kWp Aufdach-Photovoltaik.'),
          ),
        ]),
        li([
          p(
            t('Ausführungszeitraum: ', [{ type: 'bold' }]),
            t('KW 09 bis KW 14/2027 bei durchgehender Witterungssicherheit.'),
          ),
        ]),
        li([
          p(
            t('Gewährleistungsfrist: ', [{ type: 'bold' }]),
            t('5 Jahre nach VOB/B einschließlich dokumentierter Thermografie-Abnahme.'),
          ),
        ]),
      ],
    },
    p(
      t(
        'Dieses Angebot hält unsere Konditionen bis zum 31. Januar 2027 aufrecht. Für Rückfragen zur Statik oder zu Fördermittel-Nachweisen stehen wir jederzeit gerne zur Verfügung.',
      ),
    ),
    p(t('Mit freundlichen Grüßen')),
    p(t('Jan Lindner', [{ type: 'bold' }])),
    p(styledText('Prokurist · Leiter Projektmanagement · Musterbau Nord GmbH', { fontSize: 10, color: '#525866' })),
    p(styledText('Anlage: Detailliertes Leistungsverzeichnis (6 Seiten)', { italic: true, fontSize: 9.5, color: '#525866' })),
  ],
};

