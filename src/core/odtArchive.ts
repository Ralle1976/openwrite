/**
 * The archive prelude of the .odt importer.
 *
 * One pass over the archive prepares everything the body walk needs: the
 * body tree, the meta title, the page setup, the style maps and the resolver
 * that turns embedded images into data URIs.
 */
import type { PageSetup } from '../types/document';
import type { PageSetupLoss } from './importPageSetup';
import {
  collectCellStyles,
  collectListKinds,
  collectStyleMap,
  type OdtCellStyle,
  type OdtStyleInfo,
} from './odtStyleMap';
import { readOdtPageSetup } from './odtPageSetup';
import { collectOdtChangeRegions, type OdtBodyRegion } from './odtTrackedChanges';
import { extractXmlText, findChild, parseXml, type XmlNode } from './odtXml';
import { loadDocumentArchive } from './zipGuards';

function guessMimeFromHref(href: string): string {
  const lower = href.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/png';
}

/** Everything the body walk of the importer consumes, prepared in one pass. */
export interface PreparedOdtArchive {
  /** The `office:text` element whose children the body walk renders. */
  officeText: XmlNode;
  docTitle: string;
  pageSetup?: PageSetup;
  /** The parts of the file that OpenWrite could not take over. */
  losses: PageSetupLoss[];
  styleMap: Map<string, OdtStyleInfo>;
  listKinds: Map<string, 'bullet' | 'ordered' | 'task'>;
  cellStyles: Map<string, OdtCellStyle>;
  resolveImageDataUri: (href: string) => Promise<string>;
  changeRegions: Map<string, OdtBodyRegion>;
}

/**
 * Load the archive and prepare everything the body walk needs in one pass.
 *
 * A missing `content.xml` or `office:text` throws: the importer reports a
 * failed import instead of showing an empty document.
 */
export async function prepareOdtArchive(
  arrayBuffer: ArrayBuffer,
  warnings: string[],
): Promise<PreparedOdtArchive> {
  const zip = await loadDocumentArchive(arrayBuffer);
  const contentFile = zip.file('content.xml');
  if (!contentFile) {
    throw new Error('Invalid ODT archive: content.xml not found.');
  }

  const contentXml = await contentFile.async('string');
  const contentRoot = parseXml(contentXml);
  if (!contentRoot) {
    throw new Error('Failed to parse ODT content.xml.');
  }

  let docTitle = '';
  const metaFile = zip.file('meta.xml');
  if (metaFile) {
    const metaRoot = parseXml(await metaFile.async('string'));
    const officeMeta = findChild(metaRoot, 'office:meta');
    const dcTitle = findChild(officeMeta, 'dc:title');
    if (dcTitle) {
      docTitle = extractXmlText(dcTitle).trim();
    }
  }

  let pageSetup: PageSetup | undefined;
  let losses: PageSetupLoss[] = [];
  const styleMap = new Map<string, OdtStyleInfo>();
  const listKinds = new Map<string, 'bullet' | 'ordered' | 'task'>();
  const cellStyles = new Map<string, OdtCellStyle>();

  const stylesFile = zip.file('styles.xml');
  let stylesRoot: XmlNode | null = null;
  if (stylesFile) {
    stylesRoot = parseXml(await stylesFile.async('string'));
    collectStyleMap(stylesRoot, styleMap);
    collectListKinds(stylesRoot, listKinds);
    const setup = readOdtPageSetup(stylesRoot);
    pageSetup = setup.pageSetup;
    losses = setup.losses;
  }
  collectStyleMap(contentRoot, styleMap);
  collectListKinds(contentRoot, listKinds);
  collectCellStyles([stylesRoot, contentRoot], cellStyles);

  const imageCache = new Map<string, string>();
  const resolveImageDataUri = async (href: string): Promise<string> => {
    const trimmed = href.trim();
    if (/^data:image\/(png|jpeg|jpg|gif|webp|bmp);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
      return trimmed;
    }
    const normalized = trimmed.replace(/^(?:\.\/|\/+)/, '');
    if (imageCache.has(normalized)) return imageCache.get(normalized)!;
    const entry = zip.file(normalized);
    if (!entry) {
      warnings.push(`Missing embedded image: ${normalized}`);
      return '';
    }
    const b64 = (await entry.async('base64')).replace(/\s+/g, '');
    if (!b64) return '';
    const dataUri = `data:${guessMimeFromHref(normalized)};base64,${b64}`;
    imageCache.set(normalized, dataUri);
    return dataUri;
  };

  const officeBody = findChild(contentRoot, 'office:body');
  const officeText = findChild(officeBody, 'office:text');
  if (!officeText) {
    throw new Error('Invalid ODT archive: office:text not found.');
  }
  // The regions of the tracked changes, read before the body is rendered.
  const changeRegions = collectOdtChangeRegions(officeText, officeBody ?? null);

  return {
    officeText,
    docTitle,
    pageSetup,
    losses,
    styleMap,
    listKinds,
    cellStyles,
    resolveImageDataUri,
    changeRegions,
  };
}
