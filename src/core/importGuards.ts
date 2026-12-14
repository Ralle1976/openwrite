import type { DocumentComment, DocumentSource } from '../types/document';
import { dropOrphanReplies } from './commentThreads';
import { normalizeSources } from './sources';

/**
 * Margin-note ids end up inside CSS selectors (`mark[data-comment-id="..."]`),
 * so they are restricted to a conservative character set.
 */
const SAFE_COMMENT_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Whether a margin-note id is safe to interpolate into a selector. */
export function isSafeCommentId(id: unknown): id is string {
  return typeof id === 'string' && SAFE_COMMENT_ID.test(id);
}

/**
 * Normalize margin notes from an imported `.openwrite.json` sidecar. Entries
 * without a usable id are dropped — such an id would later throw an uncaught
 * `SyntaxError` when interpolated into a `querySelector` call.
 */
export function sanitizeImportedComments(raw: unknown): DocumentComment[] {
  if (!Array.isArray(raw)) return [];

  const comments: DocumentComment[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const candidate = entry as Partial<DocumentComment>;
    if (!isSafeCommentId(candidate.id)) continue;

    comments.push({
      id: candidate.id,
      author: typeof candidate.author === 'string' ? candidate.author : '',
      text: typeof candidate.text === 'string' ? candidate.text : '',
      quote: typeof candidate.quote === 'string' ? candidate.quote : '',
      createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : '',
      resolved: candidate.resolved === true,
      ...(isSafeCommentId(candidate.parentId) ? { parentId: candidate.parentId } : {}),
      ...(typeof candidate.initials === 'string' ? { initials: candidate.initials } : {}),
    });
  }

  return dropOrphanReplies(comments);
}

/** Normalize bibliography source records from an imported `.openwrite.json` sidecar. */
export function sanitizeImportedSources(raw: unknown): DocumentSource[] {
  return normalizeSources(raw);
}

/**
 * Shape-level check for the document payload of an imported sidecar. The node
 * structure itself is validated against the editor schema by the caller, since
 * only the editor knows which node types it supports.
 */
export function isImportableSidecarDoc(doc: unknown): doc is { type: 'doc'; content?: unknown[] } {
  if (!doc || typeof doc !== 'object') return false;
  const candidate = doc as { type?: unknown; content?: unknown };
  if (candidate.type !== 'doc') return false;
  if (candidate.content === undefined) return true;
  return Array.isArray(candidate.content);
}
