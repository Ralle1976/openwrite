import type { DragEvent } from 'react';
import type { Editor } from '@tiptap/react';
import { IMAGE_DROP_EXTENSION_RE } from '../core/htmlSanitizer';

/**
 * File-drop behavior of the canvas: supported documents import as new
 * content, image files insert at the caret.
 */

/** Only let the browser start a drop for real file payloads. */
export const acceptFileDrag = (e: DragEvent<HTMLElement>): void => {
  if (e.dataTransfer.types.includes('Files')) {
    e.preventDefault();
  }
};

/** Import a dropped document file or insert a dropped image at the caret. */
export const dropFile = (
  event: DragEvent<HTMLElement>,
  editor: Editor | null,
  onImportFile: (file: File) => void,
  onImageRejected?: () => void,
): void => {
  if (event.defaultPrevented) return;
  const file = event.dataTransfer.files?.[0];
  if (!file) return;
  if (/\.(md|markdown|txt|html?|docx|odt|json|owrite)$/i.test(file.name)) {
    event.preventDefault();
    void onImportFile(file);
    return;
  }
  if (
    editor &&
    (file.type.startsWith('image/') || IMAGE_DROP_EXTENSION_RE.test(file.name))
  ) {
    event.preventDefault();
    const reader = new FileReader();
    reader.onload = () => {
      if (editor.isDestroyed) return;
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        onImageRejected?.();
        return;
      }
      const alt = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      const inserted = editor.chain().focus().setImageBlock({ src, alt, width: 75 }).run();
      if (!inserted) {
        onImageRejected?.();
      }
    };
    reader.readAsDataURL(file);
  }
};
