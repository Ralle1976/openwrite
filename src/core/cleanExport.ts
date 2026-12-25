/**
 * Clean Export resolver: accepts every tracked insertion, drops every tracked
 * deletion, folds deleted paragraph breaks, and clears band revision records so
 * exported files carry zero change-tracking markup.
 */
import type { HeaderFooterConfig, OwnPageBands, PageSetup, TipTapNode } from '../types/document';
import { mergeDeletedBreakParagraphs } from './finalText';
import { stripBandDeletions } from './headerFooterTemplate';
import { readChangeMark } from './trackChanges';

function stripMarkAttrs(attrs: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!attrs) return attrs;
  if (!('markChangeKind' in attrs) && !('markChangeId' in attrs)) return attrs;
  const next = { ...attrs };
  delete next.markChangeKind;
  delete next.markChangeId;
  delete next.markChangeAuthor;
  delete next.markChangeDate;
  return Object.keys(next).length > 0 ? next : undefined;
}

function cleanNodeList(nodes: TipTapNode[] | undefined): TipTapNode[] {
  if (!nodes) return [];
  const merged = mergeDeletedBreakParagraphs(nodes);
  const out: TipTapNode[] = [];
  for (const node of merged) {
    if (node.type === 'text') {
      const change = readChangeMark(node.marks);
      if (change?.kind === 'deletion') continue;
      if (change?.kind === 'insertion' && node.marks) {
        const keptMarks = node.marks.filter((mark) => mark.type !== 'insertion');
        out.push(
          keptMarks.length > 0
            ? { ...node, marks: keptMarks }
            : { type: 'text', text: node.text ?? '' },
        );
      } else {
        out.push(node);
      }
      continue;
    }

    // A break whose deletion is tracked goes with the change: accepting it
    // joins the lines, so the clean document carries no break.
    const change = readChangeMark(node.marks);
    if (change?.kind === 'deletion') continue;
    const nextMarks =
      change?.kind === 'insertion' ? node.marks?.filter((mark) => mark.type !== 'insertion') : node.marks;

    const nextAttrs = stripMarkAttrs(node.attrs);
    const nextContent = node.content ? cleanNodeList(node.content) : undefined;
    out.push({
      ...node,
      ...(nextAttrs ? { attrs: nextAttrs } : node.attrs ? { attrs: undefined } : {}),
      ...(nextMarks ? { marks: nextMarks } : node.marks ? { marks: undefined } : {}),
      ...(nextContent !== undefined ? { content: nextContent } : {}),
    });
  }
  return out;
}

/** Return a clean TipTap document with all tracked changes accepted and markup removed. */
export function resolveCleanDoc(doc: TipTapNode): TipTapNode {
  return {
    ...doc,
    content: cleanNodeList(doc.content),
  };
}

function cleanBand(band: HeaderFooterConfig): HeaderFooterConfig {
  if (!band.revisions) return band;
  return {
    enabled: band.enabled,
    left: stripBandDeletions(band.left, band.revisions.left),
    right: stripBandDeletions(band.right, band.revisions.right),
  };
}

function cleanOwnBands(bands: OwnPageBands | undefined): OwnPageBands | undefined {
  if (!bands) return undefined;
  return {
    ...(bands.header ? { header: cleanBand(bands.header) } : {}),
    ...(bands.footer ? { footer: cleanBand(bands.footer) } : {}),
  };
}

/** Return a clean PageSetup with all tracked band revisions resolved and stripped. */
export function resolveCleanPageSetup(pageSetup: PageSetup): PageSetup {
  return {
    ...pageSetup,
    header: cleanBand(pageSetup.header),
    footer: cleanBand(pageSetup.footer),
    ...(pageSetup.firstPage ? { firstPage: cleanOwnBands(pageSetup.firstPage) } : {}),
    ...(pageSetup.evenPage ? { evenPage: cleanOwnBands(pageSetup.evenPage) } : {}),
  };
}
