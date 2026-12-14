/**
 * The engine of the tracked changes of a header or footer.
 *
 * A band keeps its template as one line and its revisions as ranges in that
 * line. An edit reaches the engine as the old line, the new line and the
 * revisions between them, so every path into a band takes the same rules:
 * text taken out while the recording is on stays in the line as a deletion,
 * unless it was already a revision (typed text is gone for good, already
 * deleted text is accepted where it sat); text put in becomes an insertion
 * that joins the neighbouring insertion of the same author; an edit made
 * while the recording is off keeps the records valid by shifting with the
 * text instead of pointing past it.
 */
import { MAX_HEADER_FOOTER_LENGTH } from './headerFooterTemplate';
import { clampIndex } from './bandChunks';
import type { BandHalfRevisions, BandRevision } from '../types/document';

/**
 * The diff of two strings: the length of the common prefix and of the common
 * suffix. The cut never falls between the two halves of a surrogate pair, so
 * an emoji pasted into a band never splits in two.
 */
function diffEnds(oldText: string, newText: string): { prefix: number; suffix: number } {
  const max = Math.min(oldText.length, newText.length);

  let prefix = 0;
  while (prefix < max && oldText[prefix] === newText[prefix]) prefix += 1;
  // A cut between the halves of a pair moves back to the start of the pair.
  while (
    prefix > 0 &&
    isHighSurrogate(oldText, prefix - 1) &&
    isLowSurrogate(oldText, prefix)
  ) {
    prefix -= 1;
  }

  let suffix = 0;
  while (
    suffix < max - prefix &&
    oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const suffixStart = oldText.length - suffix;
  while (
    suffixStart > 0 &&
    isHighSurrogate(oldText, suffixStart - 1) &&
    isLowSurrogate(oldText, suffixStart)
  ) {
    suffix -= 1;
  }

  return { prefix, suffix };
}

function isHighSurrogate(text: string, index: number): boolean {
  const code = text.charCodeAt(index);
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(text: string, index: number): boolean {
  const code = text.charCodeAt(index);
  return code >= 0xdc00 && code <= 0xdfff;
}

/** Who an edit is recorded under, and how a fresh change gets its id. */
export interface BandRecorder {
  author: string;
  /** ISO timestamp the edit carries. */
  date: string
  /** A fresh id for a change that starts here. */
  newChangeId: () => string;
}

/** The result of a recorded edit of one band half. */
export interface BandEditResult {
  template: string;
  revisions: BandRevision[];
  /** False when the edit was refused: the half would grow past its limit. */
  applied: boolean;
}

/** The result of an edit made while the recording is off. */
export interface BandRemapResult {
  template: string;
  revisions: BandRevision[];
}

/**
 * Record an edit of one half of a band.
 *
 * Plain text that the edit takes out is kept in the line as a deletion, text
 * that a revision already covers is dropped: typed text is gone for good, and
 * text that was already deleted is accepted where it sat. Text put in becomes
 * an insertion that adopts the id of the same-author revision it touches.
 */
export function applyBandEdit(
  template: string,
  revisions: BandRevision[],
  next: string,
  recorder: BandRecorder,
): BandEditResult {
  if (template === next) return { template, revisions, applied: true };

  const { prefix, suffix } = diffEnds(template, next);
  const removedStart = prefix;
  const removedEnd = template.length - suffix;
  const removed = template.slice(removedStart, removedEnd);
  const added = next.slice(prefix, next.length - suffix);
  // Which characters of the removed range a revision already covered.
  const covered = new Array<boolean>(removed.length).fill(false);
  for (const revision of revisions) {
    const from = Math.max(revision.start, removedStart);
    const to = Math.min(revision.end, removedEnd);
    for (let index = from; index < to; index += 1) covered[index - removedStart] = true;
  }
  // Plain text stays in the line as a deletion; covered text is dropped.
  let delText = '';
  for (let index = 0; index < removed.length; index += 1) {
    if (!covered[index]) delText += removed[index];
  }

  const keptStart = template.slice(0, removedStart);
  const keptEnd = template.slice(removedEnd);
  const shift = delText.length + added.length - removed.length;
  const nextTemplate = keptStart + delText + added + keptEnd;
  // A half that would grow past its limit refuses the edit instead of cutting
  // the text: a cut would turn the rest of a token into plain text, and the
  // text a deletion keeps would be lost.
  if (Array.from(nextTemplate).length > MAX_HEADER_FOOTER_LENGTH) {
    return { template, revisions, applied: false };
  }
  // The revisions that survive the edit: those before keep their ranges, those
  // behind move with the text, and one that the edit cuts in two keeps the
  // pieces outside the removed range.
  const kept: BandRevision[] = [];
  for (const revision of revisions) {
    if (revision.end <= removedStart) {
      kept.push(revision);
      continue;
    }
    if (revision.start >= removedEnd) {
      kept.push({ ...revision, start: revision.start + shift, end: revision.end + shift });
      continue;
    }
    const leftEnd = Math.min(revision.end, removedStart);
    if (revision.start < leftEnd) {
      kept.push({ ...revision, start: revision.start, end: leftEnd });
    }
    const rightStart = Math.max(revision.start, removedEnd);
    if (rightStart < revision.end) {
      kept.push({ ...revision, start: rightStart + shift, end: revision.end + shift });
    }
  }
  // The records of the edit itself. A deletion sits where the plain text was
  // taken out, the insertion where the new text went in; both adopt the id of
  // a revision of the same author they touch, so a run of keystrokes stays
  // one change.
  const delStart = removedStart;
  const delEnd = removedStart + delText.length;
  const insStart = delEnd;
  const insEnd = insStart + added.length;
  const delRevision: BandRevision | null = delText
    ? {
        kind: 'deletion',
        changeId: recorder.newChangeId(),
        author: recorder.author,
        date: recorder.date,
        start: delStart,
        end: delEnd,
      }
    : null;
  const insRevision: BandRevision | null = added
    ? {
        kind: 'insertion',
        changeId: recorder.newChangeId(),
        author: recorder.author,
        date: recorder.date,
        start: insStart,
        end: insEnd,
      }
    : null;
  if (delRevision) delRevision.changeId = adoptId(kept, delRevision, recorder);
  if (insRevision) insRevision.changeId = adoptId(kept, insRevision, recorder);

  const merged = mergeRevisions([
    ...kept,
    ...(delRevision ? [delRevision] : []),
    ...(insRevision ? [insRevision] : []),
  ]);
  return { template: nextTemplate, revisions: merged, applied: true };
}

/**
 * The change id a new revision takes: the one of a touching revision of the
 * same kind and author, so consecutive edits stay one change; a fresh id when
 * none touches.
 */
function adoptId(
  kept: BandRevision[],
  revision: BandRevision,
  recorder: BandRecorder,
): string {
  const touching = kept.find(
    (candidate) =>
      candidate.kind === revision.kind &&
      candidate.author === recorder.author &&
      (candidate.end === revision.start || candidate.start === revision.end),
  );
  return touching?.changeId ?? revision.changeId;
}

/**
 * Sort the revisions of a half and join the ones that touch and share their
 * id, so one change is one range wherever the engine can keep it so.
 */
function mergeRevisions(revisions: BandRevision[]): BandRevision[] {
  const sorted = [...revisions].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: BandRevision[] = [];
  for (const revision of sorted) {
    if (revision.start === revision.end) continue;
    const last = merged[merged.length - 1];
    if (
      last &&
      last.kind === revision.kind &&
      last.changeId === revision.changeId &&
      last.end === revision.start
    ) {
      last.end = revision.end;
      continue;
    }
    merged.push(revision);
  }
  return merged;
}

/**
 * Keep the records valid across an edit made while the recording is off.
 *
 * Nothing is recorded: text that goes is gone, and a record shrinks or moves
 * with the text instead of pointing past it. A record that loses its whole
 * text is dropped.
 */
export function remapBandRevisions(
  template: string,
  revisions: BandRevision[],
  next: string,
): BandRevision[] {
  if (revisions.length === 0 || template === next) return revisions;

  const { prefix, suffix } = diffEnds(template, next);
  const removedStart = prefix;
  const removedEnd = template.length - suffix;
  const shift = next.length - suffix - removedEnd;

  const remapped: BandRevision[] = [];
  for (const revision of revisions) {
    if (revision.end <= removedStart) {
      remapped.push(revision);
      continue;
    }
    if (revision.start >= removedEnd) {
      remapped.push({ ...revision, start: revision.start + shift, end: revision.end + shift });
      continue;
    }
    const leftEnd = Math.min(revision.end, removedStart);
    if (revision.start < leftEnd) {
      remapped.push({ ...revision, start: revision.start, end: leftEnd });
    }
    const rightStart = Math.max(revision.start, removedEnd);
    if (rightStart < revision.end) {
      remapped.push({ ...revision, start: rightStart + shift, end: revision.end + shift });
    }
  }
  return mergeRevisions(remapped);
}

/**
 * The revisions a stored band carries, checked against its two halves.
 *
 * A record that does not name a change, points past its half, or covers no
 * character is left out, so a broken store never reaches the editor as a
 * change the review could resolve into a cut.
 */
export function readBandRevisions(
  left: string,
  right: string,
  raw: unknown,
): BandHalfRevisions | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const halves = raw as { left?: unknown; right?: unknown };
  const leftRevisions = readHalf(left, halves.left);
  const rightRevisions = readHalf(right, halves.right);
  if (!leftRevisions && !rightRevisions) return undefined;
  return {
    ...(leftRevisions ? { left: leftRevisions } : {}),
    ...(rightRevisions ? { right: rightRevisions } : {}),
  };
}

/** The valid records of one half, or none when the half carries none. */
function readHalf(template: string, raw: unknown): BandRevision[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const revisions: BandRevision[] = [];
  for (const entry of raw) {
    const revision = readRevision(entry, template.length);
    if (revision) revisions.push(revision);
  }
  if (revisions.length === 0) return undefined;
  return revisions.sort((a, b) => a.start - b.start || a.end - b.end);
}

/** One record of a stored band, kept only when it names and points a real change. */
function readRevision(raw: unknown, length: number): BandRevision | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (record.kind !== 'insertion' && record.kind !== 'deletion') return null;
  if (typeof record.changeId !== 'string' || record.changeId === '') return null;
  if (typeof record.author !== 'string' || record.author === '') return null;
  if (typeof record.date !== 'string' || record.date === '') return null;
  if (typeof record.start !== 'number' || !Number.isFinite(record.start)) return null;
  if (typeof record.end !== 'number' || !Number.isFinite(record.end)) return null;
  const start = clampIndex(Math.floor(record.start), length);
  const end = clampIndex(Math.floor(record.end), length);
  if (start >= end) return null;
  return { kind: record.kind, changeId: record.changeId, author: record.author, date: record.date, start, end };
}
