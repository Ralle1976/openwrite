/**
 * Änderungsverfolgung — the logic of the tracked changes.
 *
 * A tracked insertion is text that carries the `insertion` mark, a tracked
 * deletion is text that is not removed but carries the `deletion` mark. The
 * marks and the editing rules live in `src/extensions/trackChanges.ts`; this
 * module reads the changes out of a document and resolves them.
 */
import type { MarkType, Node } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import type { TipTapMark } from '../types/document';
import { readParagraphMark, resolveParagraphMark } from './paragraphMarks';

/** What a change does to the text. */
export type ChangeKind = 'insertion' | 'deletion';

/** How a change is resolved: accepted (it stays) or rejected (it goes). */
export type ChangeDecision = 'accept' | 'reject';

/** One pending change of the document. */
export interface TrackedChange {
  /** Id of the change; one change keeps one id from the first to the last letter. */
  changeId: string;
  kind: ChangeKind;
  author: string;
  /** ISO timestamp of the change. */
  date: string;
  /** Position of the first character of the change in the document. */
  from: number;
  /** Position behind the last character of the change. */
  to: number;
  /** The text of the change; the break sign for a paragraph mark. */
  text: string;
  /** True when the change is the mark of a paragraph, not a stretch of text. */
  block?: boolean;
}

/** Id of a change that is not in the document yet. */
export function newChangeId(): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `c-${random}${Date.now().toString(36).slice(-4)}`;
}

/**
 * A stable number for a change id.
 *
 * The Word file identifies a change by a number; the same change keeps the
 * same number in every run of the file, so the number is derived from the id
 * instead of counted. The whole 32-bit space is used — a smaller one would
 * hand two different changes of the same document the same number, and the
 * Word file would carry two revisions under one id.
 */
export function changeIdToNumber(changeId: string): number {
  let hash = 2166136261;
  for (let index = 0; index < changeId.length; index += 1) {
    hash ^= changeId.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

/** The change a text carries: its kind, its id, its author and its date. */
export interface ChangeMark {
  kind: ChangeKind;
  changeId: string;
  author: string;
  date: string;
}

/** The tracked change a text carries, empty when the text is not changed. */
export function readChangeMark(marks?: TipTapMark[]): ChangeMark | null {
  const insertion = marks?.find((mark) => mark.type === 'insertion');
  if (insertion) {
    return {
      kind: 'insertion',
      changeId: String(insertion.attrs?.changeId ?? ''),
      author: String(insertion.attrs?.author ?? ''),
      date: String(insertion.attrs?.date ?? ''),
    };
  }
  const deletion = marks?.find((mark) => mark.type === 'deletion');
  if (deletion) {
    return {
      kind: 'deletion',
      changeId: String(deletion.attrs?.changeId ?? ''),
      author: String(deletion.attrs?.author ?? ''),
      date: String(deletion.attrs?.date ?? ''),
    };
  }
  return null;
}

/** Shorten a tracked change excerpt for sidebar/panel cards. */
export function changeExcerpt(text: string, limit = 60): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat;
}

/** Format a tracked change ISO timestamp for display in the active locale. */
export function formatChangeTimestamp(date: string, locale: string): string {
  if (!date) return '';
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleString(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

/**
 * The pending changes of a document, in document order.
 *
 * Text that carries the same change id and sits next to each other belongs to
 * one change; a change that is interrupted by other text is two changes,
 * because accepting one of them cannot decide the other.
 */
export function collectChanges(
  doc: Node,
  insertion: MarkType,
  deletion: MarkType,
): TrackedChange[] {
  const changes: TrackedChange[] = [];
  let current: TrackedChange | null = null;

  const flush = () => {
    if (current) changes.push(current);
    current = null;
  };

  doc.descendants((node, pos) => {
    if (node.type.name === 'paragraph' || node.type.name === 'heading') {
      // A marked break of a block is a change of its own; the text inside the
      // block is read on its own below.
      flush();
      const mark = readParagraphMark(node);
      if (mark) {
        current = {
          changeId: mark.changeId,
          kind: mark.kind,
          author: mark.author,
          date: mark.date,
          from: pos,
          to: pos + node.nodeSize,
          text: '¶',
          block: true,
        };
      }
      return;
    }
    if (!node.isText) return;
    const mark = node.marks.find(
      (candidate) => candidate.type === insertion || candidate.type === deletion,
    );
    if (!mark) {
      flush();
      return;
    }
    const kind: ChangeKind = mark.type === insertion ? 'insertion' : 'deletion';
    const changeId = String(mark.attrs.changeId ?? '');
    const text = node.text ?? '';
    if (current && current.changeId === changeId && current.kind === kind && current.to === pos) {
      current.to = pos + node.nodeSize;
      current.text += text;
      return;
    }
    flush();
    current = {
      changeId,
      kind,
      author: String(mark.attrs.author ?? ''),
      date: String(mark.attrs.date ?? ''),
      from: pos,
      to: pos + node.nodeSize,
      text,
    };
  });
  flush();

  return changes;
}

/** The change with this id, empty when the document does not carry it. */
export function changeById(
  doc: Node,
  changeId: string,
  insertion: MarkType,
  deletion: MarkType,
): TrackedChange | null {
  return collectChanges(doc, insertion, deletion).find((change) => change.changeId === changeId) ?? null;
}

/**
 * Resolve one change in a transaction.
 *
 * Accepting an insertion keeps the text, accepting a deletion removes it;
 * rejecting an insertion removes the text, rejecting a deletion keeps it. The
 * change of a paragraph mark resolves through the break: accepting a deleted
 * break joins the paragraphs, rejecting an inserted break undoes the split.
 */
export function applyDecision(
  tr: Transaction,
  change: TrackedChange,
  decision: ChangeDecision,
  insertion: MarkType,
  deletion: MarkType,
): void {
  if (change.block) {
    resolveParagraphMark(tr, change, decision);
    return;
  }
  if (change.kind === 'insertion') {
    if (decision === 'accept') tr.removeMark(change.from, change.to, insertion);
    else tr.delete(change.from, change.to);
    return;
  }
  if (decision === 'accept') tr.delete(change.from, change.to);
  else tr.removeMark(change.from, change.to, deletion);
}

/**
 * Resolve every change of the document.
 *
 * The changes are resolved from the end of the document to its start, so the
 * position of a change that is still open stays valid.
 */
export function applyAllDecisions(
  tr: Transaction,
  doc: Node,
  decision: ChangeDecision,
  insertion: MarkType,
  deletion: MarkType,
): number {
  const changes = collectChanges(doc, insertion, deletion).sort((a, b) => b.from - a.from);
  for (const change of changes) {
    applyDecision(tr, change, decision, insertion, deletion);
  }
  return changes.length;
}

/**
 * True when every character of the range carries the mark.
 *
 * A range that is only partly marked is a range of ordinary text with a
 * change in it — the change must not decide the whole range.
 */
export function rangeFullyMarked(
  doc: Node,
  from: number,
  to: number,
  type: MarkType,
): boolean {
  let characters = 0;
  let marked = 0;
  doc.nodesBetween(from, to, (node) => {
    if (!node.isText) return true;
    const length = node.text?.length ?? 0;
    characters += length;
    if (type.isInSet(node.marks)) marked += length;
    return true;
  });
  return characters > 0 && characters === marked;
}


