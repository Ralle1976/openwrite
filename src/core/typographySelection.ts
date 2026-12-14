import type { Mark, MarkType, Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { Selection, Transaction } from '@tiptap/pm/state';
import { isEmptyTextStyle, readTextStyle, type TextStyleAttributes } from './typography';

const KEYS: Array<keyof TextStyleAttributes> = ['fontFamily', 'fontSize', 'color', 'backgroundColor'];

/** Every typography property with its value, `null` where the text carries none. */
export type ResolvedTextStyle = {
  [K in keyof TextStyleAttributes]-?: NonNullable<TextStyleAttributes[K]> | null;
};

/** Typography of the text inside a selection. */
export interface SelectionTypography {
  /** Value at the start of the selection, `null` where the text carries none. */
  values: ResolvedTextStyle;
  /** Keys on which the text inside the selection carries more than one value. */
  mixed: Record<keyof TextStyleAttributes, boolean>;
}

const EMPTY_STYLE: ResolvedTextStyle = {
  fontFamily: null,
  fontSize: null,
  color: null,
  backgroundColor: null,
};

function typographyOfMark(mark: Mark | undefined): ResolvedTextStyle {
  const attrs = readTextStyle(mark ? [{ type: mark.type.name, attrs: mark.attrs }] : []);
  return {
    fontFamily: attrs.fontFamily ?? null,
    fontSize: attrs.fontSize ?? null,
    color: attrs.color ?? null,
    backgroundColor: attrs.backgroundColor ?? null,
  };
}

/** The mark the text typed next gets: a stored mark when there is one, otherwise the mark around the caret. */
function markAtCaret(selection: Selection, storedMarks: readonly Mark[] | null, type: MarkType): Mark | undefined {
  return (storedMarks ?? selection.$from.marks()).find((mark) => mark.type === type);
}

/**
 * Typography of the text inside a selection.
 *
 * At a collapsed caret the style is the one the text typed next gets: the
 * stored marks when there are any, otherwise the marks around the caret.
 */
export function selectionTypography(
  selection: Selection,
  storedMarks: readonly Mark[] | null,
  type: MarkType | undefined,
): SelectionTypography {
  const mixed = { fontFamily: false, fontSize: false, color: false, backgroundColor: false };
  if (!type) return { values: EMPTY_STYLE, mixed };

  if (selection.empty) {
    return { values: typographyOfMark(markAtCaret(selection, storedMarks, type)), mixed };
  }

  let first: ResolvedTextStyle | null = null;
  selection.$from.doc.nodesBetween(selection.from, selection.to, (node) => {
    if (!node.isText) return;
    const style = typographyOfMark(node.marks?.find((mark) => mark.type === type));
    if (!first) {
      first = style;
      return;
    }
    for (const key of KEYS) {
      if (first[key] !== style[key]) mixed[key] = true;
    }
  });
  return { values: first ?? EMPTY_STYLE, mixed };
}

/** The value a property keeps when the patch does not mention it; `null` in the patch removes it. */
const keepUnlessPatched = <T>(patchValue: T | undefined, currentValue: T | null): T | null =>
  patchValue === undefined ? currentValue : (patchValue ?? null);

/** A block whose text the typography bar can format; code blocks keep their fixed font. */
function isTextBlock(node: ProseMirrorNode): boolean {
  return node.isTextblock && node.type.name !== 'codeBlock';
}

/**
 * Whether a paragraph or heading lies inside the selection, including the one
 * at the caret. Character formatting shows only there, and only paragraphs and
 * headings carry an alignment and a line spacing. A selected image, a code
 * block or a gap cursor has none.
 */
export function selectionHasTextBlock(selection: Selection): boolean {
  const { from, to, $from } = selection;
  if (isTextBlock($from.parent)) return true;
  let found = false;
  $from.doc.nodesBetween(from, to, (node) => {
    if (isTextBlock(node)) found = true;
  });
  return found;
}

/**
 * Whether every character inside the selection is inline code, which keeps its
 * fixed font and colour, so character formatting could not show there.
 */
export function selectionIsCode(
  selection: Selection,
  storedMarks: readonly Mark[] | null,
  codeType: MarkType | undefined,
): boolean {
  if (!codeType) return false;
  if (selection.empty) return markAtCaret(selection, storedMarks, codeType) !== undefined;

  let seenText = false;
  let allCode = true;
  selection.$from.doc.nodesBetween(selection.from, selection.to, (node) => {
    if (!node.isText) return;
    seenText = true;
    if (!codeType.isInSet(node.marks)) allCode = false;
  });
  return seenText && allCode;
}

/** The typography a run keeps when only the properties of the patch change. */
function mergeTypography(current: ResolvedTextStyle, patch: TextStyleAttributes): ResolvedTextStyle {
  return {
    fontFamily: keepUnlessPatched(patch.fontFamily, current.fontFamily),
    fontSize: keepUnlessPatched(patch.fontSize, current.fontSize),
    color: keepUnlessPatched(patch.color, current.color),
    backgroundColor: keepUnlessPatched(patch.backgroundColor, current.backgroundColor),
  };
}

/**
 * Change typography properties of the text inside the selection.
 *
 * Every run keeps the properties the patch does not mention, so changing the
 * colour of a selection with several fonts does not unify them. A `null` in
 * the patch removes that property; a run left without any typography loses
 * the mark. At a collapsed caret the style applies to the text typed next.
 */
export function applyTypography(
  tr: Transaction,
  selection: Selection,
  type: MarkType | undefined,
  patch: TextStyleAttributes,
): void {
  if (!type) return;

  if (selection.empty) {
    const next = mergeTypography(typographyOfMark(markAtCaret(selection, tr.storedMarks, type)), patch);
    if (isEmptyTextStyle(next)) tr.removeStoredMark(type);
    else tr.addStoredMark(type.create(next));
    return;
  }

  const { from, to } = selection;
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || !node.marks) return;
    const start = Math.max(pos, from);
    const end = Math.min(pos + node.nodeSize, to);
    const next = mergeTypography(
      typographyOfMark(node.marks.find((mark) => mark.type === type)),
      patch,
    );
    if (isEmptyTextStyle(next)) tr.removeMark(start, end, type);
    else tr.addMark(start, end, type.create(next));
  });
}
