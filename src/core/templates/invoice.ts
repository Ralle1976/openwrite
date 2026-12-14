/**
 * German invoice with letterhead, item table, net/VAT/gross totals and payment terms.
 */
import type { TipTapNode } from '../../types/document';
import { h, p, pStyled, richCell, styledText, t, td } from './nodes';

export const INVOICE_DE: TipTapNode = {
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
                p(styledText('NORDIC DIGITAL CONSULTING GMBH', { bold: true, color: '#1f5e4b', fontSize: 13, fontFamily: 'Georgia' })),
                p(styledText('Speicherstadt Block Q · 20457 Hamburg · USt-IdNr.: DE298441205', { fontSize: 9, color: '#525866' })),
              ],
              { background: '#eaf3ef', borderColor: '#1f5e4b', paddingMm: 3.5 },
            ),
            richCell(
              [
                pStyled({ textAlign: 'right' }, styledText('RECHNUNG', { bold: true, fontSize: 14, color: '#1f5e4b' })),
                pStyled({ textAlign: 'right' }, styledText('Nr. RE-2026-1094', { bold: true, fontSize: 10 })),
              ],
              { background: '#eaf3ef', borderColor: '#1f5e4b', paddingMm: 3.5 },
            ),
          ],
        },
      ],
    },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            richCell(
              [
                p(styledText('Rechnungsempfänger', { bold: true, fontSize: 9, color: '#525866' })),
                p(t('Alpenblick Logistik AG', [{ type: 'bold' }])),
                p(t('z. Hd. Buchhaltung / Einkauf')),
                p(t('Bahnhofsplatz 18 · 80335 München')),
              ],
              { borderStyle: 'none', paddingMm: 2 },
            ),
            richCell(
              [
                pStyled({ textAlign: 'right' }, styledText('Rechnungsdatum: 12.12.2026', { fontSize: 9.5 })),
                pStyled({ textAlign: 'right' }, styledText('Leistungszeitraum: 01.11.–30.11.2026', { fontSize: 9.5 })),
                pStyled({ textAlign: 'right' }, styledText('Kunden-Nr.: AL-4402', { fontSize: 9.5 })),
                pStyled({ textAlign: 'right' }, styledText('Zahlungsziel: 14 Tage netto', { bold: true, fontSize: 9.5, color: '#1f5e4b' })),
              ],
              { background: '#f4f5f7', borderColor: '#d5dbe4', paddingMm: 2.5 },
            ),
          ],
        },
      ],
    },
    h(2, 'Leistungsnachweis & Abrechnung'),
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            richCell([p(styledText('Pos.', { bold: true, color: '#ffffff' }))], { background: '#1f5e4b', borderColor: '#1f5e4b' }, true),
            richCell([p(styledText('Leistungsbeschreibung', { bold: true, color: '#ffffff' }))], { background: '#1f5e4b', borderColor: '#1f5e4b' }, true),
            richCell([pStyled({ textAlign: 'right' }, styledText('Menge', { bold: true, color: '#ffffff' }))], { background: '#1f5e4b', borderColor: '#1f5e4b' }, true),
            richCell([pStyled({ textAlign: 'right' }, styledText('Einzelpreis', { bold: true, color: '#ffffff' }))], { background: '#1f5e4b', borderColor: '#1f5e4b' }, true),
            richCell([pStyled({ textAlign: 'right' }, styledText('Gesamt', { bold: true, color: '#ffffff' }))], { background: '#1f5e4b', borderColor: '#1f5e4b' }, true),
          ],
        },
        {
          type: 'tableRow',
          content: [
            td('01'),
            td('Architektur-Audit Local-First Dokumentenpipeline (Tagessatz Senior)'),
            richCell([pStyled({ textAlign: 'right' }, t('3,0 PT'))]),
            richCell([pStyled({ textAlign: 'right' }, t('1.150,00 EUR'))]),
            richCell([pStyled({ textAlign: 'right' }, t('3.450,00 EUR'))]),
          ],
        },
        {
          type: 'tableRow',
          content: [
            td('02'),
            td('Implementierung PDF/OOXML-Export-Workflow inkl. Regressionstests'),
            richCell([pStyled({ textAlign: 'right' }, t('16,0 Std.'))]),
            richCell([pStyled({ textAlign: 'right' }, t('145,00 EUR'))]),
            richCell([pStyled({ textAlign: 'right' }, t('2.320,00 EUR'))]),
          ],
        },
        {
          type: 'tableRow',
          content: [
            td('03'),
            td('Team-Workshop & Übergabe Betriebshandbuch'),
            richCell([pStyled({ textAlign: 'right' }, t('1,0 Pauschal'))]),
            richCell([pStyled({ textAlign: 'right' }, t('680,00 EUR'))]),
            richCell([pStyled({ textAlign: 'right' }, t('680,00 EUR'))]),
          ],
        },
        {
          type: 'tableRow',
          content: [
            richCell([p(t(''))], { background: '#f4f5f7' }),
            richCell([p(t('Zwischensumme (Nettobetrag)', [{ type: 'bold' }]))], { background: '#f4f5f7' }),
            richCell([p(t(''))], { background: '#f4f5f7' }),
            richCell([p(t(''))], { background: '#f4f5f7' }),
            richCell([pStyled({ textAlign: 'right' }, t('6.450,00 EUR', [{ type: 'bold' }]))], { background: '#f4f5f7' }),
          ],
        },
        {
          type: 'tableRow',
          content: [
            td(''),
            td('zzgl. 19 % gesetzliche Umsatzsteuer'),
            td(''),
            td(''),
            richCell([pStyled({ textAlign: 'right' }, t('1.225,50 EUR'))]),
          ],
        },
        {
          type: 'tableRow',
          content: [
            richCell([p(t(''))], { background: '#eaf3ef' }),
            richCell([p(styledText('Rechnungsbetrag (Brutto)', { bold: true, color: '#1f5e4b' }))], { background: '#eaf3ef' }),
            richCell([p(t(''))], { background: '#eaf3ef' }),
            richCell([p(t(''))], { background: '#eaf3ef' }),
            richCell([pStyled({ textAlign: 'right' }, styledText('7.675,50 EUR', { bold: true, color: '#1f5e4b' }))], { background: '#eaf3ef' }),
          ],
        },
      ],
    },
    p(
      t('Zahlungshinweis: ', [{ type: 'bold' }]),
      t('Bitte ueberweisen Sie den Gesamtbetrag bis zum 26.12.2026 unter Angabe der Rechnungsnummer RE-2026-1094 auf unser Konto bei der Hanseatischen Genossenschaftsbank (IBAN DE89 3704 0044 0532 0130 00, BIC COBADEFFXXX).'),
    ),
  ],
};

