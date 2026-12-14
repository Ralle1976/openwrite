/**
 * The append-transaction rule that keeps a note and its reference whole.
 *
 * Notes without a reference are taken out again, a list that drifts into the
 * middle of the document (a paste, a deletion behind it) moves back to the
 * end, duplicate lists fold into one, and the notes sit in the order the
 * references carry them — so the number a note shows under matches the
 * number its reference shows.
 */
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { isSafeFootnoteId } from '../../core/footnotes';

const footnotesInvariant = new PluginKey('owFootnotesInvariant');

/**
 * The reference ids of the body text, in the order they appear, without
 * duplicates. The notes keep this order so their numbers match their refs.
 */
function collectReferenceIdsInOrder(
  doc: ProseMirrorNode,
  listType: ProseMirrorNode['type'],
): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const walk = (node: ProseMirrorNode): void => {
    node.forEach((child) => {
      if (child.type === listType) return;
      if (child.type.name === 'footnoteReference' && isSafeFootnoteId(child.attrs.footnoteId)) {
        if (!seen.has(child.attrs.footnoteId)) {
          seen.add(child.attrs.footnoteId);
          ids.push(child.attrs.footnoteId);
        }
      }
      walk(child);
    });
  };
  walk(doc);
  return ids;
}

/** The top-level notes blocks of a document, with the position they sit at. */
export function findFootnotesLists(
  doc: ProseMirrorNode,
  listType: ProseMirrorNode['type'],
): { node: ProseMirrorNode; pos: number }[] {
  const lists: { node: ProseMirrorNode; pos: number }[] = [];
  doc.forEach((child, offset) => {
    if (child.type === listType) lists.push({ node: child, pos: offset });
  });
  return lists;
}

/**
 * The invariant rule of the footnote system, as the plugin list the
 * extension hands to ProseMirror.
 */
export function footnotesInvariantPlugin(
  listType: ProseMirrorNode['type'],
  noteType: ProseMirrorNode['type'],
): Plugin[] {
  if (!listType || !noteType) return [];

  return [
    new Plugin({
      key: footnotesInvariant,
      appendTransaction: (transactions, _oldState, newState: EditorState) => {
        if (!transactions.some((tr) => tr.docChanged)) return null;
        const doc = newState.doc;
        const lists = findFootnotesLists(doc, listType);
        if (lists.length === 0) return null;

        // The notes survive in the order the references carry them, so the
        // number a note shows under matches the number its reference shows.
        const refIds = collectReferenceIdsInOrder(doc, listType);
        const referenced = new Set(refIds);
        const orderOf = new Map(refIds.map((id, index) => [id, index]));
        const currentNotes: ProseMirrorNode[] = [];
        const keptNotes: ProseMirrorNode[] = [];
        for (const list of lists) {
          list.node.forEach((note) => {
            if (note.type !== noteType) return;
            currentNotes.push(note);
            const id = note.attrs.id;
            if (
              isSafeFootnoteId(id) &&
              referenced.has(id) &&
              !keptNotes.some((kept) => kept.attrs.id === id)
            ) {
              keptNotes.push(note);
            }
          });
        }
        keptNotes.sort(
          (a, b) =>
            (orderOf.get(a.attrs.id) ?? refIds.length) -
            (orderOf.get(b.attrs.id) ?? refIds.length),
        );

        const last = doc.child(doc.childCount - 1);
        const needsRebuild =
          lists.length !== 1 ||
          lists[lists.length - 1].node !== last ||
          currentNotes.length !== keptNotes.length ||
          keptNotes.some((note, index) => note !== currentNotes[index]);
        if (!needsRebuild) return null;

        // Take every list out where it stands — highest positions first, so
        // the deletes do not shift the ones ahead of them — and put one
        // list with the kept notes back at the end. The fix joins the
        // change that caused it, so an undo takes both steps back as one.
        const tr = newState.tr;
        for (const list of [...lists].reverse()) {
          tr.delete(list.pos, list.pos + list.node.nodeSize);
        }
        if (keptNotes.length > 0) {
          tr.insert(tr.doc.content.size, listType.create({}, keptNotes));
        }
        return tr;
      },
    }),
  ];
}
