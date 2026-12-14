/**
 * The read side of a band's tracked changes: how a template with its records
 * turns into the chunks a band shows, marks, or writes out.
 */
import type { BandRevision } from '../types/document';

/** One changed chunk of a band's template, in the order the band shows it. */
export interface BandChunk {
  kind: 'plain' | 'insertion' | 'deletion';
  text: string;
  /** The revision the chunk carries, for the marks of the review and the export. */
  revision?: BandRevision;
}

/**
 * Split a template into the chunks its revisions cover, in order. Plain text
 * between two revisions stays its own chunk; a template without revisions is
 * one plain chunk.
 */
export function bandChunks(
  template: string,
  revisions: BandRevision[] | undefined,
): BandChunk[] {
  const chunks: BandChunk[] = [];
  let lastIndex = 0;

  for (const revision of [...(revisions ?? [])].sort((a, b) => a.start - b.start)) {
    const start = clampIndex(revision.start, template.length);
    const end = Math.max(start, clampIndex(revision.end, template.length));
    if (start < lastIndex) continue;
    if (start > lastIndex) {
      chunks.push({ kind: 'plain', text: template.slice(lastIndex, start) });
    }
    if (end > start) {
      chunks.push({ kind: revision.kind, text: template.slice(start, end), revision });
    }
    lastIndex = end;
  }

  if (lastIndex < template.length) {
    chunks.push({ kind: 'plain', text: template.slice(lastIndex) });
  }
  return chunks;
}

/** The index of a range edge, clamped into the template. */
export function clampIndex(value: number, length: number): number {
  return Math.max(0, Math.min(value, length));
}
