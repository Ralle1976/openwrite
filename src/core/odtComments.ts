/**
 * The comments of the .odt exporter.
 *
 * A comment is an `office:annotation` whose name pairs it with its
 * `office:annotation-end`: the comment body rides inside the first mark, the
 * end names the same comment. The resolved state has no place in
 * OpenDocument; a reply travels as its own annotation, riding at the range
 * its parent marks.
 */
import type { DocumentComment, TipTapNode } from '../types/document';
import { encodeOdfText, escapeXml } from './odtXml';

/** The annotation markers a text node carries, built once for the document. */
export type OdtCommentRenderer = (
  node: TipTapNode,
) => { before: string; after: string } | undefined;

/** The ids of the comment marks a node carries, as the file names them. */
function commentMarkIds(node: TipTapNode): string[] {
  if (!Array.isArray(node.marks)) return [];
  const ids: string[] = [];
  for (const mark of node.marks) {
    if (mark.type !== 'comment') continue;
    const id = String(mark.attrs?.commentId ?? '');
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** The one annotation pair of a comment: body in the first, end at the last. */
function annotationXml(name: string, comment: DocumentComment): string {
  const creator = escapeXml(comment.author.trim() || 'OpenWrite');
  const date = new Date(comment.createdAt);
  const dateXml =
    comment.createdAt && !Number.isNaN(date.getTime())
      ? `<dc:date>${escapeXml(date.toISOString())}</dc:date>`
      : '';
  return (
    `<office:annotation office:name="${escapeXml(name)}">` +
    `<dc:creator>${creator}</dc:creator>` +
    dateXml +
    `<text:p text:style-name="Text_20_body">${encodeOdfText(comment.text)}</text:p>` +
    '</office:annotation>'
  );
}

/**
 * The comments of the document as the annotation pairs the body carries.
 *
 * The walk of the document decides where a comment opens and where it ends:
 * the first text the comment marks opens it, the last one closes it, no
 * matter how many paragraphs the range spans.
 */
export function createOdtCommentRenderer(
  comments: DocumentComment[],
  doc: TipTapNode,
): OdtCommentRenderer | undefined {
  if (comments.length === 0) return undefined;

  const nameOf = new Map(comments.map((comment, index) => [comment.id, `owc-${index}`] as const));
  const byId = new Map(comments.map((comment) => [comment.id, comment] as const));
  const opensByNode = new WeakMap<TipTapNode, string[]>();
  const closesByNode = new WeakMap<TipTapNode, string[]>();

  const carriers = new Map<string, TipTapNode[]>();
  const walk = (node: TipTapNode): void => {
    if (node.type === 'text') {
      for (const id of commentMarkIds(node)) {
        const list = carriers.get(id) ?? [];
        list.push(node);
        carriers.set(id, list);
      }
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) walk(child);
    }
  };
  walk(doc);

  // A reply carries no marks of its own: it rides at the range its parent
  // marks, so the answer reaches the .odt file instead of being dropped.
  for (const comment of comments) {
    if (!comment.parentId || carriers.has(comment.id)) continue;
    const parentNodes = carriers.get(comment.parentId);
    if (!parentNodes?.length) continue;
    carriers.set(comment.id, parentNodes);
  }

  // A node carrying several comments opens and closes each of its own, so
  // the ids join the node's lists one by one instead of overwriting them.
  for (const [id, nodes] of carriers) {
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (!first) continue;
    const openIds = opensByNode.get(first) ?? [];
    openIds.push(id);
    opensByNode.set(first, openIds);
    const closeIds = closesByNode.get(last) ?? [];
    closeIds.push(id);
    closesByNode.set(last, closeIds);
  }

  return (node) => {
    const opens = opensByNode.get(node);
    const closes = closesByNode.get(node);
    if (!opens && !closes) return undefined;
    let before = '';
    for (const id of opens ?? []) {
      const comment = byId.get(id);
      if (comment) before += annotationXml(nameOf.get(id) ?? id, comment);
    }
    let after = '';
    for (const id of closes ?? []) {
      after += `<office:annotation-end office:name="${escapeXml(nameOf.get(id) ?? id)}"/>`;
    }
    return (before || after) ? { before, after } : undefined;
  };
}
