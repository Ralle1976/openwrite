/**
 * Footnotes and endnotes — the reference-and-note model.
 *
 * A note lives in the document as a trailing `footnotesList` block that holds
 * one `footnote` per note; the body carries `footnoteReference` atoms that
 * point at a note by id. Both sides of a note live in the document JSON, so
 * autosave, the sidecar, tracked changes inside notes and a single undo step
 * for "reference plus its note" come for free.
 *
 * The same ids surface as HTML attributes (`data-footnote-id`) in the editor
 * output and in every codec bridge, so import, pagination and export read one
 * shape instead of one per format.
 */
import type { TipTapNode } from '../types/document';

/** The two kinds a note can carry; they map onto OOXML footnote vs endnote. */
export type FootnoteKind = 'footnote' | 'endnote';

export const FOOTNOTE_KINDS: readonly FootnoteKind[] = ['footnote', 'endnote'];

/** True when a value is one of the two note kinds; anything else reads as a footnote. */
export function isFootnoteKind(value: unknown): value is FootnoteKind {
  return value === 'footnote' || value === 'endnote';
}

export function asFootnoteKind(value: unknown): FootnoteKind {
  return isFootnoteKind(value) ? value : 'footnote';
}

/* The HTML surface the editor output and the codec bridges share. */
export const FOOTNOTES_ATTRIBUTE = 'data-ow-footnotes';
export const FOOTNOTE_ID_ATTRIBUTE = 'data-footnote-id';
export const FOOTNOTE_KIND_ATTRIBUTE = 'data-footnote-kind';
export const FOOTNOTES_CLASS = 'ow-footnotes';
export const FOOTNOTE_CLASS = 'ow-footnote';
export const FOOTNOTE_REF_CLASS = 'ow-footnote-ref';

/** Attribute map the editor and the codecs write for a reference. */
export function footnoteRefAttributes(id: string, kind: FootnoteKind): Record<string, string> {
  return {
    class: FOOTNOTE_REF_CLASS,
    [FOOTNOTE_ID_ATTRIBUTE]: id,
    [FOOTNOTE_KIND_ATTRIBUTE]: kind,
  };
}

/** Attribute map the editor and the codecs write for one note in the section. */
export function footnoteNoteAttributes(id: string, kind: FootnoteKind): Record<string, string> {
  return {
    class: FOOTNOTE_CLASS,
    [FOOTNOTE_ID_ATTRIBUTE]: id,
    [FOOTNOTE_KIND_ATTRIBUTE]: kind,
  };
}

/** Ids end up in data attributes and Word relationships, so they stay conservative. */
const SAFE_FOOTNOTE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Whether a note id is usable across the editor, HTML and the codecs. */
export function isSafeFootnoteId(id: unknown): id is string {
  return typeof id === 'string' && SAFE_FOOTNOTE_ID.test(id);
}

/** A fresh note id; the shape follows the change ids of track changes. */
export function newFootnoteId(): string {
  return `fn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** One note as it is stored in the document: id, kind and its content blocks. */
export interface FootnoteEntry {
  id: string;
  kind: FootnoteKind;
  blocks: TipTapNode[];
}

/** The trailing notes block of a document, if the document carries one. */
export function findFootnotesList(doc: TipTapNode | undefined | null): TipTapNode | null {
  if (!doc || doc.type !== 'doc' || !Array.isArray(doc.content)) return null;
  for (let i = doc.content.length - 1; i >= 0; i -= 1) {
    const child = doc.content[i];
    if (child?.type === 'footnotesList') return child;
  }
  return null;
}

/** The notes of a document, in the order the list carries them. */
export function collectFootnoteEntries(doc: TipTapNode | undefined | null): FootnoteEntry[] {
  const list = findFootnotesList(doc);
  if (!list || !Array.isArray(list.content)) return [];
  const entries: FootnoteEntry[] = [];
  for (const child of list.content) {
    if (child?.type !== 'footnote' || !isSafeFootnoteId(child.attrs?.id)) continue;
    entries.push({
      id: child.attrs.id,
      kind: asFootnoteKind(child.attrs?.kind),
      blocks: Array.isArray(child.content) ? child.content : [],
    });
  }
  return entries;
}

/** The reference ids of a document, in body order; notes are not their own references. */
export function collectFootnoteReferenceIds(doc: TipTapNode | undefined | null): string[] {
  if (!doc || !Array.isArray(doc.content)) return [];
  const ids: string[] = [];
  const walk = (node: TipTapNode): void => {
    if (node.type === 'footnotesList') return;
    if (node.type === 'footnoteReference' && isSafeFootnoteId(node.attrs?.footnoteId)) {
      ids.push(node.attrs.footnoteId);
    }
    if (Array.isArray(node.content)) node.content.forEach(walk);
  };
  walk(doc);
  return ids;
}

/* ---- The HTML bridge the editor output and the codecs speak ---- */

/**
 * Pull the notes section out of a list of top-level HTML blocks. The section
 * block leaves the body flow; pagination and the preview put its notes at the
 * bottom of the page that carries the reference.
 */
export function extractFootnoteSection(
  blocks: string[],
): { bodyBlocks: string[]; notes: { id: string; kind: FootnoteKind; html: string }[] } {
  const bodyBlocks: string[] = [];
  const notes: { id: string; kind: FootnoteKind; html: string }[] = [];
  for (const block of blocks) {
    if (!new RegExp(`<(?:div|section)[^>]*\\b${FOOTNOTES_ATTRIBUTE}\\b`).test(block)) {
      bodyBlocks.push(block);
      continue;
    }
    // A note contains paragraphs only, so its inner HTML ends at the first
    // closing tag of its own kind — there is no nesting inside a note.
    const notePattern = new RegExp(
      `<(?:div|section)[^>]*\\b${FOOTNOTE_ID_ATTRIBUTE}="([^"]+)"[^>]*>([\\s\\S]*?)</(?:div|section)>`,
      'g',
    );
    let match: RegExpExecArray | null;
    while ((match = notePattern.exec(block)) !== null) {
      const kind = asFootnoteKind(
        new RegExp(`${FOOTNOTE_KIND_ATTRIBUTE}="([^"]+)"`).exec(match[0])?.[1],
      );
      notes.push({ id: match[1], kind, html: match[2] });
    }
  }
  return { bodyBlocks, notes };
}

/** The reference ids a body block points at, in the order they appear. */
export function footnoteReferenceIdsInHtml(html: string): string[] {
  const pattern = new RegExp(`${FOOTNOTE_ID_ATTRIBUTE}="([^"]+)"`, 'g');
  const ids: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    if (isSafeFootnoteId(match[1])) ids.push(match[1]);
  }
  return ids;
}

/**
 * One note as the preview and the print path render it: the ordinal comes
 * from the reference order of the whole document, baked as a data attribute
 * so CSS and the PDF writer read the same number the body shows.
 */
export function renderFootnoteNoteHtml(
  note: { id: string; kind: FootnoteKind; html: string },
  number: number,
): string {
  return `<div class="ow-paged-note" ${FOOTNOTE_ID_ATTRIBUTE}="${note.id}" ${FOOTNOTE_KIND_ATTRIBUTE}="${note.kind}" data-footnote-number="${number}">${note.html}</div>`;
}

/** The whole notes area of one page, or an empty string when the page has none. */
export function renderFootnotesAreaHtml(notesHtml: string[]): string {
  if (notesHtml.length === 0) return '';
  return `<div class="ow-paged-notes">${notesHtml.join('')}</div>`;
}
