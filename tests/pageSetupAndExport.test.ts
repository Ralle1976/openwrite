import { describe, expect, it } from 'vitest';
import {
  buildExportFilename,
  buildPrintPageCss,
  buildSidecarDocument,
  sanitizeFilename,
} from '../src/core/exportHelpers';
import {
  clampMarginMm,
  DEFAULT_PAGE_SETUP,
  getEffectivePageDimensions,
  MARGIN_PRESETS,
  MAX_MARGIN_MM,
  MIN_MARGIN_MM,
  normalizePageSetup,
} from '../src/core/pageSetup';
import { formatHeaderFooterText, resolveHeaderFooter } from '../src/core/headerFooterTemplate';
import { paginateHtmlBlocks } from '../src/core/pagination';
import type { PageSize, PageSetup, TipTapNode } from '../src/types/document';

describe('PageSetup model and dimensions (v0.4)', () => {
  it('normalizes partial or invalid page setup safely with clamped margins', () => {
    const normalized = normalizePageSetup({
      pageSize: 'Letter',
      orientation: 'landscape',
      marginsMm: { top: 2, right: 999, bottom: Number.NaN, left: 15 },
    });

    expect(normalized.pageSize).toBe('Letter');
    expect(normalized.orientation).toBe('landscape');
    expect(normalized.marginsMm).toEqual({
      top: MIN_MARGIN_MM,
      right: MAX_MARGIN_MM,
      bottom: DEFAULT_PAGE_SETUP.marginsMm.bottom,
      left: 15,
    });
    expect(clampMarginMm(Number.POSITIVE_INFINITY, 20)).toBe(20);
  });

  it('swaps width/height in landscape and scales pagination capacity with margins', () => {
    const portraitDims = getEffectivePageDimensions(DEFAULT_PAGE_SETUP);
    expect(portraitDims.widthMm).toBe(210);
    expect(portraitDims.heightMm).toBe(297);

    const landscapeSetup: PageSetup = {
      ...DEFAULT_PAGE_SETUP,
      orientation: 'landscape',
    };
    const landscapeDims = getEffectivePageDimensions(landscapeSetup);
    expect(landscapeDims.widthMm).toBe(297);
    expect(landscapeDims.heightMm).toBe(210);

    const narrowSetup: PageSetup = {
      ...DEFAULT_PAGE_SETUP,
      marginsMm: { ...MARGIN_PRESETS.narrow },
    };
    const wideSetup: PageSetup = {
      ...DEFAULT_PAGE_SETUP,
      marginsMm: { ...MARGIN_PRESETS.wide },
    };

    expect(getEffectivePageDimensions(narrowSetup).maxWeightPerPage).toBeGreaterThan(
      getEffectivePageDimensions(wideSetup).maxWeightPerPage,
    );
  });

  it('paginates blocks according to PageSetup orientation and margins', () => {
    const blocks = Array.from(
      { length: 24 },
      (_, idx) => `<p>Paragraph ${idx + 1}: ${'Deterministic layout test. '.repeat(6)}</p>`,
    );

    const narrowPages = paginateHtmlBlocks(blocks, {
      ...DEFAULT_PAGE_SETUP,
      marginsMm: { ...MARGIN_PRESETS.narrow },
    });
    const widePages = paginateHtmlBlocks(blocks, {
      ...DEFAULT_PAGE_SETUP,
      marginsMm: { ...MARGIN_PRESETS.wide },
    });

    expect(widePages.length).toBeGreaterThanOrEqual(narrowPages.length);
    expect(widePages[0].pageNumber).toBe(1);
  });

  it('offers A5 beside A4 and Letter with the smaller text area', () => {
    expect(normalizePageSetup({ pageSize: 'A5' }).pageSize).toBe('A5');
    expect(normalizePageSetup({ pageSize: 'A3' as PageSize }).pageSize).toBe('A4');

    const a5 = getEffectivePageDimensions({ ...DEFAULT_PAGE_SETUP, pageSize: 'A5' });
    expect(a5.widthMm).toBe(148);
    expect(a5.heightMm).toBe(210);
    expect(a5.contentWidthMm).toBe(108);
    expect(a5.contentHeightMm).toBe(174);

    const landscape = getEffectivePageDimensions({
      ...DEFAULT_PAGE_SETUP,
      pageSize: 'A5',
      orientation: 'landscape',
    });
    expect(landscape.widthMm).toBe(210);
    expect(landscape.heightMm).toBe(148);
  });
});

describe('Header & footer formatting (v0.4)', () => {
  it('formats dynamic tokens including German page numbering (Seite X von Y)', () => {
    const formatted = formatHeaderFooterText('Seite {page} von {total} — {title} ({size}, {date})', {
      title: 'Quartalsbericht',
      page: 2,
      total: 5,
      pageSize: 'A4',
      orientation: 'landscape',
      date: '2026-12-02',
    });

    expect(formatted).toBe('Seite 2 von 5 — Quartalsbericht (A4 Landscape, 2026-12-02)');
  });

  it('returns null when header or footer is disabled and falls back to Untitled Document', () => {
    const ctx = {
      title: '   ',
      page: 1,
      total: 3,
      pageSize: 'Letter' as const,
      orientation: 'portrait' as const,
      date: '2026-12-02',
    };

    expect(resolveHeaderFooter({ enabled: false, left: '{title}', right: '{page}' }, ctx)).toBeNull();
    expect(
      resolveHeaderFooter({ enabled: true, left: '{title}', right: 'Seite {page} von {total}' }, ctx),
    ).toEqual({
      left: 'Untitled Document',
      right: 'Seite 1 von 3',
    });
  });
});

describe('Export helpers & print CSS (v0.4)', () => {
  it('sanitizes filenames and builds deterministic export names', () => {
    expect(sanitizeFilename('  Q4 Architecture / Brief!  ')).toBe('q4-architecture-brief');
    expect(sanitizeFilename('   ')).toBe('untitled-document');
    expect(buildExportFilename('Project Plan', 'docx')).toBe('project-plan.docx');
    expect(buildExportFilename('Project Plan', 'html')).toBe('project-plan.html');
    expect(buildExportFilename('Project Plan', 'md')).toBe('project-plan.md');
    expect(buildExportFilename('Project Plan', 'openwrite.json')).toBe('project-plan.openwrite.json');
  });

  it('builds versioned sidecar documents with normalized PageSetup', () => {
    const doc: TipTapNode = { type: 'doc', content: [{ type: 'paragraph' }] };
    const sidecar = buildSidecarDocument('My Draft', doc, [], {
      ...DEFAULT_PAGE_SETUP,
      pageSize: 'Letter',
      orientation: 'landscape',
    });

    expect(sidecar.version).toBe('0.4');
    expect(sidecar.title).toBe('My Draft');
    expect(sidecar.pageSetup?.pageSize).toBe('Letter');
    expect(sidecar.pageSetup?.orientation).toBe('landscape');
  });

  it('generates @page print CSS for A4, A5 and Letter in both orientations', () => {
    expect(buildPrintPageCss(DEFAULT_PAGE_SETUP)).toBe('@page { size: A4 portrait; margin: 0; }');
    expect(
      buildPrintPageCss({
        ...DEFAULT_PAGE_SETUP,
        pageSize: 'Letter',
        orientation: 'landscape',
      }),
    ).toBe('@page { size: letter landscape; margin: 0; }');
    expect(
      buildPrintPageCss({
        ...DEFAULT_PAGE_SETUP,
        pageSize: 'A5',
        orientation: 'landscape',
      }),
    ).toBe('@page { size: A5 landscape; margin: 0; }');
  });
});
