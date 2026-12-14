import { describe, expect, it } from 'vitest';
import { resolveCleanDoc, resolveCleanPageSetup } from '../src/core/cleanExport';
import {
  DEFAULT_COMMENTS,
  DEFAULT_DOCUMENT_CONTENT,
  DEFAULT_DOCUMENT_TITLE,
} from '../src/core/defaultDocument';
import { buildExportFile } from '../src/core/documentExport';
import { formatHeaderFooterText } from '../src/core/headerFooterTemplate';
import { detectMergeSourceType, parseMergeSource } from '../src/core/mailMergeSource';
import { computeDocumentMetrics } from '../src/core/metrics';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { exportMergedCombinedPdfBytes, exportPdfBytes } from '../src/core/pdf/exportPdf';
import {
  cloneTemplateContent,
  DOCUMENT_TEMPLATES,
  getTemplateById,
  SAMPLE_MERGE_CSV,
} from '../src/core/templates';
import {
  computeTocEntriesWithPages,
  documentHasToc,
  extractTocHeadings,
  resolveTocInHtml,
} from '../src/core/toc';
import type { PageSetup, TipTapNode } from '../src/types/document';

describe('OpenWrite Pro features (clean start, TOC, track changes clean export, mail merge, stats)', () => {
  it('starts on a clean blank sheet with empty title and zero comments', () => {
    expect(DEFAULT_DOCUMENT_TITLE).toBe('');
    expect(DEFAULT_COMMENTS).toEqual([]);
    expect(DEFAULT_DOCUMENT_CONTENT.content).toHaveLength(1);
    expect(DEFAULT_DOCUMENT_CONTENT.content?.[0]?.type).toBe('paragraph');
    expect(computeDocumentMetrics(DEFAULT_DOCUMENT_CONTENT).words).toBe(0);
  });

  it('ships 10 Word-grade templates including DIN 5008, Invoice, Review Contract, CV, Mail Merge, and Handbook', () => {
    expect(DOCUMENT_TEMPLATES.length).toBeGreaterThanOrEqual(10);

    const din = getTemplateById('business-letter');
    expect(din).toBeDefined();
    expect(cloneTemplateContent(din!, 'de').content?.length).toBeGreaterThan(4);

    const review = getTemplateById('review-contract');
    expect(review?.enableTracking).toBe(true);
    expect((review?.comments ?? []).length).toBeGreaterThanOrEqual(2);
    const reviewJson = JSON.stringify(cloneTemplateContent(review!, 'de'));
    expect(reviewJson).toContain('"type":"insertion"');
    expect(reviewJson).toContain('"type":"deletion"');

    const mergeTpl = getTemplateById('mail-merge-letter');
    expect(mergeTpl?.sampleMergeCsv).toBe(SAMPLE_MERGE_CSV);
    const parsedSample = parseMergeSource(SAMPLE_MERGE_CSV, 'csv');
    expect(parsedSample.records).toHaveLength(4);
    expect(parsedSample.fieldNames).toContain('Vorname');
    expect(parsedSample.fieldNames).toContain('Firma');
    expect(parsedSample.fieldNames).toContain('Betrag');

    const handbook = getTemplateById('handbook-toc');
    expect(documentHasToc(handbook?.content)).toBe(true);
  });

  it('parses TSV / OpenGrid clipboard tabular rows and detects source formats automatically', () => {
    const tsv = 'Anrede\tVorname\tFirma\tBetrag\nFrau\tElena\tMusterbau Nord GmbH\t2.480,00 EUR\nHerr\tThomas\tAlpenblick AG\t4.150,00 EUR';
    expect(detectMergeSourceType(tsv)).toBe('tsv');
    const parsed = parseMergeSource(tsv, detectMergeSourceType(tsv));
    expect(parsed.sourceType).toBe('tsv');
    expect(parsed.records).toHaveLength(2);
    expect(parsed.records[0].Firma).toBe('Musterbau Nord GmbH');
    expect(detectMergeSourceType('[{"Vorname":"Elena"}]')).toBe('json');
    expect(detectMergeSourceType('Vorname,Firma\nElena,Nord')).toBe('csv');
  });

  it('extracts H1-H3 TOC entries with multi-page numbers and clickable jump links', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'tableOfContents', attrs: { maxLevel: 3, title: 'Inhaltsverzeichnis' } },
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Kapitel Eins' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Einleitungstext.' }] },
        { type: 'pageBreak' },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Unterpunkt Zwei' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Details auf Seite zwei.' }] },
        { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Unterabschnitt Drei' }] },
      ],
    };

    expect(extractTocHeadings(doc, 3)).toHaveLength(3);
    const entries = computeTocEntriesWithPages(doc, DEFAULT_PAGE_SETUP);
    expect(entries[0].pageNumber).toBe(1);
    expect(entries[1].pageNumber).toBe(2);
    expect(entries[2].pageNumber).toBe(2);

    const rawHtml =
      '<div data-ow-toc="" data-max-level="3" data-toc-title="Inhaltsverzeichnis"></div>' +
      '<h1>Kapitel Eins</h1><p>Einleitungstext.</p><div data-type="pageBreak" class="ow-page-break"></div>' +
      '<h2>Unterpunkt Zwei</h2><p>Details.</p><h3>Unterabschnitt Drei</h3>';
    const resolved = resolveTocInHtml(rawHtml, doc, DEFAULT_PAGE_SETUP);
    expect(resolved).toContain('data-toc-heading-index="0"');
    expect(resolved).toContain('<span class="ow-toc-page">2</span>');
  });

  it('strips deletions and unwraps insertions cleanly when cleanExport is enabled', async () => {
    const dirtyDoc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Vertrag ' },
            {
              type: 'text',
              text: 'Altbestand ',
              marks: [{ type: 'deletion', attrs: { changeId: 'c1', author: 'A', date: '2026-12-12' } }],
            },
            {
              type: 'text',
              text: 'Neufassung',
              marks: [{ type: 'insertion', attrs: { changeId: 'c2', author: 'A', date: '2026-12-12' } }],
            },
          ],
        },
      ],
    };

    const clean = resolveCleanDoc(dirtyDoc);
    const htmlClean = await buildExportFile({
      format: 'html',
      title: 'Clean Test',
      doc: dirtyDoc,
      comments: [{ id: 'n1', author: 'Reviewer', quote: 'Vertrag', text: 'Note', createdAt: '', resolved: false }],
      pageSetup: DEFAULT_PAGE_SETUP,
      author: 'Reviewer',
      cleanExport: true,
    });
    const htmlText = await htmlClean.blob.text();
    expect(JSON.stringify(clean)).not.toContain('Altbestand');
    expect(JSON.stringify(clean)).toContain('Neufassung');
    expect(htmlText).toContain('Vertrag Neufassung');
    expect(htmlText).not.toContain('<ins');
    expect(htmlText).not.toContain('<del');
    expect(htmlText).not.toContain('<section class="ow-margin-notes">');

    const revisedSetup: PageSetup = {
      ...DEFAULT_PAGE_SETUP,
      header: {
        ...DEFAULT_PAGE_SETUP.header,
        revisions: { left: [{ changeId: 'r1', kind: 'insertion', start: 0, end: 2, author: 'A', date: '2026' }] },
      },
    };
    expect(resolveCleanPageSetup(revisedSetup).header.revisions).toBeUndefined();
  });

  it('supports double-brace header/footer placeholders ({{page}} / {{pages}}, {{date}})', () => {
    const out = formatHeaderFooterText('Seite {{page}} von {{pages}} · {{date}} · {{title}}', {
      title: 'Angebot',
      page: 2,
      total: 5,
      pageSize: 'A4',
      orientation: 'portrait',
      date: '2026-12-12',
    });
    expect(out).toBe('Seite 2 von 5 · 2026-12-12 · Angebot');
  });

  it('exports clickable TOC internal /GoTo links and multi-record Mail Merge combined PDF', async () => {
    const handbook = getTemplateById('handbook-toc')!;
    const pdfSingle = await exportPdfBytes(handbook.defaultTitle, handbook.content, [], DEFAULT_PAGE_SETUP);
    const singleText = new TextDecoder('latin1').decode(pdfSingle);
    expect(singleText.startsWith('%PDF-')).toBe(true);
    expect(singleText).toContain('/Subtype /Link');
    expect(singleText).toContain('/Dest [');

    const bundle = await exportMergedCombinedPdfBytes(
      [
        {
          title: 'Empfaenger 1',
          doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hallo Elena' }] }] },
        },
        {
          title: 'Empfaenger 2',
          doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hallo Thomas' }] }] },
        },
        {
          title: 'Empfaenger 3',
          doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hallo Miriam' }] }] },
        },
      ],
      'Sammel-Seriendruck',
    );
    const bundleText = new TextDecoder('latin1').decode(bundle);
    expect(bundleText).toContain('/Count 3');
    expect(bundleText).toContain('Hallo Elena');
    expect(bundleText).toContain('Hallo Thomas');
    expect(bundleText).toContain('Hallo Miriam');
  });

  it('computes extended document statistics including sentences, structure counts, and readability', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Titel' }] },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Dies ist ein kurzer Satz. Und noch ein klarer Satz!' }],
        },
        {
          type: 'table',
          content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Zelle' }] }] }] }],
        },
      ],
    };
    const stats = computeDocumentMetrics(doc);
    expect(stats.sentences).toBeGreaterThanOrEqual(2);
    expect(stats.headings).toBe(1);
    expect(stats.tables).toBe(1);
    expect(stats.speakingMinutes).toBeGreaterThanOrEqual(1);
    expect(stats.readabilityScore).not.toBeNull();
  });
});
