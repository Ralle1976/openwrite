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

const BOOLEAN_MARK_NAMES = [
  'bold',
  'italic',
  'underline',
  'strike',
  'subscript',
  'superscript',
] as const;

const SPACING_ATTRS = [
  'spaceBefore',
  'spaceAfter',
  'firstLineIndent',
  'hangingIndent',
] as const;

export interface CapturedLayout extends ParagraphLayoutAttributes {
  spaceBefore?: number | null;
  spaceAfter?: number | null;
  firstLineIndent?: number | null;
  hangingIndent?: number | null;
}

export interface CapturedFormat {
  textStyle: TextStyleAttributes;
  layout: CapturedLayout;
  marks?: string[];
}

const TEXT_STYLE_MARK = 'textStyle';

const hasValues = (attrs: TextStyleAttributes | CapturedLayout): boolean =>
  Object.values(attrs).some((value) => value != null);

function textStyleOf(marks: readonly Mark[] | null | undefined): TextStyleAttributes {
  return readTextStyle((marks ?? []).map((mark) => ({ type: mark.type.name, attrs: mark.attrs })));
}

function booleanMarksOf(marks: readonly Mark[] | null | undefined): string[] {
  const names = new Set((marks ?? []).map((m) => m.type.name));
  return BOOLEAN_MARK_NAMES.filter((name) => names.has(name));
}

function layoutOf(node: ProseMirrorNode): CapturedLayout {
  const out: CapturedLayout = {
    textAlign: normalizeTextAlign(node.attrs.textAlign),
    lineHeight: normalizeLineHeight(node.attrs.lineHeight),
  };
  for (const attr of SPACING_ATTRS) {
    if (node.attrs[attr] != null) {
      out[attr] = node.attrs[attr] as number;
    }
  }
  return out;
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

  const marks = selection.empty
    ? booleanMarksOf(state.storedMarks ?? selection.$from.marks())
    : firstInside(state.doc, selection.from, selection.to, (node) => {
        if (!node.isText) return null;
        const found = booleanMarksOf(node.marks);
        return found.length > 0 ? found : null;
      }) ?? [];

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

  if (marks.length > 0) {
    format.marks = marks;
  }

  return hasCapturedFormat(format) ? format : null;
}

/** The layout values a captured format carries, or null when it carries none. */
function layoutPatch(layout: CapturedLayout): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};
  if (layout.textAlign != null) patch.textAlign = layout.textAlign;
  if (layout.lineHeight != null) patch.lineHeight = layout.lineHeight;
  for (const attr of SPACING_ATTRS) {
    if (layout[attr] != null) patch[attr] = layout[attr];
  }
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
  const marks = format.marks ?? [];
  if (!hasValues(format.textStyle) && !layout && marks.length === 0) return false;

  const tr = state.tr;
  // A property the captured format does not carry is removed, the way a
  // painter covers the whole formatting of the text it is applied to.
  if (hasValues(format.textStyle)) {
    applyTypography(tr, tr.selection, state.schema.marks.textStyle, format.textStyle);
  }
  if (marks.length > 0) {
    const { from, to, empty } = tr.selection;
    for (const markName of BOOLEAN_MARK_NAMES) {
      const markType = state.schema.marks[markName];
      if (!markType) continue;
      if (empty) {
        if (marks.includes(markName)) tr.addStoredMark(markType.create());
        else tr.removeStoredMark(markType);
      } else {
        tr.removeMark(from, to, markType);
        if (marks.includes(markName)) tr.addMark(from, to, markType.create());
      }
    }
  }
  if (layout) applyLayout(tr, layout);

  editor.view.dispatch(tr);
  return true;
}

/** Check if there's a format to paint (for UI state). */
export function hasCapturedFormat(format: CapturedFormat | null): boolean {
  if (!format) return false;
  return hasValues(format.textStyle) || hasValues(format.layout) || Boolean(format.marks?.length);
}
