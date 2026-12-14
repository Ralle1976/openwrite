/**
 * Footnotes — the editor extension.
 *
 * The reference is an inline atom in the body text; the note itself lives in a
 * trailing `footnotesList` block. Both sides of a note live in the document
 * JSON, so autosave, the sidecar, tracked changes inside notes and a single
 * undo step for "reference plus its note" come for free.
 *
 * The nodes live in ./footnote/nodes, the append-transaction rule in
 * ./footnote/invariant.
 */
import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import {
  asFootnoteKind,
  isSafeFootnoteId,
  newFootnoteId,
} from '../core/footnotes';
import {
  Footnote,
  FootnoteReference,
  FootnotesList,
  type InsertFootnoteOptions,
} from './footnote/nodes';
import { findFootnotesLists, footnotesInvariantPlugin } from './footnote/invariant';

/** Nodes, the insert command and the invariant rule, registered as one unit. */
export const FootnoteExtension = Extension.create({
  name: 'footnotes',

  addExtensions() {
    return [FootnoteReference, Footnote, FootnotesList];
  },

  addCommands() {
    return {
      insertFootnote:
        (options?: InsertFootnoteOptions) =>
        ({ state, dispatch }) => {
          const refType = state.schema.nodes.footnoteReference;
          const noteType = state.schema.nodes.footnote;
          const listType = state.schema.nodes.footnotesList;
          if (!refType || !noteType || !listType) return false;

          const { $from } = state.selection;
          if (!$from.parent.isTextblock) return false;
          // A note inside a note has no meaning: the command refuses there.
          for (let depth = 1; depth <= $from.depth; depth += 1) {
            if ($from.node(depth).type === noteType) return false;
          }

          const id = newFootnoteId();
          const kind = asFootnoteKind(options?.kind ?? 'footnote');
          const initialText = typeof options?.text === 'string' ? options.text : '';
          const tr: Transaction = state.tr;
          tr.replaceSelectionWith(refType.create({ footnoteId: id, kind }));

          const lists = findFootnotesLists(tr.doc, listType);
          const paragraphs =
            initialText.length > 0
              ? initialText
                  .split(/\r?\n/)
                  .map((line) =>
                    state.schema.nodes.paragraph.create(
                      {},
                      line ? [state.schema.text(line)] : [],
                    ),
                  )
              : [state.schema.nodes.paragraph.create()];
          const note = noteType.create({ id, kind }, paragraphs);
          if (lists.length > 0) {
            const last = lists[lists.length - 1];
            // The note goes behind the notes the list already carries; an
            // empty list (never persisted, but safe) takes it first.
            tr.insert(
              last.node.childCount > 0 ? last.pos + last.node.nodeSize - 1 : last.pos + 1,
              note,
            );
          } else {
            tr.insert(tr.doc.content.size, listType.create({}, [note]));
          }

          if (dispatch) dispatch(tr.scrollIntoView());
          return true;
        },

      updateFootnoteText:
        (id: string, text: string) =>
        ({ state, dispatch }) => {
          const noteType = state.schema.nodes.footnote;
          if (!noteType || !isSafeFootnoteId(id)) return false;

          let targetPos = -1;
          let targetNode: ProseMirrorNode | null = null;
          state.doc.descendants((node, pos) => {
            if (targetNode) return false;
            if (node.type === noteType && node.attrs.id === id) {
              targetPos = pos;
              targetNode = node;
              return false;
            }
            return true;
          });
          if (!targetNode || targetPos < 0) return false;

          const matchedNode: ProseMirrorNode = targetNode;
          const paragraphs = text
            .split(/\r?\n/)
            .map((line) =>
              state.schema.nodes.paragraph.create(
                {},
                line ? [state.schema.text(line)] : [],
              ),
            );
          const replacement = noteType.create(
            matchedNode.attrs,
            paragraphs.length > 0 ? paragraphs : [state.schema.nodes.paragraph.create()],
          );
          if (dispatch) {
            dispatch(state.tr.replaceWith(targetPos, targetPos + matchedNode.nodeSize, replacement));
          }
          return true;
        },

      removeFootnoteById:
        (id: string) =>
        ({ state, dispatch }) => {
          const refType = state.schema.nodes.footnoteReference;
          if (!refType || !isSafeFootnoteId(id)) return false;

          const ranges: Array<{ from: number; to: number }> = [];
          state.doc.descendants((node, pos) => {
            if (node.type === refType && node.attrs.footnoteId === id) {
              ranges.push({ from: pos, to: pos + node.nodeSize });
              return false;
            }
            return true;
          });
          if (ranges.length === 0) return false;

          if (dispatch) {
            const tr = state.tr;
            for (let i = ranges.length - 1; i >= 0; i -= 1) {
              tr.delete(ranges[i].from, ranges[i].to);
            }
            dispatch(tr);
          }
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Alt-f': () => this.editor.commands.insertFootnote(),
    };
  },

  addProseMirrorPlugins() {
    const listType = this.editor.schema.nodes.footnotesList;
    const noteType = this.editor.schema.nodes.footnote;
    return footnotesInvariantPlugin(listType, noteType);
  },
});
