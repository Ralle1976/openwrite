/**
 * The tracked changes of an OpenDocument file.
 *
 * ODF writes a change as a region in `text:tracked-changes` and marks the
 * changed text in the body with `text:change-start` and `text:change-end`.
 */
import { escapeXml, extractXmlText, findChild, findChildren, type XmlNode } from './odtXml';
import type { ChangeKind } from './trackChanges';

/** One changed region of an OpenDocument file. */
export interface OdtChangeRegion {
  /** The id of the region, the `text:change-id` of the body refers to it. */
  id: string;
  kind: ChangeKind;
  author: string;
  date: string;
  /**
   * The words a deletion keeps in the region, the way ODF stores them. A
   * second chunk of the same change appends its words in file order, so a
   * change that reaches into both halves of a band loses none of its words.
   */
  deletedText?: string;
}

export interface ChangeRegistry {
  /**
   * The region of a change, created when the change is met the first time.
   * The words of a deletion ride on the first call that names them; a later
   * call for the same change appends its words in file order.
   */
  getRegion: (
    changeId: string,
    kind: ChangeKind,
    author: string,
    date: string,
    deletedText?: string,
  ) => OdtChangeRegion;
  /** The XML of the tracked changes, empty when the document has no change. */
  toXml: () => string;
}

export function createChangeRegistry(): ChangeRegistry {
  const regions = new Map<string, OdtChangeRegion>();
  let counter = 0;

  const getRegion = (
    changeId: string,
    kind: ChangeKind,
    author: string,
    date: string,
    deletedText?: string,
  ): OdtChangeRegion => {
    const existing = regions.get(changeId);
    if (existing) {
      if (deletedText) existing.deletedText = (existing.deletedText ?? '') + deletedText;
      return existing;
    }
    counter += 1;
    const region: OdtChangeRegion = { id: `ct${counter}`, kind, author, date };
    if (deletedText) region.deletedText = deletedText;
    regions.set(changeId, region);
    return region;
  };

  const toXml = (): string => {
    if (regions.size === 0) return '';
    const changedRegions = [...regions.values()]
      .map((region) => {
        const element = region.kind === 'insertion' ? 'insertion' : 'deletion';
        return (
          `<text:changed-region text:id="${region.id}">` +
          `<text:${element}>` +
          `<office:change-info>` +
          `<dc:creator>${escapeXml(region.author)}</dc:creator>` +
          `<dc:date>${escapeXml(region.date)}</dc:date>` +
          `</office:change-info>` +
          // A deletion keeps its words inside the region, the way ODF stores them.
          (region.deletedText
            ? `<text:p>${escapeXml(region.deletedText)}</text:p>`
            : '') +
          `</text:${element}>` +
          `</text:changed-region>`
        );
      })
      .join('');
    return `<text:tracked-changes>${changedRegions}</text:tracked-changes>`;
  };

  return { getRegion, toXml };
}

/** The change regions a band keeps in its own tracked-changes block. */
export interface OdtBandRegion {
  id: string;
  kind: 'insertion' | 'deletion';
  author: string;
  date: string;
  /** The words a deletion keeps in its region, the way ODF stores them. */
  deletedText: string;
}

/** The words a deletion keeps in its region, its paragraphs without the change info. */
function deletedWordsOf(deletion: XmlNode): string {
  let words = '';
  for (const child of deletion.children) {
    if (typeof child === 'string' || child.tag === 'office:change-info') continue;
    words += extractXmlText(child);
  }
  return words;
}

/** The change regions of the tracked-changes block a band carries, by id. */
export function readBandRegions(node: XmlNode): Map<string, OdtBandRegion> {
  const regions = new Map<string, OdtBandRegion>();

  for (const block of findChildren(node, 'text:tracked-changes')) {
    for (const region of findChildren(block, 'text:changed-region')) {
      const id = region.attrs['text:id'] ?? region.attrs['xml:id'] ?? '';
      if (!id || regions.has(id)) continue;
      const insertion = findChild(region, 'text:insertion');
      const deletion = findChild(region, 'text:deletion');
      const change = insertion ?? deletion;
      if (!change) continue;
      const info = findChild(change, 'office:change-info');
      // Some producers write the creator and the date right into the change
      // element instead of the change-info wrapper.
      const creator = findChild(info ?? change, 'dc:creator');
      const date = findChild(info ?? change, 'dc:date');
      regions.set(id, {
        id,
        kind: insertion ? 'insertion' : 'deletion',
        author: creator ? extractXmlText(creator) : '',
        date: date ? extractXmlText(date) : '',
        deletedText: deletion ? deletedWordsOf(deletion) : '',
      });
    }
  }

  return regions;
}
