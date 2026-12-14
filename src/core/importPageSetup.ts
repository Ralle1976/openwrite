/**
 * The parts of an imported page setup that OpenWrite cannot show.
 *
 * A file may carry a paper size OpenWrite does not print, a gutter or a
 * mirrored margin. Whatever does not fit is named here, so the import can tell
 * the user what was left out instead of dropping it in silence.
 */
import { normalizePageSetup } from './pageSetup';
import type { HeaderFooterConfig, OwnPageBands, PageSize, PageSetup } from '../types/document';

export type PageSetupLoss =
  /** The paper is none of the sizes OpenWrite prints. */
  | 'paperSize'
  /** The file carries a gutter, mirrored margins or another detail without a place in the model. */
  | 'pageSetupDetails'
  /** The file has a band for the first page that could not be read. */
  | 'firstPageBand'
  /** The file carries bands for the even pages that stay unused. */
  | 'evenOddBands'
  /** The file has more than one section with its own bands. */
  | 'sectionBands'
  /** A field of the band means something OpenWrite cannot show. */
  | 'bandFields'
  /** The band carries tracked changes, shown with them accepted. */
  | 'bandRevisions'
  /** The band carries more than one line, a table, an image or a third part. */
  | 'bandLayout';

/** The known papers by their short and their long side, in millimetres. */
const KNOWN_PAPERS: ReadonlyArray<{ pageSize: PageSize; shortMm: number; longMm: number }> = [
  { pageSize: 'Letter', shortMm: 215.9, longMm: 279.4 },
  { pageSize: 'A4', shortMm: 210, longMm: 297 },
  { pageSize: 'A5', shortMm: 148, longMm: 210 },
];

/**
 * The paper size of a sheet.
 *
 * A sheet of a size OpenWrite does not print is taken as A4, and the import
 * says that the paper size was left out.
 */
export function readPaperSize(
  shortMm: number,
  longMm: number,
): { pageSize: PageSize; known: boolean } {
  const paper = KNOWN_PAPERS.find(
    (candidate) => Math.abs(shortMm - candidate.shortMm) < 3 && Math.abs(longMm - candidate.longMm) < 3,
  );

  if (paper) return { pageSize: paper.pageSize, known: true };
  return { pageSize: 'A4', known: false };
}

/**
 * The parts that were left out, without a repetition.
 *
 * Two findings of the same kind name the same thing to the user, so they are
 * listed once.
 */
export function uniqueLosses(losses: PageSetupLoss[]): PageSetupLoss[] {
  return Array.from(new Set(losses));
}

/** The bands of an imported file, built by the band rules. */
export interface ImportedBands {
  header?: HeaderFooterConfig;
  footer?: HeaderFooterConfig;
  /** The header of the first page, when the file has a title page of its own. */
  firstPageHeader?: HeaderFooterConfig;
  /** The footer of the first page, when the file has a title page of its own. */
  firstPageFooter?: HeaderFooterConfig;
  /** The header of the even pages, when the file carries one for them. */
  evenPageHeader?: HeaderFooterConfig;
  /** The footer of the even pages, when the file carries one for them. */
  evenPageFooter?: HeaderFooterConfig;
}

/**
 * Put the bands of an imported file into a page setup.
 *
 * A band the file does not carry is switched off: the default band of the
 * editor would claim a band that the file never had.
 */
export function withImportedBands(
  setup: PageSetup | undefined,
  bands: ImportedBands,
): PageSetup | undefined {
  if (
    !setup &&
    bands.header === undefined &&
    bands.footer === undefined &&
    bands.firstPageHeader === undefined &&
    bands.firstPageFooter === undefined &&
    bands.evenPageHeader === undefined &&
    bands.evenPageFooter === undefined
  ) {
    return undefined;
  }

  const base = setup ?? normalizePageSetup(undefined);
  const firstPage = namedBandsOf(bands.firstPageHeader, bands.firstPageFooter);
  const evenPage = namedBandsOf(bands.evenPageHeader, bands.evenPageFooter);
  return {
    ...base,
    header: bandOf(base.header, bands.header),
    footer: bandOf(base.footer, bands.footer),
    ...(firstPage ? { firstPage } : {}),
    ...(evenPage ? { evenPage } : {}),
  };
}

/**
 * The bands of one kind of page of an imported file — the first page or the
 * even pages. Only the bands the file names for that page are its own, an
 * empty one included; the others stay the running bands of the document.
 */
function namedBandsOf(
  header: HeaderFooterConfig | undefined,
  footer: HeaderFooterConfig | undefined,
): OwnPageBands | undefined {
  if (header === undefined && footer === undefined) return undefined;
  return {
    ...(header !== undefined ? { header } : {}),
    ...(footer !== undefined ? { footer } : {}),
  };
}

/** The band of an imported file, or a switched-off band when the file has none. */
function bandOf(current: HeaderFooterConfig, band: HeaderFooterConfig | undefined): HeaderFooterConfig {
  if (band === undefined) return { ...current, enabled: false };
  return band;
}
