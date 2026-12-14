import type { Editor } from '@tiptap/react';

/** Place selection into the last safe body textblock when caret is not already in editable body prose. */
export function ensureBodyTextblockSelection(editor: Editor): void {
  const { state } = editor;
  const { $from } = state.selection;
  const noteType = state.schema.nodes.footnote;
  let insideFootnote = false;
  for (let depth = 1; depth <= $from.depth; depth += 1) {
    if ($from.node(depth).type === noteType) insideFootnote = true;
  }
  if ($from.parent.isTextblock && !insideFootnote) return;

  let targetPos: number | null = null;
  state.doc.descendants((node, pos) => {
    if (node.type.name === 'footnotesList') return false;
    if (node.isTextblock) {
      targetPos = pos + 1 + node.content.size;
    }
    return true;
  });
  if (targetPos !== null) {
    editor.chain().setTextSelection(targetPos).run();
  }
}
