/**
 * Format Painter: capture format from selection and apply to new selection.
 *
 * Captures textStyle (font, size, color, background) and paragraph layout
 * (alignment, line height, spacing, indent) from the current selection.
 * Single click = apply once; double click = persistent mode (lock).
 */

import type { Editor } from '@tiptap/react';
import { readTextStyle, type TextStyleAttributes } from './typography';
import type { ParagraphLayoutAttributes } from './typography';

export interface CapturedFormat {
  textStyle: TextStyleAttributes;
  layout: ParagraphLayoutAttributes;
}

/** Capture format from the current selection. */
export function captureFormat(editor: Editor): CapturedFormat | null {
  const { state } = editor;
  const { selection } = state;
  const { from, to } = selection;

  if (from === to) {
    // At caret position - capture marks at caret
    const marks = state.storedMarks ?? state.selection.$from.marks();
    const textStyle = readTextStyle(marks as any);

    // Get paragraph layout from the node at caret
    const node = state.selection.$from.parent;
    const layout: ParagraphLayoutAttributes = {
      textAlign: (node.attrs.textAlign as any) ?? null,
      lineHeight: (node.attrs.lineHeight as any) ?? null,
    };

    return { textStyle, layout };
  }

  // Selection range - get format from first text node in selection
  let capturedTextStyle: TextStyleAttributes = {};
  let capturedLayout: ParagraphLayoutAttributes = {};

  state.doc.descendants((node: any, pos: number) => {
    if (pos >= from && pos <= to) {
      if (node.isText && node.marks.length > 0 && Object.keys(capturedTextStyle).length === 0) {
        capturedTextStyle = readTextStyle(node.marks as any);
      }
      if ((node.type.name === 'paragraph' || node.type.name === 'heading') && Object.keys(capturedLayout).length === 0) {
        capturedLayout = {
          textAlign: (node.attrs.textAlign as any) ?? null,
          lineHeight: (node.attrs.lineHeight as any) ?? null,
        };
      }
    }
    return true;
  });

  if (Object.keys(capturedTextStyle).length === 0 && Object.keys(capturedLayout).length === 0) {
    return null;
  }

  return { textStyle: capturedTextStyle, layout: capturedLayout };
}

/** Apply captured format to the current selection. */
export function applyFormat(editor: Editor, format: CapturedFormat): boolean {
  const { commands } = editor;

  // Apply text style marks
  let success = true;

  if (format.textStyle.fontFamily) {
    success = commands.setFontFamily(format.textStyle.fontFamily!) && success;
  }
  if (format.textStyle.fontSize) {
    success = commands.setFontSize(format.textStyle.fontSize!) && success;
  }
  if (format.textStyle.color) {
    success = commands.setColor(format.textStyle.color!) && success;
  }
  if (format.textStyle.backgroundColor) {
    success = commands.setHighlight(format.textStyle.backgroundColor!) && success;
  }

  // Apply paragraph layout
  if (format.layout.textAlign) {
    success = commands.setTextAlign(format.layout.textAlign!) && success;
  }
  if (format.layout.lineHeight) {
    success = commands.setLineHeight(format.layout.lineHeight!) && success;
  }

  return success;
}

/** Check if there's a format to paint (for UI state). */
export function hasCapturedFormat(format: CapturedFormat | null): boolean {
  if (!format) return false;
  return (
    Object.keys(format.textStyle).some((k) => format.textStyle[k as keyof typeof format.textStyle] != null) ||
    Object.keys(format.layout).some((k) => format.layout[k as keyof typeof format.layout] != null)
  );
}