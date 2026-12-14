import { Selection } from '@tiptap/pm/state';
import { Fragment, Slice } from '@tiptap/pm/model';
import { ReplaceStep } from '@tiptap/pm/transform';
import type { NodeType, ResolvedPos } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';

/** True when one of the caret's ancestors is a table cell (tables cannot split). */
export function insideTable($from: ResolvedPos): boolean {
  for (let d = 1; d <= $from.depth; d++) {
    const name = $from.node(d).type.name;
    if (name === 'tableCell' || name === 'tableHeader') return true;
  }
  return false;
}

/**
 * Move a page break in a list or quote to the document level: the paginator
 * only breaks at top-level blocks and nested breaks render twice via the
 * node view. The container chain parts at the shallowest seam where both
 * halves stay non-empty (lists and quotes require at least one child) — the
 * block itself only splits mid-text. Carets at the very edge of the chain
 * get the break in front of / behind the outermost container without any
 * split. The caret ends up behind the break when it was at the block end or
 * in an empty block, in front of it otherwise.
 */
export function hoistBreak(
  tr: Transaction,
  $from: ResolvedPos,
  pageBreakType: NodeType,
  paragraphType: NodeType | null,
): void {
  const depth = $from.depth;
  const block = $from.parent;
  const emptyBlock = block.content.size === 0;
  const atEnd = !emptyBlock && $from.parentOffset === block.content.size;
  const atStart = $from.parentOffset === 0 || emptyBlock;

  let boundary: number;
  let partLevels: number;
  if (!atStart && !atEnd) {
    // Mid-text: split the block itself (both halves keep content), then part
    // every container at the seam between the halves.
    tr.split($from.pos);
    boundary = $from.pos + 1;
    partLevels = depth - 1;
  } else {
    // The shallowest ancestor with content on the far side of the caret
    // parts at its child boundary; shallower ancestors move to one side
    // whole, deeper ancestors sit entirely in the far half.
    let partDepth = 0;
    for (let d = 1; d < depth; d++) {
      const parts =
        atStart ? $from.index(d) > 0 : $from.index(d) < $from.node(d).childCount - 1;
      if (parts) {
        partDepth = d;
        break;
      }
    }
    if (partDepth > 0) {
      boundary = atStart ? $from.before(partDepth + 1) : $from.after(partDepth + 1);
      partLevels = partDepth;
    } else {
      // The block sits at the edge of the whole chain: no container parts.
      boundary = atStart ? $from.before(1) : $from.after(1);
      partLevels = 0;
    }
  }

  if (partLevels > 0) {
    // Close and reopen the parting containers at the seam — the same step
    // Transform.split builds, restricted to levels that keep both halves
    // valid.
    let beforeHalf = Fragment.empty;
    let afterHalf = Fragment.empty;
    for (let d = partLevels; d >= 1; d--) {
      beforeHalf = Fragment.from($from.node(d).copy(beforeHalf));
      afterHalf = Fragment.from($from.node(d).copy(afterHalf));
    }
    tr.step(
      new ReplaceStep(
        boundary,
        boundary,
        new Slice(beforeHalf.append(afterHalf), partLevels, partLevels),
        true,
      ),
    );
  }

  const pageBreak = pageBreakType.create();
  // Parting shifts the document-level seam behind the closed halves: re-read
  // it from the parted document.
  const seam = partLevels > 0 ? tr.doc.resolve(boundary).after(1) : boundary;
  tr.insert(seam, pageBreak);

  const caretAfterBreak = emptyBlock || atEnd;
  const afterBreak = seam + pageBreak.nodeSize;
  if (caretAfterBreak && afterBreak >= tr.doc.content.size && paragraphType) {
    // Nothing follows the break: it needs a paragraph to type into.
    tr.insert(afterBreak, paragraphType.create());
  }
  const caretPos = caretAfterBreak ? afterBreak : seam;
  tr.setSelection(Selection.near(tr.doc.resolve(Math.min(caretPos, tr.doc.content.size)), 1));
  tr.scrollIntoView();
}
