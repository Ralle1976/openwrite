/**
 * The final text of a document with open paragraph-mark changes.
 *
 * A break recorded as a tracked deletion counts as gone: the paragraphs around
 * it become one, the way resolving the change joins them. The page preview,
 * the page count and the PDF export read this one projection, so they cannot
 * drift apart. Text runs together without a separator, the way a join in the
 * editor writes it.
 *
 * A heading carries its break as a tracked change as well: the paragraph
 * behind a heading with a pending deletion joins the heading, and the heading
 * keeps the block it is — the way a join in the editor keeps the node before.
 */

import type { TipTapNode } from '../types/document';

/** Whether the break behind this paragraph or heading is a tracked deletion. */
export function hasDeletedBreak(node: TipTapNode): boolean {
  return (
    (node.type === 'paragraph' || node.type === 'heading') &&
    node.attrs?.markChangeKind === 'deletion'
  );
}

/** The attrs of a block whose marked break is gone with the break. */
function withoutMarkAttrs(
  attrs: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!attrs) return attrs;
  const kept = { ...attrs };
  delete kept.markChangeKind;
  delete kept.markChangeId;
  delete kept.markChangeAuthor;
  delete kept.markChangeDate;
  return kept;
}

/** Whether this block-level node can carry a paragraph mark at all. */
function isMarkedBlock(node: TipTapNode): boolean {
  return node.type === 'paragraph' || node.type === 'heading';
}

/**
 * The blocks of one document level, in the shape the final text has them.
 *
 * The attributes of the first block survive without the mark — the join keeps
 * them and the resolution clears the mark afterwards. A chain of deleted
 * breaks folds into one block, because the break counts as gone.
 */
export function mergeDeletedBreakParagraphs(nodes: TipTapNode[]): TipTapNode[] {
  const merged: TipTapNode[] = [];
  let deletedBreak = false;

  for (const node of nodes) {
    const previous = merged[merged.length - 1];
    if (previous && deletedBreak && node.type === 'paragraph' && isMarkedBlock(previous)) {
      merged[merged.length - 1] = {
        ...previous,
        attrs: withoutMarkAttrs(previous.attrs),
        content: [...(previous.content ?? []), ...(node.content ?? [])],
      };
    } else {
      merged.push(node);
    }
    deletedBreak = hasDeletedBreak(node);
  }

  return merged;
}

/** The mark attributes of an opening tag, values in either quote style. */
const MARK_ATTRS = /\s(?:data-mark-kind|data-mark-change-id|data-mark-author|data-mark-date)=(?:"[^"]*"|'[^']*')/gi;

/** Whether the break behind the paragraph or heading of this block is a tracked deletion. */
function hasDeletedBreakOpenTag(block: string): boolean {
  return /^<(?:p|h[1-6])\b[^>]*\bdata-mark-kind=(?:"deletion"|'deletion')/i.test(block);
}

/** The opening tag of one top-level block. */
function openTagOf(block: string): string {
  return /^<[^>]*>/.exec(block)?.[0] ?? '';
}

/** The closing tag that ends the block this opening tag opens. */
function closerOf(open: string): string {
  const name = /^<([a-z][a-z0-9]*)/i.exec(open)?.[1] ?? 'p';
  return `</${name.toLowerCase()}>`;
}

/** The content of one block, with the `<br>` placeholder of an empty paragraph struck. */
function bodyOf(block: string): string {
  const open = openTagOf(block);
  const body = block.slice(open.length).replace(new RegExp(`${closerOf(open)}\\s*$`, 'i'), '');
  // The space at the end of a paragraph belongs to the text: a join keeps it,
  // so only the placeholder of an empty paragraph is struck.
  return /^<br\s*\/?>$/i.test(body.trim()) ? '' : body;
}

/**
 * The top-level HTML blocks in the shape the final text has them.
 *
 * The mark dies with its break: the opening tag of the first block survives
 * without the mark attributes, the `<br>` placeholder of an empty paragraph
 * is struck. A chain of deleted breaks folds into one block; a marked heading
 * keeps its tag and takes the paragraph behind it in.
 */
export function mergeDeletedBreakBlocks(blocks: string[]): string[] {
  const merged: string[] = [];
  let deletedBreak = false;

  for (const block of blocks) {
    const previous = merged[merged.length - 1];
    if (previous && deletedBreak && /^<p\b/i.test(block)) {
      const previousOpen = openTagOf(previous);
      merged[merged.length - 1] =
        previousOpen.replace(MARK_ATTRS, '') + bodyOf(previous) + bodyOf(block) + closerOf(previousOpen);
    } else {
      merged.push(block);
    }
    deletedBreak = hasDeletedBreakOpenTag(block);
  }

  return merged;
}
