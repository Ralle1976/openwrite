/**
 * The tracked changes of an OpenDocument file — regions and body markers.
 *
 * A change lives as a region in `text:tracked-changes`; the body refers to
 * it with `text:change-start`/`text:change-end` (or the merged single
 * `text:change` marker LibreOffice writes for a deletion at a join). The
 * mark of a paragraph break has no text to carry the markers, so the pair
 * wraps the break itself: the opening marker ends the paragraph, the
 * closing marker opens the next paragraph-like block.
 */
import { escapeHtml } from './htmlCodec';
import { findChild, findChildren, extractXmlText, type XmlNode } from './odtXml';
import {
  readParagraphMark,
  type ParagraphMarkKind,
} from './paragraphMarks';
import type { TipTapNode } from '../types/document';
import type { ChangeRegistry } from './odtChanges';

/** One tracked change of an OpenDocument file. */
export interface OdtBodyRegion {
  id: string;
  kind: ParagraphMarkKind;
  author: string;
  date: string;
  /** The region carries the words the change deleted. */
  hasDeletedContent: boolean;
}

/** The change of a marked break, as the markers of the body carry it. */
export interface BoundaryMark {
  kind: ParagraphMarkKind;
  changeId: string;
  author: string;
  date: string;
}

/** The boundary markers a marked paragraph contributes to the body. */
export interface BoundaryPair {
  start: string;
  pendingEnd: string | null;
}

/** Whether a region keeps the words of an inline deletion. */
function keepsDeletedWords(change: XmlNode): boolean {
  return change.children.some(
    (child) =>
      typeof child !== 'string' &&
      child.tag !== 'office:change-info' &&
      extractXmlText(child).trim() !== '',
  );
}

/**
 * Read the change regions from the position ODF 1.2 prescribes (the first
 * child of `office:text`) and, for files written before that position was
 * honored, from behind `office:text`.
 */
export function collectOdtChangeRegions(
  officeText: XmlNode | null,
  body: XmlNode | null,
): Map<string, OdtBodyRegion> {
  const tracked =
    (officeText && findChild(officeText, 'text:tracked-changes')) ||
    (body && findChild(body, 'text:tracked-changes'));
  const regions = new Map<string, OdtBodyRegion>();
  if (!tracked) return regions;

  for (const region of findChildren(tracked, 'text:changed-region')) {
    const id = region.attrs['text:id'] ?? region.attrs['xml:id'] ?? '';
    if (!id) continue;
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
      hasDeletedContent: insertion ? false : keepsDeletedWords(change),
    });
  }
  return regions;
}

/** The id of a change marker that ends the body of a paragraph. */
export function takeTrailingChangeStart(paragraph: XmlNode): string | undefined {
  const last = paragraph.children[paragraph.children.length - 1];
  if (typeof last !== 'object' || !last || last.tag !== 'text:change-start') return undefined;
  return String(last.attrs['text:change-id'] ?? '') || undefined;
}

/** The id of a change marker that opens the body of a paragraph. */
export function takeLeadingChangeEnd(paragraph: XmlNode): string | undefined {
  const first = paragraph.children[0];
  if (typeof first !== 'object' || !first || first.tag !== 'text:change-end') return undefined;
  return String(first.attrs['text:change-id'] ?? '') || undefined;
}

/**
 * The change of the break behind a paragraph, read from its trailing
 * change-start and the matching change-end that opens the next paragraph.
 *
 * The pair must sit at the very edges of both bodies — a pair over the
 * middle of the paragraphs is an inline change and stays one. Without a
 * region for the id there is no change at all.
 */
export function takeBoundaryPair(
  paragraph: XmlNode,
  next: XmlNode | undefined,
  regions: Map<string, OdtBodyRegion>,
): BoundaryMark | null {
  const startId = takeTrailingChangeStart(paragraph);
  if (!startId || !next) return null;
  if (takeLeadingChangeEnd(next) !== startId) return null;
  const region = regions.get(startId);
  if (!region) return null;
  return {
    kind: region.kind,
    changeId: startId,
    author: region.author,
    date: region.date,
  };
}

/**
 * Split the body of a paragraph at the markers of deleted breaks in the
 * merged form LibreOffice writes — every marker tears one break off the end
 * of the left side, so the left side of each marker carries the mark.
 *
 * A region that keeps deleted words is an inline deletion and stays in the
 * paragraph. Returns nothing when the paragraph has no such marker.
 */
export function splitParagraphAtDeletionMarkers(
  paragraph: XmlNode,
  regions: Map<string, OdtBodyRegion>,
): Array<{ children: Array<XmlNode | string>; mark?: BoundaryMark }> | null {
  const markerCounts = new Map<string, number>();
  const segments: Array<{ children: Array<XmlNode | string>; mark?: BoundaryMark }> = [];
  let current: Array<XmlNode | string> = [];

  for (const child of paragraph.children) {
    const isMarker =
      typeof child === 'object' &&
      child?.tag === 'text:change' &&
      ((): boolean => {
        const region = regions.get(String(child.attrs['text:change-id'] ?? ''));
        return Boolean(region?.kind === 'deletion' && !region.hasDeletedContent);
      })();
    if (isMarker) {
      const id = String((child as XmlNode).attrs['text:change-id'] ?? '');
      const region = regions.get(id);
      if (!region) continue;
      // A region can carry several markers of chained breaks; every marker
      // after the first needs an id of its own for the review panel.
      const seen = markerCounts.get(id) ?? 0;
      markerCounts.set(id, seen + 1);
      segments.push({
        children: current,
        mark: {
          kind: region.kind,
          changeId: seen === 0 ? id : `${id}-m${seen + 1}`,
          author: region.author,
          date: region.date,
        },
      });
      current = [];
      continue;
    }
    current.push(child);
  }

  if (segments.length === 0) return null;
  segments.push({ children: current });
  return segments;
}

/** The HTML attributes a marked paragraph carries into the sheet. */
export function markAttributesHtml(mark: {
  kind: ParagraphMarkKind;
  changeId: string;
  author: string;
  date: string;
}): string {
  return (
    ` data-mark-kind="${escapeHtml(mark.kind)}"` +
    ` data-mark-change-id="${escapeHtml(mark.changeId)}"` +
    ` data-mark-author="${escapeHtml(mark.author)}"` +
    ` data-mark-date="${escapeHtml(mark.date)}"`
  );
}

/**
 * Open the marker pair of the break a marked paragraph carries.
 *
 * The pair needs a paragraph-like block behind the paragraph for its
 * closing marker — a break at the end of the file has no pair, and a list
 * or a table behind the paragraph has no place for the closing marker.
 */
export function openBoundaryPair(
  node: TipTapNode,
  next: TipTapNode | undefined,
  changes: ChangeRegistry,
): BoundaryPair {
  const mark = readParagraphMark(node);
  if (!mark) return { start: '', pendingEnd: null };
  if (next?.type !== 'paragraph' && next?.type !== 'heading') {
    return { start: '', pendingEnd: null };
  }
  const region = changes.getRegion(mark.changeId, mark.kind, mark.author, mark.date);
  return {
    start: `<text:change-start text:change-id="${region.id}"/>`,
    pendingEnd: `<text:change-end text:change-id="${region.id}"/>`,
  };
}
