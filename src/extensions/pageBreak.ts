import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { Selection } from '@tiptap/pm/state';
import { PageBreakView } from '../components/PageBreakView';
import {
  isPageBreakElement,
  PAGE_BREAK_ATTRIBUTE,
  PAGE_BREAK_CLASS,
} from '../core/pageBreakMarker';
import { hoistBreak, insideTable } from '../core/pageBreakHoist';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    pageBreak: {
      /** Insert a manual page break at the caret; text after the caret moves to the next page. */
      setPageBreak: () => ReturnType;
    };
  }
}

/**
 * Manual page break (`Ctrl+Enter`).
 *
 * The node is an atom: the writer selects it as a whole and removes it with
 * `Backspace`/`Delete` or its remove button. The paginator starts a new page at
 * this block, and every format codec writes it in the format's own way
 * (OOXML page-break run, ODF `fo:break-before`, HTML marker).
 */
export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,

  parseHTML() {
    return [
      {
        tag: 'div',
        getAttrs: (element) => (isPageBreakElement(element as Element) ? null : false),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        class: PAGE_BREAK_CLASS,
        [PAGE_BREAK_ATTRIBUTE]: 'true',
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(PageBreakView);
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Enter': () => this.editor.commands.setPageBreak(),
    };
  },

  addCommands() {
    return {
      setPageBreak:
        () =>
        ({ state, dispatch }) => {
          const pageBreakType = state.schema.nodes[this.name];
          const paragraphType = state.schema.nodes.paragraph;
          if (!pageBreakType || !paragraphType) return false;

          const tr = state.tr;
          if (!state.selection.empty) tr.deleteSelection();

          const { $from } = tr.selection;
          if (!$from.parent.isTextblock) return false;

          const depth = $from.depth;
          const block = $from.parent;

          // Lists and quotes split into two of themselves: the break is hoisted
          // to the document level so the paginator (top-level blocks only)
          // paginates there and the node view renders exactly once.
          if (depth > 1 && !insideTable($from)) {
            hoistBreak(tr, $from, pageBreakType, paragraphType);
          } else {
            const parent = $from.node(depth - 1);
            const hasFollowingSibling = $from.index(depth - 1) + 1 < parent.childCount;
            const pageBreak = pageBreakType.create();
            let caretAfterBreak = false;
            let needsParagraph = false;
            let breakPos = $from.before(depth);

            if (block.content.size === 0) {
              // An empty paragraph turns into the break; its position is reused.
              tr.replaceWith(breakPos, $from.after(depth), pageBreak);
              caretAfterBreak = true;
              needsParagraph = !hasFollowingSibling;
            } else if ($from.parentOffset === 0) {
              // The caret is in front of the block: the block itself moves to the next page.
              tr.insert(breakPos, pageBreak);
            } else if ($from.parentOffset === block.content.size) {
              // The caret is behind the block: the break follows it.
              breakPos = $from.after(depth);
              tr.insert(breakPos, pageBreak);
              caretAfterBreak = true;
              needsParagraph = !hasFollowingSibling;
            } else {
              // The caret is inside the block: it splits, the break sits between the halves.
              tr.split($from.pos);
              breakPos = $from.pos;
              tr.insert(breakPos, pageBreak);
            }

            if (needsParagraph) {
              // Nothing follows the break: it needs a paragraph to type into.
              tr.insert(breakPos + pageBreak.nodeSize, paragraphType.create());
            }

            if (caretAfterBreak) {
              const afterBreak = Math.min(
                breakPos + pageBreak.nodeSize,
                tr.doc.content.size,
              );
              tr.setSelection(Selection.near(tr.doc.resolve(afterBreak), 1));
            }
          }

          if (dispatch) dispatch(tr.scrollIntoView());
          return true;
        },
    };
  },
});
