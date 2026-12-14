/**
 * The running header and the running footer of an OpenDocument file.
 *
 * OpenDocument keeps the bands on the master page in `styles.xml`: the header
 * and the footer are paragraphs of their own, and the page number and the
 * page count are fields instead of frozen numbers.
 */
import { readBandRegions, type OdtBandRegion } from './odtChanges';
import type { DocxBandPart } from './docxBandText';
import { bandTokenForField } from './headerFooterImport';
import { clampTextRepeat, findChildren, type XmlNode } from './odtXml';

/** The text of a band and what could not be read from it. */
export interface OdtBandText {
  /** The text of the band, with the fields that OpenWrite knows as tokens. */
  text: string;
  /** The text again, split by how each part came into the band. */
  parts: DocxBandPart[];
  /** A field of the band means something OpenWrite cannot show. */
  unknownField: boolean;
  /** The band carries a table or an image. */
  richLayout: boolean;
  /** The band has more than two parts; only the first two are taken over. */
  extraParts: boolean;
  /** The band carries tracked changes; the text keeps the words of its deletions. */
  revisions: boolean;
}

/** The elements of the OpenDocument text namespace that carry no text. */
const IGNORED_ELEMENTS = new Set([
  'text:bookmark',
  'text:bookmark-ref',
  'text:bookmark-start',
  'text:bookmark-end',
  'text:meta',
  'text:note',
  'text:note-citation',
  'text:placeholder',
  'text:soft-page-break',
  'text:ruby-base',
  'text:ruby-text',
  'text:change-start',
  'text:change-end',
  'text:change',
]);

/** The change the reader sits in, while a change-start of the band is open. */
interface BandOpenChange {
  id: string;
  author: string;
  date: string;
}

interface BandReader {
  text: string;
  unknownField: boolean;
  richLayout: boolean;
  revisions: boolean;
  parts: DocxBandPart[];
  regions: Map<string, OdtBandRegion>;
  openChange: BandOpenChange | null;
}

/** Put a piece of band text into the line and the parts, under the open change. */
function appendBandText(reader: BandReader, value: string): void {
  if (!value) return;
  reader.text += value;
  const change = reader.openChange;
  const last = reader.parts[reader.parts.length - 1];
  const samePart =
    last && (change ? last.kind === 'insertion' && last.wordId === change.id : last.kind === 'text');
  if (samePart) {
    last.text += value;
    return;
  }
  reader.parts.push(
    change
      ? { kind: 'insertion', text: value, wordId: change.id, author: change.author, date: change.date }
      : { kind: 'text', text: value },
  );
}

/** Read the text of one paragraph of a band into the line and the parts. */
function readParagraph(reader: BandReader, paragraph: XmlNode): void {

  for (const child of paragraph.children) {
    if (typeof child === 'string') {
      appendBandText(reader, child);
      continue;
    }

    switch (child.tag) {
      case 'text:span':
      case 'text:a':
      case 'text:ruby':
      case 'text:ruby-base':
      case 'text:ruby-text':
        readParagraph(reader, child);
        break;
      case 'text:s':
        appendBandText(reader, ' '.repeat(clampTextRepeat(child.attrs['text:c'])));
        break;
      case 'text:tab':
        appendBandText(reader, '\t');
        break;
      case 'text:line-break':
        appendBandText(reader, ' ');
        break;
      case 'text:change-start': {
        // The text that follows sits inside an insertion, up to its change-end.
        const region = reader.regions.get(child.attrs['text:change-id'] ?? '');
        if (!region) break;
        reader.revisions = true;
        reader.openChange = { id: region.id, author: region.author, date: region.date };
        break;
      }
      case 'text:change-end':
        reader.openChange = null;
        break;
      case 'text:change': {
        // A deletion marks its place and keeps its words in the region, so
        // the words come back into the line from there.
        const region = reader.regions.get(child.attrs['text:change-id'] ?? '');
        if (!region || region.kind !== 'deletion') break;
        reader.revisions = true;
        reader.parts.push({
          kind: 'deletion',
          text: region.deletedText,
          wordId: region.id,
          author: region.author,
          date: region.date,
        });
        reader.text += region.deletedText;
        break;
      }

      case 'text:page-number':
        appendBandText(reader, bandTokenForField('PAGE') ?? '');
        break;
      case 'text:page-count':
        appendBandText(reader, bandTokenForField('NUMPAGES') ?? '');
        break;
      case 'text:title':
        appendBandText(reader, bandTokenForField('TITLE') ?? '');
        break;
      case 'text:date':
        appendBandText(reader, bandTokenForField('DATE') ?? '');
        break;
      case 'text:author-name':
        appendBandText(reader, bandTokenForField('AUTHOR') ?? '');
        break;
      case 'text:drawing':
      case 'text:image':
        reader.richLayout = true;
        break;
      default:
        // A field of the OpenDocument namespace that OpenWrite does not know
        // shows nothing here, so the import says that it was left out.
        if (child.tag.startsWith('text:') && !IGNORED_ELEMENTS.has(child.tag)) {
          reader.unknownField = true;
        }
        break;
    }
  }

}

/**
 * Read the text of a band out of the header or the footer of a master page.
 *
 * The paragraphs of the band become one line: a band holds one line, and the
 * paragraphs are joined by a space. The parts keep the change each piece of
 * text came in under, so the import can rebuild the tracked changes.
 */
export function readOdtBandText(node: XmlNode): OdtBandText {
  const regions = readBandRegions(node);
  const reader: BandReader = {
    text: '',
    unknownField: false,
    richLayout: false,
    revisions: false,
    parts: [],
    regions,
    openChange: null,
  };

  if (findChildren(node, 'table:table').length > 0) reader.richLayout = true;

  // Deleted text lives in the tracked-changes block, never among the runs of
  // the paragraphs, so a region of the block marks the band as revised even
  // when no marker in the line points at it.
  if (regions.size > 0) reader.revisions = true;

  const paragraphs = findChildren(node, 'text:p');
  paragraphs.forEach((paragraph, index) => {
    if (index > 0) appendBandText(reader, ' ');
    readParagraph(reader, paragraph);
  });

  return {
    text: reader.text,
    parts: reader.parts,
    unknownField: reader.unknownField,
    richLayout: reader.richLayout,
    extraParts: (reader.text.match(/\t/g)?.length ?? 0) > 1,
    revisions: reader.revisions,
  };
}
