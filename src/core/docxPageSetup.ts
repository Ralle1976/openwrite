/**
 * The page setup of a Word file.
 *
 * Word keeps the paper, the margins and the band references of a section in
 * `w:sectPr`, the bands themselves in their own parts of the archive and the
 * link to a band in the relations of the document. Whether the even pages
 * print bands of their own is a switch of the document in `word/settings.xml`.
 * This module reads all of it and names what does not fit into OpenWrite's
 * model.
 */
import JSZip from 'jszip';
import { ArchiveLimitError, loadDocumentArchive } from './zipGuards';
import { readDocxBand, readDocxRelations } from './docxBands';
import { importedBand, importedBandFromParts } from './headerFooterImport';
import {
  readPaperSize,
  uniqueLosses,
  withImportedBands,
  type PageSetupLoss,
} from './importPageSetup';
import { findChild, findChildren, parseXml, type XmlNode } from './odtXml';
import { DEFAULT_PAGE_SETUP, normalizePageSetup } from './pageSetup';
import type { PageSize, PageSetup } from '../types/document';

/** Twips in one millimeter. */
const TWIPS_PER_MM = 1440 / 25.4;

/** What a Word file says about the page and the bands. */
export interface DocxPageSetup {
  /** The page setup of the file, empty when the file describes no page. */
  pageSetup?: PageSetup;
  /** The title of the document, when the file carries one. */
  title?: string;
  /** The parts of the file that OpenWrite could not take over. */
  losses: PageSetupLoss[];
}

/** One section of the document: its properties and how much text it holds. */
interface DocxSection {
  properties: XmlNode;
  paragraphs: number;
}

/** The paper and the margins of a section. */
interface DocxGeometry {
  pageSize: PageSize;
  orientation: 'portrait' | 'landscape';
  marginsMm: { top: number; right: number; bottom: number; left: number };
}

/** The millimeters of a value in twips, empty when the value is not a number. */
function twipsToMm(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value)) return null;
  return value / TWIPS_PER_MM;
}

/** The paragraphs of a block, the ones inside a table cell counted as well. */
function countParagraphs(node: XmlNode): number {
  let count = 0;
  for (const child of node.children) {
    if (typeof child === 'string') continue;
    if (child.tag === 'w:p') count += 1;
    else count += countParagraphs(child);
  }
  return count;
}

/** The sections of the document, in the order they are written. */
function readSections(body: XmlNode): DocxSection[] {
  const sections: DocxSection[] = [];
  let paragraphs = 0;

  for (const child of body.children) {
    if (typeof child === 'string') continue;

    if (child.tag === 'w:p') {
      paragraphs += 1;
      const properties = findChild(findChild(child, 'w:pPr'), 'w:sectPr');
      if (properties) {
        sections.push({ properties, paragraphs });
        paragraphs = 0;
      }
      continue;
    }

    if (child.tag === 'w:tbl') {
      paragraphs += countParagraphs(child);
      continue;
    }

    if (child.tag === 'w:sectPr') {
      sections.push({ properties: child, paragraphs });
      paragraphs = 0;
    }
  }

  return sections;
}

/**
 * The section that describes the document best.
 *
 * OpenWrite has one page setup for the whole document, so the section with
 * the most text wins; a tie goes to the first section.
 */
function dominantSection(sections: DocxSection[]): XmlNode | undefined {
  if (sections.length === 0) return undefined;

  let best = sections[0];
  for (const section of sections) {
    if (section.paragraphs > best.paragraphs) best = section;
  }
  return best.properties;
}

/** The paper and the margins of a section. */
function readGeometry(section: XmlNode, losses: PageSetupLoss[]): DocxGeometry | undefined {
  const size = findChild(section, 'w:pgSz');
  const margins = findChild(section, 'w:pgMar');
  if (!size && !margins) return undefined;

  const width = twipsToMm(size?.attrs['w:w']);
  const height = twipsToMm(size?.attrs['w:h']);
  const isLandscape =
    (size?.attrs['w:orient'] ?? '').toLowerCase() === 'landscape' ||
    (width !== null && height !== null && width > height);

  let pageSize: PageSize = 'A4';
  if (width !== null && height !== null) {
    const paper = readPaperSize(Math.min(width, height), Math.max(width, height));
    pageSize = paper.pageSize;
    if (!paper.known) losses.push('paperSize');
  }

  const gutter = Number.parseInt(margins?.attrs['w:gutter'] ?? '0', 10);
  if (Number.isFinite(gutter) && gutter > 0) losses.push('pageSetupDetails');

  const marginOf = (name: string, fallback: number) => {
    const value = twipsToMm(margins?.attrs[name]);
    return value === null ? fallback : Math.round(value);
  };

  return {
    pageSize,
    orientation: isLandscape ? 'landscape' : 'portrait',
    marginsMm: {
      top: marginOf('w:top', DEFAULT_PAGE_SETUP.marginsMm.top),
      right: marginOf('w:right', DEFAULT_PAGE_SETUP.marginsMm.right),
      bottom: marginOf('w:bottom', DEFAULT_PAGE_SETUP.marginsMm.bottom),
      left: marginOf('w:left', DEFAULT_PAGE_SETUP.marginsMm.left),
    },
  };
}

/** The band reference of one kind, e.g. the one of the first page. */
function referenceOfType(references: XmlNode[], type: string): XmlNode | undefined {
  return references.find((reference) => (reference.attrs['w:type'] ?? 'default') === type);
}

/** True when a switch of a Word file is on; a value of `false`, `0` or `off` turns it off. */
function isOn(node: XmlNode | undefined): boolean {
  if (!node) return false;
  const value = (node.attrs['w:val'] ?? '').toLowerCase();
  return value !== 'false' && value !== '0' && value !== 'off';
}

/**
 * Whether the settings of a Word file turn the bands of the even pages on.
 *
 * The switch counts for the whole document; without it Word ignores every
 * band of the even pages.
 */
async function hasEvenAndOddHeaders(zip: JSZip): Promise<boolean> {
  const file = zip.file('word/settings.xml');
  if (!file) return false;
  const root = parseXml(await file.async('string'));
  return isOn(root ? findChild(root, 'w:evenAndOddHeaders') : undefined);
}

/** The title of the document, when the file carries one. */
async function readTitle(zip: JSZip): Promise<string | undefined> {
  const file = zip.file('docProps/core.xml');
  if (!file) return undefined;

  const root = parseXml(await file.async('string'));
  const title = findChild(root, 'dc:title');
  if (!title) return undefined;

  const text = title.children
    .filter((child): child is string => typeof child === 'string')
    .join('')
    .trim();
  return text || undefined;
}

/**
 * Read the page setup and the bands of a Word file.
 *
 * A file that describes no page and no band leaves the page setup of the
 * editor as it is; everything else is taken over.
 */
export async function readDocxPageSetup(arrayBuffer: ArrayBuffer): Promise<DocxPageSetup> {
  const losses: PageSetupLoss[] = [];

  let zip: JSZip;
  try {
    zip = await loadDocumentArchive(arrayBuffer);
  } catch (err) {
    if (err instanceof ArchiveLimitError) throw err;
    return { losses };
  }

  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return { losses };

  const root = parseXml(await documentFile.async('string'));
  const body = root ? findChild(root, 'w:body') : undefined;
  if (!body) return { losses };

  const sections = readSections(body);
  const section = dominantSection(sections);
  if (!section) return { losses };

  const headerReferences = findChildren(section, 'w:headerReference');
  const footerReferences = findChildren(section, 'w:footerReference');

  const kinds = [...headerReferences, ...footerReferences].map(
    (reference) => reference.attrs['w:type'] ?? '',
  );
  // Without the switch Word never shows a band of the even pages, so those
  // bands stay in the file unused and are named instead. The switch sits in
  // the settings of the document; older writers put it into the section.
  const evenAndOdd =
    isOn(findChild(section, 'w:evenAndOddHeaders')) || (await hasEvenAndOddHeaders(zip));
  if (!evenAndOdd && kinds.includes('even')) losses.push('evenOddBands');

  // `w:titlePg` is what makes Word show the band of the first page. Without
  // it the band of the first page stays in the file unused, so it is not taken
  // over — the page would show a head the file never showed.
  const hasTitlePage = isOn(findChild(section, 'w:titlePg'));

  const otherSectionsHaveBands = sections.some(
    (other) =>
      other.properties !== section &&
      (findChildren(other.properties, 'w:headerReference').length > 0 ||
        findChildren(other.properties, 'w:footerReference').length > 0),
  );
  if (otherSectionsHaveBands) losses.push('sectionBands');

  const relations = await readDocxRelations(zip);
  // Only the default band runs through the document. Word shows a blank band
  // on a page that names none of its own; it never falls back to another kind.
  const header = await readDocxBand(zip, relations, referenceOfType(headerReferences, 'default'));
  const footer = await readDocxBand(zip, relations, referenceOfType(footerReferences, 'default'));
  const firstHeader = hasTitlePage
    ? await readDocxBand(zip, relations, referenceOfType(headerReferences, 'first'))
    : undefined;
  const firstFooter = hasTitlePage
    ? await readDocxBand(zip, relations, referenceOfType(footerReferences, 'first'))
    : undefined;
  const evenHeader = evenAndOdd
    ? await readDocxBand(zip, relations, referenceOfType(headerReferences, 'even'))
    : undefined;
  const evenFooter = evenAndOdd
    ? await readDocxBand(zip, relations, referenceOfType(footerReferences, 'even'))
    : undefined;

  // A band of the first page that was not taken over is named to the user
  // instead of being dropped in silence.
  if (kinds.includes('first') && !firstHeader && !firstFooter) {
    losses.push('firstPageBand');
  }

  const bands = [header, footer, firstHeader, firstFooter, evenHeader, evenFooter];
  if (bands.some((band) => band?.unknownField)) losses.push('bandFields');
  if (bands.some((band) => band?.richLayout || band?.extraParts)) losses.push('bandLayout');

  const geometry = readGeometry(section, losses);
  const pageSetup = geometry
    ? normalizePageSetup({
        pageSize: geometry.pageSize,
        orientation: geometry.orientation,
        marginsMm: geometry.marginsMm,
        header: { enabled: false, left: '', right: '' },
        footer: { enabled: false, left: '', right: '' },
      })
    : undefined;

  return {
    pageSetup: withImportedBands(pageSetup, {
      header: importedBandFromParts(header?.parts),
      footer: importedBandFromParts(footer?.parts),
      // A title page and the even pages have bands of their own as long as the
      // document says so. Under the switch Word shows nothing where the file
      // names no band of its own — an empty one, not the running band.
      firstPageHeader: hasTitlePage
        ? importedBandFromParts(firstHeader?.parts) ?? importedBand('')
        : undefined,
      firstPageFooter: hasTitlePage
        ? importedBandFromParts(firstFooter?.parts) ?? importedBand('')
        : undefined,
      evenPageHeader: evenAndOdd
        ? importedBandFromParts(evenHeader?.parts) ?? importedBand('')
        : undefined,
      evenPageFooter: evenAndOdd
        ? importedBandFromParts(evenFooter?.parts) ?? importedBand('')
        : undefined,
    }),
    title: await readTitle(zip),
    losses: uniqueLosses(losses),
  };
}
