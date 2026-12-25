/**
 * Comments out of the Word file (import side).
 *
 * The converter drops the empty runs the comment ranges ride on, so the
 * ranges become text markers before the file is read and the markers become
 * the marks of the editor afterwards; the comments come from `comments.xml`
 * and the threading and the resolved state from `commentsExtended.xml` the
 * way Word writes them.
 */
import { loadArchiveByClaims } from './zipGuards';
import { decodeHtmlEntities } from './htmlSanitizer';
import { dropOrphanReplies } from './commentThreads';
import type { DocumentComment } from '../types/document';

export interface AppliedDocxComments {
  html: string;
  comments: DocumentComment[];
}

/** The text markers the ranges ride on, stripped when the comments are gone. */
const RANGE_MARKER = /\[\[OW-C[SE]:[^\]]+\]\]/g;

/** Escape a value for an attribute the marks carry. */
function markAttributeValue(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

/** The range tags become text markers before the converter reads the file. */
export async function applyDocxCommentMarkers(
  arrayBuffer: ArrayBuffer,
): Promise<ArrayBuffer | null> {
  const zip = await loadArchiveByClaims(arrayBuffer);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return null;
  const documentXml = await documentFile.async('string');
  if (!documentXml.includes('<w:commentRange')) return null;

  const markedXml = documentXml
    .replace(/<w:commentRangeStart\b[^>]*\/>/g, (tag) => {
      const id = /w:id="([^"]+)"/.exec(tag)?.[1];
      return id ? `<w:t xml:space="preserve">[[OW-CS:${id}]]</w:t>` : tag;
    })
    .replace(/<w:commentRangeEnd\b[^>]*\/>/g, (tag) => {
      const id = /w:id="([^"]+)"/.exec(tag)?.[1];
      return id ? `<w:t xml:space="preserve">[[OW-CE:${id}]]</w:t>` : tag;
    })
    .replace(/<w:commentReference\b[^>]*\/>/g, '');

  zip.file('word/document.xml', markedXml);
  const out = await zip.generateAsync({ type: 'uint8array' });
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}

/** The text of one comment block: the words of its paragraphs, without tags. */
function commentBlockText(blockXml: string): string {
  const paragraphs = blockXml.split(/<w:p\b/).slice(1);
  const lines = paragraphs.map((paragraph) =>
    [...paragraph.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
      .map((match) => decodeHtmlEntities(match[1] ?? ''))
      .join(''),
  );
  return lines.filter(Boolean).join(' ');
}

/** The id of the paragraph Word named inside the comment block, if any. */
function commentBlockParaId(blockXml: string): string | undefined {
  return /w14:paraId="([0-9A-Fa-f]+)"/.exec(blockXml)?.[1];
}

/** The comments of the file: their part, their threading, and their marks. */
export async function applyDocxComments(
  html: string,
  arrayBuffer: ArrayBuffer,
): Promise<AppliedDocxComments> {
  const zip = await loadArchiveByClaims(arrayBuffer);
  const commentsFile = zip.file('word/comments.xml');

  if (!commentsFile) {
    return { html: html.replace(RANGE_MARKER, ''), comments: [] };
  }

  // The comments: their author, their date, their initials and their text
  // come from their part; the paragraph id names them to the threading part.
  const commentsXml = await commentsFile.async('string');
  interface RawComment {
    id: string;
    author: string;
    date: string;
    initials: string;
    text: string;
    paraId?: string;
  }
  const raw: RawComment[] = [];
  for (const match of commentsXml.matchAll(/<w:comment\b([^>]*)>([\s\S]*?)<\/w:comment>/g)) {
    const attrs = match[1] ?? '';
    raw.push({
      id: /w:id="([^"]+)"/.exec(attrs)?.[1] ?? '',
      author: decodeHtmlEntities(/w:author="([^"]*)"/.exec(attrs)?.[1] ?? ''),
      date: /w:date="([^"]*)"/.exec(attrs)?.[1] ?? '',
      initials: decodeHtmlEntities(/w:initials="([^"]*)"/.exec(attrs)?.[1] ?? ''),
      text: commentBlockText(match[2] ?? ''),
      paraId: commentBlockParaId(match[2] ?? ''),
    });
  }

  // The threading and the resolved state: which comment a reply answers and
  // which one is done, from the part Word writes them into.
  const paraIdToParent = new Map<string, string>();
  const paraIdDone = new Set<string>();
  const extendedFile = zip.file('word/commentsExtended.xml');
  if (extendedFile) {
    const extendedXml = await extendedFile.async('string');
    for (const match of extendedXml.matchAll(/<w15:commentEx\b([^>]*)\/>/g)) {
      const attrs = match[1] ?? '';
      const paraId = /w15:paraId="([0-9A-Fa-f]+)"/.exec(attrs)?.[1];
      if (!paraId) continue;
      const parent = /w15:paraIdParent="([0-9A-Fa-f]+)"/.exec(attrs)?.[1];
      if (parent) paraIdToParent.set(paraId, parent);
      if (/^(1|true)$/.test(/w15:done="([^"]*)"/.exec(attrs)?.[1] ?? '')) paraIdDone.add(paraId);
    }
  }

  const idByParaId = new Map(
    raw.filter((c) => c.paraId).map((c) => [c.paraId!, c.id] as const),
  );

  const comments: DocumentComment[] = raw
    .filter((c) => c.id !== '' && c.text !== '')
    .map((c) => {
      const parentParaId = c.paraId ? paraIdToParent.get(c.paraId) : undefined;
      const parentId = parentParaId ? idByParaId.get(parentParaId) : undefined;
      return {
        id: c.id,
        author: c.author,
        text: c.text,
        quote: '',
        createdAt: c.date || new Date().toISOString(),
        resolved: c.paraId ? paraIdDone.has(c.paraId) : false,
        ...(parentId ? { parentId } : {}),
        ...(c.initials ? { initials: c.initials } : {}),
      };
    });

  // The text a range spans is the quote its comment names: from the range's
  // own start marker to its own end marker, with the markers of the comments
  // nested inside stripped out; the markers become the marks of the editor.
  const patternId = (id: string): string => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const quoteText = (span: string): string =>
    decodeHtmlEntities(
      span.replace(/<[^>]+>/g, ' ').replace(/\[\[OW-C[SE]:[^\]]*\]\]/g, ' '),
    )
      .replace(/\s+/g, ' ')
      .trim();

  for (const comment of comments) {
    const pattern = new RegExp(
      String.raw`\[\[OW-CS:${patternId(comment.id)}\]\]([\s\S]*?)\[\[OW-CE:${patternId(comment.id)}\]\]`,
    );
    const match = pattern.exec(html);
    if (match?.[1]) comment.quote = quoteText(match[1]);
  }

  // Only the ids that carry a comment become marks: a marker of Word that
  // names no comment (or names one without text) would otherwise leave a
  // highlight the reader can never open.
  const knownIds = new Set(comments.map((comment) => comment.id));
  const markedHtml = html
    .replace(/\[\[OW-CS:([^\]]+)\]\]/g, (_tag, id: string) =>
      knownIds.has(id)
        ? `<mark class="ow-comment-mark" data-comment-id="${markAttributeValue(id)}">`
        : '',
    )
    .replace(/\[\[OW-CE:([^\]]+)\]\]/g, (_tag, id: string) =>
      knownIds.has(id) ? '</mark>' : '',
    )
    .replace(RANGE_MARKER, '');

  return { html: markedHtml, comments: dropOrphanReplies(comments) };
}
