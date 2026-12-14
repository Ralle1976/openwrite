/**
 * The comments of the .docx exporter.
 *
 * A comment is anchored by the marks of the body: the first run a comment
 * marks opens its range, the last one closes it. The comments travel in their
 * own part of the package; replies and the resolved state ride in the
 * commentsExtended part the way Word writes them.
 */
import JSZip from 'jszip';
import { Paragraph, TextRun, commentIdToParaId, type ICommentOptions } from 'docx';
import type { DocumentComment, TipTapNode } from '../types/document';

/**
 * The anchors of the body runs: comment id → the numeric id of the file, and
 * the text nodes the walk picked to open and close each range.
 */
export interface DocxCommentContext {
  numericId: Map<string, number>;
  /** The runs that open each comment's range, in the order they show. */
  opensByNode: WeakMap<TipTapNode, number[]>;
  /** The runs that close each comment's range. */
  closesByNode: WeakMap<TipTapNode, number[]>;
}

/** What the packaging pass needs to write the resolved state. */
export interface DocxCommentsExport {
  options: ICommentOptions[];
  context: DocxCommentContext;
  allIds: number[];
  resolvedIds: number[];
  /** The parent of every reply, as the numeric ids of the file name them. */
  parentIds: Map<number, number>;
}

/** The initials Word shows for the author: the first letters of the name. */
export function commentInitials(author: string): string {
  const initials = author
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase()
    .slice(0, 3);
  return initials || '?';
}

/**
 * The comments of the document as the comment part of the file, plus the
 * anchors the body runs carry. A reply names its parent, so the library
 * writes the threading part for it.
 */
export function buildDocxCommentsExport(
  comments: DocumentComment[],
  doc?: TipTapNode,
): DocxCommentsExport | null {
  if (comments.length === 0) return null;
  const numericId = new Map(comments.map((comment, index) => [comment.id, index] as const));
  const context: DocxCommentContext = {
    numericId,
    opensByNode: new WeakMap(),
    closesByNode: new WeakMap(),
  };
  if (doc) mapDocxCommentAnchors(doc, numericId, context.opensByNode, context.closesByNode);
  const children: ICommentOptions[] = comments.map((comment, index) => {
    const date = new Date(comment.createdAt);
    const parentId = comment.parentId ? numericId.get(comment.parentId) : undefined;
    return {
      id: index,
      author: comment.author.trim() || 'OpenWrite',
      initials: comment.initials?.trim() || commentInitials(comment.author),
      ...(comment.createdAt && !Number.isNaN(date.getTime()) ? { date } : {}),
      ...(parentId !== undefined ? { parentId } : {}),
      children: [new Paragraph({ children: [new TextRun(comment.text)] })],
    };
  });
  return {
    options: children,
    context,
    allIds: [...numericId.values()],
    resolvedIds: comments
      .filter((comment) => comment.resolved)
      .map((comment) => numericId.get(comment.id))
      .filter((id): id is number => id !== undefined),
    parentIds: (() => {
      const parents = new Map<number, number>();
      for (const comment of comments) {
        if (!comment.parentId) continue;
        const own = numericId.get(comment.id);
        const parent = numericId.get(comment.parentId);
        if (own !== undefined && parent !== undefined) parents.set(own, parent);
      }
      return parents;
    })(),
  };
}

/**
 * The first text a comment marks opens its range, the last one closes it, no
 * matter how many paragraphs the range spans; the walk of the document finds
 * both. A node carrying several comments opens and closes each of its own,
 * so the ids join the node's lists one by one instead of overwriting them.
 */
export function mapDocxCommentAnchors(
  doc: TipTapNode,
  numericId: Map<string, number>,
  opensByNode: WeakMap<TipTapNode, number[]>,
  closesByNode: WeakMap<TipTapNode, number[]>,
): void {
  const carriers = new Map<number, TipTapNode[]>();
  const walk = (node: TipTapNode): void => {
    if (node.type === 'text' && Array.isArray(node.marks)) {
      for (const mark of node.marks) {
        if (mark.type !== 'comment') continue;
        const numeric = numericId.get(String(mark.attrs?.commentId ?? ''));
        if (numeric === undefined) continue;
        const list = carriers.get(numeric) ?? [];
        if (!list.includes(node)) list.push(node);
        carriers.set(numeric, list);
      }
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) walk(child);
    }
  };
  walk(doc);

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
}

/**
 * Write the threading and the resolved state of the comments into the
 * commentsExtended part.
 *
 * The library writes the part without the pieces it does not know, so the
 * pass rewrites every entry it exported — a reply names its parent, a done
 * comment carries the flag — and creates the part when the file has none,
 * registering it in the content types and the relationships.
 */
export async function stampDocxCommentResolutions(
  bytes: Uint8Array,
  exportComments: DocxCommentsExport | null,
): Promise<Uint8Array> {
  if (
    !exportComments ||
    (exportComments.resolvedIds.length === 0 && exportComments.parentIds.size === 0)
  ) {
    return bytes;
  }
  const zip = await JSZip.loadAsync(bytes);
  const existing = zip.file('word/commentsExtended.xml');

  /** The threading entry of one comment: its parent, its resolved state. */
  const entryXml = (id: number): string => {
    const parent = exportComments.parentIds.get(id);
    const parentAttr =
      parent !== undefined ? ` w15:paraIdParent="${commentIdToParaId(parent)}"` : '';
    const done = exportComments.resolvedIds.includes(id) ? ' w15:done="true"' : '';
    return `<w15:commentEx w15:paraId="${commentIdToParaId(id)}"${parentAttr}${done}/>`;
  };

  if (existing) {
    let xml = await existing.async('string');
    for (const id of exportComments.allIds) {
      const paraId = commentIdToParaId(id);
      const entryPattern = new RegExp(`<w15:commentEx [^>]*w15:paraId="${paraId}"[^>]*/>`);
      xml = entryPattern.test(xml)
        ? xml.replace(entryPattern, entryXml(id))
        : xml.replace('</w15:commentsEx>', `${entryXml(id)}</w15:commentsEx>`);
    }
    zip.file('word/commentsExtended.xml', xml);
  } else {
    const entries = exportComments.allIds.map((id) => entryXml(id)).join('');
    zip.file(
      'word/commentsExtended.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w15:commentsEx xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"' +
        ' xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" mc:Ignorable="w15">' +
        entries +
        '</w15:commentsEx>',
    );

    const relsFile = zip.file('word/_rels/document.xml.rels');
    if (relsFile) {
      const relsXml = await relsFile.async('string');
      zip.file(
        'word/_rels/document.xml.rels',
        relsXml.replace(
          '</Relationships>',
          '<Relationship Id="rIdOwCommentsEx" Type="http://schemas.microsoft.com/office/2011/relationships/commentsExtended" Target="commentsExtended.xml"/></Relationships>',
        ),
      );
    }

    const typesFile = zip.file('[Content_Types].xml');
    if (typesFile) {
      const typesXml = await typesFile.async('string');
      zip.file(
        '[Content_Types].xml',
        typesXml.replace(
          '</Types>',
          '<Override PartName="/word/commentsExtended.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml"/></Types>',
        ),
      );
    }
  }

  const out = await zip.generateAsync({ type: 'uint8array' });
  return out;
}
