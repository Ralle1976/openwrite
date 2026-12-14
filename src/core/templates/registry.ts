/**
 * The built-in template gallery: ids, metadata, page setup and the bodies
 * from ./germanContent, plus lookup and deep-copy helpers.
 */
import type { TipTapNode } from '../../types/document';
import type { DocumentTemplate, DocumentTemplateId } from './types';
import { SAMPLE_MERGE_CSV } from './sampleMergeCsv';
import { DIN_LETTER_DE } from './dinLetter';
import { EXECUTIVE_CV_DE } from './cv';
import { HANDBOOK_TOC_DE, MAIL_MERGE_DE, PROJECT_REPORT_DE } from './reports';
import { INVOICE_DE } from './invoice';
import { REVIEW_COMMENTS_DE, REVIEW_CONTRACT_DE } from './review';
import { h, li, p, t, task, td, th } from './nodes';

export const DOCUMENT_TEMPLATES: readonly DocumentTemplate[] = [
  {
    id: 'blank',
    name: 'Blank Document',
    category: 'General',
    description: 'Clean paper sheet ready to write immediately.',
    defaultTitle: 'Untitled Document',
    content: {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    },
  },
  {
    id: 'business-letter',
    name: 'Business Letter (DIN 5008)',
    category: 'Correspondence',
    description: 'Corporate letterhead banner, recipient window block, info grid, subject, and bank footer.',
    defaultTitle: 'Geschaeftsbrief DIN 5008',
    pageSetup: {
      header: { enabled: false, left: '', right: '' },
      footer: {
        enabled: true,
        left: 'Musterbau Nord GmbH · HRB 40218 · IBAN DE89 3704 0044 0532 0130 00',
        right: 'Seite {page} von {total}',
      },
    },
    content: DIN_LETTER_DE,
  },
  {
    id: 'invoice-quote',
    name: 'Invoice & Service Ledger',
    category: 'Finance',
    description: 'Corporate invoice with letterhead, item table, net/VAT/gross totals, and payment terms.',
    defaultTitle: 'Rechnung RE-2026-1094',
    pageSetup: {
      header: { enabled: false, left: '', right: '' },
      footer: {
        enabled: true,
        left: 'Nordic Digital Consulting GmbH · USt-IdNr. DE298441205',
        right: 'Seite {page} von {total}',
      },
    },
    content: INVOICE_DE,
  },
  {
    id: 'review-contract',
    name: 'Consulting Offer (Track Changes)',
    category: 'Review',
    description: 'Pre-populated with real tracked insertions, deletions, and margin comments ready to accept/reject.',
    defaultTitle: 'Projektangebot Review',
    enableTracking: true,
    comments: REVIEW_COMMENTS_DE,
    content: REVIEW_CONTRACT_DE,
  },
  {
    id: 'executive-cv',
    name: 'Executive Résumé (CV)',
    category: 'Career',
    description: 'Modern editorial CV with clear hierarchy, achievement bullets, and skills matrix.',
    defaultTitle: 'Lebenslauf Dr. Lindner',
    pageSetup: {
      header: { enabled: true, left: 'Dr. Katharina Lindner — Curriculum Vitae', right: '' },
      footer: { enabled: true, left: 'Vertraulich', right: 'Seite {page} von {total}' },
    },
    content: EXECUTIVE_CV_DE,
  },
  {
    id: 'mail-merge-letter',
    name: 'Mail Merge Letter + CSV',
    category: 'Mail Merge',
    description: 'Ready-to-send customer letter with merge placeholders and 4 sample CSV records.',
    defaultTitle: 'Serienbrief Jahresabrechnung',
    sampleMergeCsv: SAMPLE_MERGE_CSV,
    content: MAIL_MERGE_DE,
  },
  {
    id: 'handbook-toc',
    name: 'Technical Handbook (with TOC)',
    category: 'Documentation',
    description: 'Cover section, live clickable Table of Contents, page break, H1–H3 chapters, and page numbers.',
    defaultTitle: 'Technisches Betriebshandbuch',
    pageSetup: {
      header: { enabled: true, left: '{title}', right: '{date}' },
      footer: { enabled: true, left: 'OpenWrite Dokumentation', right: 'Seite {page} von {total}' },
    },
    content: HANDBOOK_TOC_DE,
  },
  {
    id: 'project-report',
    name: 'Project Status Report',
    category: 'Operations',
    description: 'Executive quarterly report with KPI table, budget variance, and action checklist.',
    defaultTitle: 'Projektbericht Q4',
    content: PROJECT_REPORT_DE,
  },
  {
    id: 'technical-spec',
    name: 'Technical Specification',
    category: 'Engineering',
    description: 'Architecture RFC with context, goals, component matrix, interface contract, and rollout tasks.',
    defaultTitle: 'Technical Specification',
    content: {
      type: 'doc',
      content: [
        h(1, 'Technical Specification: Deterministic Paged Export'),
        p(
          t('Author: ', [{ type: 'bold' }]),
          t('Platform Engineering  ·  '),
          t('Status: ', [{ type: 'bold' }]),
          t('Draft for Review  ·  '),
          t('Target: ', [{ type: 'bold' }]),
          t('v0.7'),
        ),
        h(2, '1. Summary & Design Invariant'),
        p(
          t(
            'This specification defines the client-side pagination and OOXML export pipeline so printed pages, PDF output, and Word documents maintain consistent margins, headers, and typographic hierarchy.',
          ),
        ),
        {
          type: 'blockquote',
          content: [
            p(
              t(
                'Invariant: Every exported artifact must be generated deterministically in-memory on the client without network calls or external rendering services.',
              ),
            ),
          ],
        },
        h(2, '2. Goals & Non-Goals'),
        {
          type: 'bulletList',
          content: [
            li([
              p(
                t('Goal: ', [{ type: 'bold' }]),
                t('Support A4, A5 and US Letter sizes in portrait and landscape orientations.'),
              ),
            ]),
            li([
              p(
                t('Goal: ', [{ type: 'bold' }]),
                t('Preserve headings, tables, task lists, and margin notes in sidecar JSON.'),
              ),
            ]),
            li([
              p(
                t('Non-Goal: ', [{ type: 'bold' }]),
                t('Real-time multi-user CRDT conflict resolution is deferred to a later milestone.'),
              ),
            ]),
          ],
        },
        h(2, '3. Component Responsibilities'),
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [th('Module'), th('Responsibility'), th('Budget')] },
            { type: 'tableRow', content: [td('pagination.ts'), td('Block measurement & page break calculation'), td('< 8 ms')] },
            { type: 'tableRow', content: [td('docxCodec.ts'), td('Bidirectional TipTap JSON ↔ OOXML mapping'), td('< 40 ms')] },
            { type: 'tableRow', content: [td('pageSetup.ts'), td('Margin clamping & @page print CSS generation'), td('< 1 ms')] },
          ],
        },
        h(2, '4. Interface Contract'),
        {
          type: 'codeBlock',
          attrs: { language: 'typescript' },
          content: [
            t(
              'export interface PageSetup {\n  pageSize: "A4" | "Letter" | "A5";\n  orientation: "portrait" | "landscape";\n  marginsMm: { top: number; right: number; bottom: number; left: number };\n}',
            ),
          ],
        },
        h(2, '5. Rollout Checklist'),
        {
          type: 'taskList',
          content: [
            task(true, 'Normalize margin bounds (10 mm – 50 mm) in pageSetup.ts'),
            task(true, 'Verify @page print CSS injection across Portrait and Landscape'),
            task(false, 'Complete headless Chromium visual-proof verification'),
          ],
        },
      ],
    },
  },
  {
    id: 'meeting-minutes',
    name: 'Meeting Minutes',
    category: 'Operations',
    description: 'Structured meeting record with attendees, agenda, decisions log, and action items.',
    defaultTitle: 'Meeting Minutes',
    content: {
      type: 'doc',
      content: [
        h(1, 'Weekly Product & Engineering Sync'),
        p(
          t('Date: ', [{ type: 'bold' }]),
          t('December 12, 2026  ·  '),
          t('Facilitator: ', [{ type: 'bold' }]),
          t('Hannah Bergmann  ·  '),
          t('Location: ', [{ type: 'bold' }]),
          t('Studio Room B'),
        ),
        h(2, '1. Attendees'),
        {
          type: 'bulletList',
          content: [
            li([p(t('Hannah Bergmann (Product Lead)'))]),
            li([p(t('David Chen (Frontend Architecture)'))]),
            li([p(t('Sofia Alvarez (QA & Release Engineering)'))]),
          ],
        },
        h(2, '2. Agenda Topics'),
        {
          type: 'orderedList',
          content: [
            li([p(t('Review template catalog and editorial typography standards'))]),
            li([p(t('Sign off on headless Chromium visual-proof verification checks'))]),
            li([p(t('Confirm release hygiene and zero-leak gate compliance'))]),
          ],
        },
        h(2, '3. Key Decisions'),
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [th('Topic'), th('Decision'), th('Owner')] },
            { type: 'tableRow', content: [td('Document Templates'), td('Ship embedded Word-ready local templates with zero network calls'), td('David')] },
            { type: 'tableRow', content: [td('Visual Proof'), td('Require screenshot inspection for editor & Page Setup modal'), td('Sofia')] },
          ],
        },
        h(2, '4. Action Items'),
        {
          type: 'taskList',
          content: [
            task(true, 'Finalize template JSON structures and unit tests (David — Dec 12)'),
            task(false, 'Run npm run proof and verify layout alignment (Sofia — Dec 12)'),
            task(false, 'Prepare release notes for milestone (Hannah — Dec 13)'),
          ],
        },
      ],
    },
  },
];

export function getTemplateById(id: DocumentTemplateId): DocumentTemplate | undefined {
  return DOCUMENT_TEMPLATES.find((tpl) => tpl.id === id);
}

export function cloneTemplateContent(template: DocumentTemplate, locale: 'de' | 'en' = 'en'): TipTapNode {
  const source = locale === 'de' && template.deContent ? template.deContent : template.content;
  return JSON.parse(JSON.stringify(source)) as TipTapNode;
}
