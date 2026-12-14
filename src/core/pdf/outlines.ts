/**
 * The outline of a PDF — the bookmarks a reader lists beside the pages.
 *
 * The entries are the headings of the placed pages, so a bookmark opens the
 * page its heading lies on. Only the document is read: whatever the export
 * appends carries no heading level and creates no entry.
 */
import { pdfTextString } from './fonts';
import type { PdfPage, PdfPageGeometry } from './pagination';
import { linesText } from './textLayout';
import { formatNumber, type PdfWriter } from './writer';

/** The deepest heading level that becomes a bookmark. */
export const OUTLINE_DEPTH = 3;

export interface OutlineEntry {
  level: number;
  title: string;
  /** The page the heading lies on, counted from zero. */
  page: number;
  /** The left edge and the top of the heading, in the coordinates of its page. */
  left: number;
  top: number;
}

export interface OutlineItem {
  entry: OutlineEntry;
  children: OutlineItem[];
}

/** The headings of the placed pages, in reading order. */
export function outlineEntries(pages: PdfPage[], geometry: PdfPageGeometry): OutlineEntry[] {
  const entries: OutlineEntry[] = [];
  pages.forEach((page, pageIndex) => {
    for (const placed of page.blocks) {
      const { block } = placed;
      // A heading split over two pages is entered where it starts, by its whole text.
      if (block.kind !== 'text' || placed.start !== 0) continue;

      const heading = placed.whole ?? block;
      if (heading.headingLevel === undefined || heading.headingLevel > OUTLINE_DEPTH) continue;

      const title = linesText(heading.lines);
      if (!title) continue;

      entries.push({
        level: heading.headingLevel,
        title,
        page: pageIndex,
        left: geometry.marginLeft,
        top: geometry.height - (geometry.marginTop + geometry.headerHeight + placed.offset),
      });
    }
  });
  return entries;
}

/** Nest the entries the way their heading levels nest. */
export function nestOutline(entries: OutlineEntry[]): OutlineItem[] {
  const roots: OutlineItem[] = [];
  const open: OutlineItem[] = [];

  for (const entry of entries) {
    while (open.length > 0 && open[open.length - 1].entry.level >= entry.level) open.pop();
    const item: OutlineItem = { entry, children: [] };
    const parent = open[open.length - 1];
    if (parent) parent.children.push(item);
    else roots.push(item);
    open.push(item);
  }

  return roots;
}

/** The number of items below an item, with everything open as it is written. */
function descendantCount(item: OutlineItem): number {
  return item.children.reduce((sum, child) => sum + 1 + descendantCount(child), 0);
}

/**
 * Write the outline tree into the writer; `rootNumber` is the number of the
 * object the catalog names as `/Outlines`.
 */
export function writeOutline(
  writer: PdfWriter,
  items: OutlineItem[],
  pageNumbers: number[],
  rootNumber: number,
): void {
  const numbers = new Map<OutlineItem, number>();
  const reserve = (nodes: OutlineItem[]): void => {
    for (const node of nodes) {
      numbers.set(node, writer.reserve());
      reserve(node.children);
    }
  };
  reserve(items);
  const number = (item: OutlineItem): number => numbers.get(item) ?? rootNumber;

  /** The dictionary entries that name the children of a list of items. */
  const childrenEntries = (nodes: OutlineItem[]): string =>
    nodes.length > 0
      ? `/First ${number(nodes[0])} 0 R /Last ${number(nodes[nodes.length - 1])} 0 R ` +
        `/Count ${nodes.reduce((sum, node) => sum + 1 + descendantCount(node), 0)}`
      : '';

  writer.set(rootNumber, `<< /Type /Outlines ${childrenEntries(items)} >>`);

  const write = (nodes: OutlineItem[], parentNumber: number): void => {
    nodes.forEach((node, index) => {
      const siblings: string[] = [];
      if (index > 0) siblings.push(`/Prev ${number(nodes[index - 1])} 0 R`);
      if (index < nodes.length - 1) siblings.push(`/Next ${number(nodes[index + 1])} 0 R`);
      const { entry } = node;
      const destination =
        `/Dest [${pageNumbers[entry.page]} 0 R /XYZ ${formatNumber(entry.left)} ` +
        `${formatNumber(entry.top)} null]`;

      writer.set(
        number(node),
        `<< /Title ${pdfTextString(entry.title)} /Parent ${parentNumber} 0 R ` +
          `${siblings.join(' ')} ${childrenEntries(node.children)} ${destination} >>`,
      );
      write(node.children, number(node));
    });
  };
  write(items, rootNumber);
}
