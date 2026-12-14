/**
 * The page setup of an OpenDocument file.
 *
 * OpenDocument keeps the paper and the margins in a page layout and the bands
 * on the master page that uses that layout: `style:header` and `style:footer`
 * for every page, `style:header-first` for the first page and
 * `style:header-left` for the even ones. This module reads both and names what
 * does not fit into OpenWrite's model.
 */
import { readOdtBandText, type OdtBandText } from './odtBands';
import { importedBandFromParts } from './headerFooterImport';
import {
  readPaperSize,
  uniqueLosses,
  withImportedBands,
  type PageSetupLoss,
} from './importPageSetup';
import { findChild, findChildren, type XmlNode } from './odtXml';
import { DEFAULT_PAGE_SETUP, normalizePageSetup } from './pageSetup';
import type { PageSetup } from '../types/document';

/** What an OpenDocument file says about the page and the bands. */
export interface OdtPageSetup {
  /** The page setup of the file, empty when the file describes no page. */
  pageSetup?: PageSetup;
  /** The parts of the file that OpenWrite could not take over. */
  losses: PageSetupLoss[];
}

/** The millimeters of a length of an OpenDocument file. */
export function parseLengthMm(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = /^([0-9]+(?:\.[0-9]+)?)(mm|cm|in|pt)$/i.exec(raw.trim());
  if (!m) return null;
  const val = Number.parseFloat(m[1]);
  const unit = m[2].toLowerCase();
  switch (unit) {
    case 'mm':
      return val;
    case 'cm':
      return val * 10;
    case 'in':
      return val * 25.4;
    case 'pt':
      return val * (25.4 / 72);
    default:
      return null;
  }
}

/** The master pages of the file, in the order they are written. */
function readMasterPages(stylesRoot: XmlNode | null): XmlNode[] {
  const masterStyles = findChild(stylesRoot, 'office:master-styles');
  if (!masterStyles) return [];
  return findChildren(masterStyles, 'style:master-page');
}

/**
 * The page layout of the file.
 *
 * The layout of the master page that carries the bands is the layout of the
 * document; a file without a master page keeps the first layout it has.
 */
function readPageLayout(stylesRoot: XmlNode | null, layoutName: string | undefined): XmlNode | undefined {
  const autoStyles = findChild(stylesRoot, 'office:automatic-styles');
  const layouts = findChildren(autoStyles, 'style:page-layout');
  if (layouts.length === 0) return undefined;

  if (layoutName) {
    const named = layouts.find((layout) => layout.attrs['style:name'] === layoutName);
    if (named) return named;
  }
  return layouts[0];
}

/** The paper and the margins of a page layout. */
function readGeometry(
  stylesRoot: XmlNode | null,
  layoutName: string | undefined,
  losses: PageSetupLoss[],
): PageSetup | undefined {
  const layout = readPageLayout(stylesRoot, layoutName);
  const props = findChild(layout, 'style:page-layout-properties');
  if (!props) return undefined;

  const widthMm = parseLengthMm(props.attrs['fo:page-width']);
  const heightMm = parseLengthMm(props.attrs['fo:page-height']);
  const orientationAttr = props.attrs['style:print-orientation'];
  const orientation =
    orientationAttr === 'landscape' || (widthMm && heightMm && widthMm > heightMm)
      ? 'landscape'
      : 'portrait';

  const paper = readPaperSize(
    widthMm && heightMm ? Math.min(widthMm, heightMm) : 210,
    widthMm && heightMm ? Math.max(widthMm, heightMm) : 297,
  );
  if (!paper.known) losses.push('paperSize');

  const marginOf = (name: string, fallback: number) => {
    const value = parseLengthMm(props.attrs[name]);
    return value !== null ? Math.round(value) : fallback;
  };

  const left = marginOf('fo:margin-left', DEFAULT_PAGE_SETUP.marginsMm.left);
  const right = marginOf('fo:margin-right', DEFAULT_PAGE_SETUP.marginsMm.right);
  // A mirrored layout swaps the margins of the even pages; OpenWrite keeps
  // one pair of margins for every page.
  if (props.attrs['style:page-usage'] === 'mirrored' && left !== right) losses.push('pageSetupDetails');

  return normalizePageSetup({
    pageSize: paper.pageSize,
    orientation,
    marginsMm: {
      top: marginOf('fo:margin-top', DEFAULT_PAGE_SETUP.marginsMm.top),
      right,
      bottom: marginOf('fo:margin-bottom', DEFAULT_PAGE_SETUP.marginsMm.bottom),
      left,
    },
  });
}

/** The band of a kind that the master pages carry. */
function findBand(masterPages: XmlNode[], tag: string): XmlNode | undefined {
  for (const page of masterPages) {
    const node = findChild(page, tag);
    if (node) return node;
  }
  return undefined;
}

/**
 * The text of a band of a master page.
 *
 * A band the file hides (`style:display="false"`) is an empty one: the page
 * it belongs to shows no head at all there.
 */
function readBand(node: XmlNode | undefined): OdtBandText | undefined {
  if (!node) return undefined;
  if (node.attrs['style:display'] === 'false') {
    return {
      text: '',
      parts: [],
      unknownField: false,
      richLayout: false,
      extraParts: false,
      revisions: false,
    };
  }
  return readOdtBandText(node);
}

/** True when a master page carries a band of any kind. */
function carriesBands(page: XmlNode): boolean {
  return BAND_TAGS.some((tag) => findChild(page, tag) !== undefined);
}

/** The bands a master page may carry: the running ones, those of the first page and those of the left pages. */
const BAND_TAGS = [
  'style:header',
  'style:footer',
  'style:header-first',
  'style:footer-first',
  'style:header-left',
  'style:footer-left',
];

/**
 * Read the page setup and the bands of an OpenDocument file.
 *
 * A file that describes no page and no band leaves the page setup of the
 * editor as it is; everything else is taken over.
 */
export function readOdtPageSetup(stylesRoot: XmlNode | null): OdtPageSetup {
  const losses: PageSetupLoss[] = [];
  const masterPages = readMasterPages(stylesRoot);

  // OpenDocument has no band of the right pages: `style:header` is the band of
  // every page, and `style:header-left` the one the even pages carry instead.
  const header = readBand(findBand(masterPages, 'style:header'));
  const footer = readBand(findBand(masterPages, 'style:footer'));
  const firstHeader = readBand(findBand(masterPages, 'style:header-first'));
  const firstFooter = readBand(findBand(masterPages, 'style:footer-first'));
  const evenHeader = readBand(findBand(masterPages, 'style:header-left'));
  const evenFooter = readBand(findBand(masterPages, 'style:footer-left'));

  const pagesWithBands = masterPages.filter(carriesBands);
  if (pagesWithBands.length > 1) losses.push('sectionBands');

  const bands = [header, footer, firstHeader, firstFooter, evenHeader, evenFooter];
  if (bands.some((band) => band?.unknownField)) losses.push('bandFields');
  if (bands.some((band) => band?.richLayout || band?.extraParts)) losses.push('bandLayout');
  // A band whose changes do not ride on the parts — a rich layout that hides
  // the words, or regions no marker in the line points at — is accepted, and
  // the notice says so. Changes that ride on the parts come back as records.
  const carriesBandRevisions = (band: OdtBandText | undefined): boolean =>
    Boolean(band?.parts.some((part) => part.kind !== 'text'));
  if (bands.some((band) => band?.revisions && !carriesBandRevisions(band))) {
    losses.push('bandRevisions');
  }

  // The layout of the master page that carries the bands describes the page.
  const referencePage = pagesWithBands[0] ?? masterPages[0];

  const geometry = readGeometry(
    stylesRoot,
    referencePage?.attrs['style:page-layout-name'],
    losses,
  );

  return {
    pageSetup: withImportedBands(geometry, {
      header: importedBandFromParts(header?.parts),
      footer: importedBandFromParts(footer?.parts),
      // A variant band the file does not name stays away, so the page keeps
      // the running band it shows.
      firstPageHeader: firstHeader ? importedBandFromParts(firstHeader.parts) : undefined,
      firstPageFooter: firstFooter ? importedBandFromParts(firstFooter.parts) : undefined,
      evenPageHeader: evenHeader ? importedBandFromParts(evenHeader.parts) : undefined,
      evenPageFooter: evenFooter ? importedBandFromParts(evenFooter.parts) : undefined,
    }),
    losses: uniqueLosses(losses),
  };
}
