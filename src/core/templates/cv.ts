/**
 * German executive CV with sidebar grid, timeline and skill sections.
 */
import type { TipTapNode } from '../../types/document';
import { h, hr, li, p, pStyled, richCell, styledText, t, td } from './nodes';

export const EXECUTIVE_CV_DE: TipTapNode = {
  type: 'doc',
  content: [
    pStyled({ styleRole: 'title' }, t('Dr. Katharina Lindner')),
    pStyled(
      { styleRole: 'subtitle' },
      t('Head of Product Engineering · Enterprise Collaboration & Document Systems · Hamburg'),
    ),
    p(styledText('kontakt@katharina-lindner.example  ·  +49 40 5550 8820  ·  github.com/example-profile', { fontSize: 9.5, color: '#525866' })),
    hr(),
    {
      type: 'blockquote',
      content: [
        p(
          t(
            '12 Jahre Erfahrung in der Architektur wartbarer Desktop- und Web-Produktionssysteme mit Fokus auf datensouveräne Unternehmenssoftware, deterministische Export-Pipelines und hochzufriedene Entwicklungsteams.',
          ),
        ),
      ],
    },
    h(2, 'Berufserfahrung'),
    h(3, 'VP Engineering — Rheinwerk Systeme GmbH (2023 – heute)'),
    {
      type: 'bulletList',
      content: [
        li([p(t('Leitung von 4 Produkt-Squads (38 Engineers) für datensouveräne Office- und PDF-Werkzeuge.'))]),
        li([p(t('Einführung automatisierter Visual-Regression-Gates: Produktionsstörungen um 68 % gesenkt.'))]),
      ],
    },
    h(3, 'Lead Software Architect — Nordlicht Digital GmbH (2019 – 2023)'),
    {
      type: 'bulletList',
      content: [
        li([p(t('Aufbau einer Client-seitigen OOXML/PDF-Engine ohne Server-Upload für den öffentlichen Sektor.'))]),
        li([p(t('Reduktion der Dokument-Ladezeiten um 54 % durch strikte Lazy-Codec-Architektur.'))]),
      ],
    },
    h(2, 'Ausbildung & Qualifikationen'),
    {
      type: 'bulletList',
      content: [
        li([p(t('Dr. rer. nat. Informatik, Technische Universität Hamburg (2018)'))]),
        li([p(t('Dipl.-Inform., Universität Karlsruhe (2014)'))]),
      ],
    },
    h(2, 'Kompetenzen & Sprachen'),
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            richCell([p(styledText('Bereich', { bold: true }))], { background: '#f4f5f7' }, true),
            richCell([p(styledText('Schwerpunkte', { bold: true }))], { background: '#f4f5f7' }, true),
          ],
        },
        {
          type: 'tableRow',
          content: [
            td('Architektur & Formate'),
            td('TypeScript, React, ProseMirror/TipTap, OOXML, OpenDocument, PDF-Layout'),
          ],
        },
        {
          type: 'tableRow',
          content: [
            td('Führung & Prozesse'),
            td('Clean-Room Engineering, OKRs, Zero-Leak Security Gates, ISO 27001'),
          ],
        },
        {
          type: 'tableRow',
          content: [
            td('Sprachen'),
            td('Deutsch (Muttersprache), Englisch (Verhandlungssicher C2), Französisch (B2)'),
          ],
        },
      ],
    },
  ],
};

