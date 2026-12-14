/**
 * The threading of the margin notes: replies answer a parent, a thread is
 * resolved as one and a reply whose parent is gone is a leftover the document
 * does not keep.
 *
 * ODF carries no threading (the annotations of an `.odt` stay flat), so the
 * thread shape lives in the editor model, the `.docx` path and the sidecar —
 * not in the OpenDocument file, where a reply rides at its parent's range as
 * an annotation of its own.
 */
import type { DocumentComment } from '../types/document';

/**
 * Drop the replies whose parent no longer exists.
 *
 * Runs wherever comments enter the model — the `.docx` import, the sidecar
 * import and the library — so a thread never dangles: a reply the reader
 * could never place would sit in the rail on its own.
 */
export function dropOrphanReplies(comments: DocumentComment[]): DocumentComment[] {
  let kept = comments;
  // One pass drops replies whose parent no longer stands; repeat until no
  // reply loses its parent — a dropped reply can itself be a parent, so
  // one pass is not enough for chains out of foreign files.
  for (;;) {
    const ids = new Set(kept.map((comment) => comment.id));
    const next = kept.filter((c) => !c.parentId || ids.has(c.parentId));
    if (next.length === kept.length) return next;
    kept = next;
  }
}

/**
 * The replies of one thread: every comment that answers the parent directly
 * or through another reply. Threads are two levels deep, but the walk keeps
 * working when a file brings a deeper chain.
 */
export function threadMembers(comments: DocumentComment[], rootId: string): Set<string> {
  const byParent = new Map<string, string[]>();
  for (const comment of comments) {
    if (!comment.parentId) continue;
    const list = byParent.get(comment.parentId) ?? [];
    list.push(comment.id);
    byParent.set(comment.parentId, list);
  }
  const members = new Set<string>([rootId]);
  const queue = [rootId];
  while (queue.length > 0) {
    const current = queue.pop()!;
    for (const child of byParent.get(current) ?? []) {
      if (!members.has(child)) {
        members.add(child);
        queue.push(child);
        if (members.size >= comments.length + 1) return members;
      }
    }
  }
  return members;
}

/**
 * Resolve or reopen a thread as one: the parent and every reply of it take
 * the state together, the way Word resolves a conversation.
 */
export function setThreadResolved(
  comments: DocumentComment[],
  rootId: string,
  resolved: boolean,
): DocumentComment[] {
  const members = threadMembers(comments, rootId);
  return comments.map((comment) =>
    members.has(comment.id) ? { ...comment, resolved } : comment,
  );
}

/**
 * Whether any comment of the thread stands open — the state the thread badge
 * and the filters show.
 */
export function isThreadOpen(comments: DocumentComment[], rootId: string): boolean {
  const members = threadMembers(comments, rootId);
  return comments.some((comment) => members.has(comment.id) && !comment.resolved);
}
