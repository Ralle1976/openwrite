import type { Editor } from '@tiptap/react';

/**
 * Clipboard actions of the home tab. They read the plain text of the
 * selection into the system clipboard (where the browser allows it) and let
 * the editor handle the document side.
 */

/** Cut the selected text to the system clipboard and delete it. */
export const cutSelection = (editor: Editor, writeDisabled: boolean): void => {
  if (writeDisabled || editor.state.selection.empty) return;
  const { from, to } = editor.state.selection;
  const text = editor.state.doc.textBetween(from, to, '\n');
  if (text && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(text).catch(() => {});
  }
  editor.chain().focus().deleteSelection().run();
};

/** Copy the selected text to the system clipboard. */
export const copySelection = (editor: Editor, writeDisabled: boolean): void => {
  if (writeDisabled || editor.state.selection.empty) return;
  const { from, to } = editor.state.selection;
  const text = editor.state.doc.textBetween(from, to, '\n');
  if (text && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(text).catch(() => {});
  }
};

/**
 * Paste plain text from the system clipboard into the editor. Without
 * clipboard read access the editor only takes the focus; a failed read
 * reports the paste title as the status message.
 */
export const pasteFromClipboard = (
  editor: Editor,
  writeDisabled: boolean,
  t: (key: 'ribbon.paste') => string,
  onStatusMessage: (message: string) => void,
): void => {
  if (writeDisabled) return;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
    void navigator.clipboard
      .readText()
      .then((text) => {
        if (text) {
          editor.chain().focus().insertContent(text).run();
        } else {
          editor.commands.focus();
        }
      })
      .catch(() => {
        editor.commands.focus();
        onStatusMessage(t('ribbon.paste'));
      });
    return;
  }
  editor.commands.focus();
};
