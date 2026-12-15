import { findHeaderFooterTokens, sanitizeBandTemplate } from './headerFooterTemplate';
import { readBandRevisions } from './bandRevisions';
import {
  normalizePageBorder,
  normalizePageColumns,
  normalizePageWatermark,
} from './pageLayout';
import type {
  BandVariant,
  HeaderFooterConfig,
  OwnPageBands,
  PageMargins,
  PageOrientation,
  PageSetup,
  PageSize,
} from '../types/document';

export interface BasePageDimension {
  widthMm: number;
  heightMm: number;
  baseWeight: number;
}

export const BASE_PAGE_DIMENSIONS: Record<PageSize, BasePageDimension> = {
  A4: { widthMm: 210, heightMm: 297, baseWeight: 44 },
  Letter: { widthMm: 215.9, heightMm: 279.4, baseWeight: 41 },
  // Page weights are measured in the built paged preview: documents of equal
  // paragraphs scanned by paragraph length; the smallest capacity that keeps
  // every paragraph on the sheet, floored, plus the 3 units the default bands
  // take. A4 (41.19) and Letter (38.30) come out at their constants that way.
  // A5 holds least for paragraphs of 68–83 characters, one modelled line but
  // two on the narrower sheet: 17.61.
  A5: { widthMm: 148, heightMm: 210, baseWeight: 20 },
};

export const PAGE_SIZES: readonly PageSize[] = ['A4', 'Letter', 'A5'];

/** True when a value names a paper size OpenWrite prints. */
export function isPageSize(value: unknown): value is PageSize {
  return typeof value === 'string' && (PAGE_SIZES as readonly string[]).includes(value);
}

export const MARGIN_PRESETS: Record<'normal' | 'narrow' | 'wide', PageMargins> = {
  normal: { top: 18, right: 20, bottom: 18, left: 20 },
  narrow: { top: 12, right: 12, bottom: 12, left: 12 },
  wide: { top: 25, right: 28, bottom: 25, left: 28 },
};

export const DEFAULT_PAGE_SETUP: PageSetup = {
  pageSize: 'A4',
  orientation: 'portrait',
  marginsMm: { ...MARGIN_PRESETS.normal },
  header: {
    enabled: true,
    left: '{title}',
    right: '{size}',
  },
  footer: {
    enabled: true,
    left: 'OpenWrite',
    right: 'Page {page} of {total}',
  },
  columns: { count: 1, gapMm: 6, divider: false },
};

export const MIN_MARGIN_MM = 5;
export const MAX_MARGIN_MM = 60;

/** Clamp a margin in millimeters to a safe printable range. */
export function clampMarginMm(value: number, fallback = 18): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_MARGIN_MM, Math.max(MIN_MARGIN_MM, Math.round(value)));
}

/** Read one band of a stored or imported page setup; its halves pass through the band rules. */
function readBand(raw: Partial<HeaderFooterConfig> | undefined, fallback: HeaderFooterConfig): HeaderFooterConfig {
  const left = sanitizeBandTemplate(typeof raw?.left === 'string' ? raw.left : fallback.left);
  const right = sanitizeBandTemplate(typeof raw?.right === 'string' ? raw.right : fallback.right);
  // The records of a band are read with its halves, so a broken store never
  // reaches the editor as a change the review could resolve into a cut.
  const revisions = readBandRevisions(left, right, raw?.revisions);
  return {
    enabled: raw?.enabled ?? fallback.enabled,
    left,
    right,
    ...(revisions ? { revisions } : {}),
  };
}

/** Normalize partial or persisted page setup into a complete, valid PageSetup. */
export function normalizePageSetup(raw?: Partial<PageSetup> | null): PageSetup {
  const pageSize: PageSize = isPageSize(raw?.pageSize) ? raw.pageSize : 'A4';
  const orientation: PageOrientation = raw?.orientation === 'landscape' ? 'landscape' : 'portrait';
  const rawMargins = raw?.marginsMm;

  const marginsMm: PageMargins = {
    top: clampMarginMm(rawMargins?.top ?? DEFAULT_PAGE_SETUP.marginsMm.top, DEFAULT_PAGE_SETUP.marginsMm.top),
    right: clampMarginMm(rawMargins?.right ?? DEFAULT_PAGE_SETUP.marginsMm.right, DEFAULT_PAGE_SETUP.marginsMm.right),
    bottom: clampMarginMm(rawMargins?.bottom ?? DEFAULT_PAGE_SETUP.marginsMm.bottom, DEFAULT_PAGE_SETUP.marginsMm.bottom),
    left: clampMarginMm(rawMargins?.left ?? DEFAULT_PAGE_SETUP.marginsMm.left, DEFAULT_PAGE_SETUP.marginsMm.left),
  };

  const header = readBand(raw?.header, DEFAULT_PAGE_SETUP.header);
  const footer = readBand(raw?.footer, DEFAULT_PAGE_SETUP.footer);
  const firstPage = readNamedBands(raw?.firstPage);
  const evenPage = readNamedBands(raw?.evenPage);

  // Columns are serialized only when the setup names them: a document that
  // never carried a column layout must not gain one in its stored copy.
  const columns = normalizePageColumns(raw?.columns);
  const watermark = normalizePageWatermark(raw?.watermark);
  const pageBorder = normalizePageBorder(raw?.pageBorder);

  return {
    pageSize,
    orientation,
    marginsMm,
    header,
    footer,
    ...(columns ? { columns } : {}),
    ...(watermark ? { watermark } : {}),
    ...(pageBorder ? { pageBorder } : {}),
    ...(firstPage ? { firstPage } : {}),
    ...(evenPage ? { evenPage } : {}),
  };
}

/**
 * The bands of the first page or of the even pages, when the document carries
 * bands of its own for them.
 *
 * A band that is not there is the running band of the document, so only the
 * bands the file named survive. A band that is there but empty is a band that
 * stays off — the title page then shows no head at all.
 */
function readNamedBands(raw: Partial<OwnPageBands> | undefined): OwnPageBands | undefined {
  if (!raw) return undefined;
  const empty: HeaderFooterConfig = { enabled: false, left: '', right: '' };
  const bands: OwnPageBands = {};
  if (raw.header) bands.header = readBand(raw.header, empty);
  if (raw.footer) bands.footer = readBand(raw.footer, empty);
  return bands.header || bands.footer ? bands : undefined;
}

/**
 * The bands a variant of a page names as its own — the running variant names
 * both bands of the document, so the lookup is the same for every variant.
 */
export function bandsOfVariant(setup: PageSetup, variant: BandVariant): OwnPageBands {
  if (variant === 'first') return setup.firstPage ?? {};
  if (variant === 'even') return setup.evenPage ?? {};
  return { header: setup.header, footer: setup.footer };
}

/**
 * The bands a page shows.
 *
 * The first page may carry a head and a foot of its own — the title page of a
 * document. The even pages may carry bands of their own too, for a document
 * printed on both sides. Every other page shows the running bands, and so does
 * a page whose variant names only one of the two bands.
 */
export function bandsForPage(
  setup: PageSetup,
  page: number,
): { header: HeaderFooterConfig; footer: HeaderFooterConfig } {
  const variant: BandVariant = page === 1 ? 'first' : page % 2 === 0 ? 'even' : 'running';
  const bands = bandsOfVariant(setup, variant);
  return { header: bands.header ?? setup.header, footer: bands.footer ?? setup.footer };
}

/**
 * True when a band belongs to the first page instead of running through the
 * document — the band a click on the title page opens.
 */
export function isFirstPageBand(
  setup: PageSetup,
  band: 'header' | 'footer',
): boolean {
  return Boolean(setup.firstPage?.[band]);
}

/**
 * True when a band belongs to the even pages instead of running through the
 * document — the band a click on the back of a sheet opens.
 */
export function isEvenPageBand(
  setup: PageSetup,
  band: 'header' | 'footer',
): boolean {
  return Boolean(setup.evenPage?.[band]);
}

/**
 * True when one of the bands a page shows carries the `{author}` token.
 *
 * The token is a field that shows the author the document names, so an export
 * names an author in the properties of the file only when a band asks for it:
 * a document without the token names none.
 */
export function bandsCarryAuthor(setup: PageSetup | undefined): boolean {
  if (!setup) return false;
  const bands = [
    setup.header,
    setup.footer,
    setup.firstPage?.header,
    setup.firstPage?.footer,
    setup.evenPage?.header,
    setup.evenPage?.footer,
  ];
  // The raw halves count, the deleted words among them: a deleted field keeps
  // the name it last showed.
  return bands.some(
    (band) =>
      band?.enabled &&
      [band.left, band.right].some((half) =>
        findHeaderFooterTokens(half).some(({ token }) => token === 'author'),
      ),
  );
}

export interface EffectivePageDimensions {
  widthMm: number;
  heightMm: number;
  contentWidthMm: number;
  contentHeightMm: number;
  maxWeightPerPage: number;
}

/** Compute effective page size and pagination capacity from PageSetup. */
export function getEffectivePageDimensions(setup: PageSetup): EffectivePageDimensions {
  const base = BASE_PAGE_DIMENSIONS[setup.pageSize];
  const isLandscape = setup.orientation === 'landscape';
  const widthMm = isLandscape ? base.heightMm : base.widthMm;
  const heightMm = isLandscape ? base.widthMm : base.heightMm;

  const contentWidthMm = Math.max(60, widthMm - setup.marginsMm.left - setup.marginsMm.right);
  const contentHeightMm = Math.max(60, heightMm - setup.marginsMm.top - setup.marginsMm.bottom);

  const defaultContentHeight = base.heightMm - DEFAULT_PAGE_SETUP.marginsMm.top - DEFAULT_PAGE_SETUP.marginsMm.bottom;
  const defaultContentWidth = base.widthMm - DEFAULT_PAGE_SETUP.marginsMm.left - DEFAULT_PAGE_SETUP.marginsMm.right;
  const heightRatio = contentHeightMm / defaultContentHeight;
  const widthFactor = Math.min(1.35, Math.max(0.75, contentWidthMm / defaultContentWidth));

  // Reserve minor vertical space when header/footer bands are active.
  const bandDeduction = (setup.header.enabled ? 1.5 : 0) + (setup.footer.enabled ? 1.5 : 0);
  const rawWeight = base.baseWeight * heightRatio * Math.sqrt(widthFactor) - bandDeduction;

  return {
    widthMm,
    heightMm,
    contentWidthMm,
    contentHeightMm,
    maxWeightPerPage: Math.max(12, Math.round(rawWeight * 10) / 10),
  };
}
