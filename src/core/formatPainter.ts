/**
 * Format Painter: capture format from selection and apply to new selection.
 *
 * Captures textStyle (font, size, color, background) and paragraph layout
 * (alignment, line height) from the current selection.
 * Single click = apply once; double click = persistent mode (lock).
 */

import type { Editor } from '@tiptap/react';
import type { Mark, Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import {
  normalizeLineHeight,
  normalizeTextAlign,
  readTextStyle,
  type ParagraphLayoutAttributes,
  type TextStyleAttributes,
} from './typography';
import { applyTypography } from './typographySelection';

export interface CapturedFormat {
  textStyle: TextStyleAttributes;
  layout: ParagraphLayoutAttributes;
}

const TEXT_STYLE_MARK = 'textStyle';

const hasValues = (attrs: TextStyleAttributes | ParagraphLayoutAttributes): boolean =>
  Object.values(attrs).some((value) => value != null);

function textStyleOf(marks: readonly Mark[] | null | undefined): TextStyleAttributes {
  return readTextStyle((marks ?? []).map((mark) => ({ type: mark.type.name, attrs: mark.attrs })));
}

function layoutOf(node: ProseMirrorNode): ParagraphLayoutAttributes {
  return {
    textAlign: normalizeTextAlign(node.attrs.textAlign),
    lineHeight: normalizeLineHeight(node.attrs.lineHeight),
  };
}

/** The first node inside the range that answers `read`, or null. */
function firstInside<T>(
  doc: ProseMirrorNode,
  from: number,
  to: number,
  read: (node: ProseMirrorNode) => T | null,
): T | null {
  const found: T[] = [];
  doc.nodesBetween(from, to, (node) => {
    if (found.length > 0) return false;
    const value = read(node);
    if (value !== null) found.push(value);
    return true;
  });
  return found[0] ?? null;
}

/** Capture format from the current selection. */
export function captureFormat(editor: Editor): CapturedFormat | null {
  const { state } = editor;
  const { selection } = state;

  const format: CapturedFormat = selection.empty
    ? {
        // At a caret the format is the one the text typed next gets.
        textStyle: textStyleOf(state.storedMarks ?? selection.$from.marks()),
        layout: layoutOf(selection.$from.parent),
      }
    : {
        textStyle:
          firstInside(state.doc, selection.from, selection.to, (node) =>
            node.isText && node.marks.some((mark) => mark.type.name === TEXT_STYLE_MARK)
              ? textStyleOf(node.marks)
              : null,
          ) ?? {},
        layout:
          firstInside(state.doc, selection.from, selection.to, (node) =>
            node.type.name === 'paragraph' || node.type.name === 'heading' ? layoutOf(node) : null,
          ) ?? {},
      };

  return hasCapturedFormat(format) ? format : null;
}

/** The layout values a captured format carries, or null when it carries none. */
function layoutPatch(layout: ParagraphLayoutAttributes): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};
  if (layout.textAlign != null) patch.textAlign = layout.textAlign;
  if (layout.lineHeight != null) patch.lineHeight = layout.lineHeight;
  return Object.keys(patch).length > 0 ? patch : null;
}

/** Write the layout onto every paragraph and heading the selection covers. */
function applyLayout(tr: Transaction, patch: Record<string, unknown>): void {
  const { from, to } = tr.selection;
  const blocks: number[] = [];
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === 'paragraph' || node.type.name === 'heading') blocks.push(pos);
    return true;
  });
  // The positions stay valid: a node markup keeps the size of its node.
  for (const pos of blocks.reverse()) {
    const node = tr.doc.nodeAt(pos);
    if (node) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...patch });
  }
}

/** Apply captured format to the current selection. */
export function applyFormat(editor: Editor, format: CapturedFormat): boolean {
  const { state } = editor;
  const layout = layoutPatch(format.layout);
  if (!hasValues(format.textStyle) && !layout) return false;

  const tr = state.tr;
  // A property the captured format does not carry is removed, the way a
  // painter covers the whole formatting of the text it is applied to.
  if (hasValues(format.textStyle)) {
    applyTypography(tr, tr.selection, state.schema.marks.textStyle, format.textStyle);
  }
  if (layout) applyLayout(tr, layout);

  editor.view.dispatch(tr);
  return true;
}

/** Check if there's a format to paint (for UI state). */
export function hasCapturedFormat(format: CapturedFormat | null): boolean {
  if (!format) return false;
  return hasValues(format.textStyle) || hasValues(format.layout);
}
