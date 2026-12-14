/**
 * The comments of the .odt importer.
 *
 * The importer leaves `[[OW-ACS:id]]`/`[[OW-ACE:id]]` text markers where an
 * annotation opens and ends; this pass turns the paired markers into comment
 * marks around the text they annotate and collects the comments themselves.
 * An annotation whose end never arrives keeps nothing the editor would have
 * to anchor.
 */
import type { DocumentComment } from '../types/document';
import { decodeHtmlEntities } from './htmlSanitizer';
import { isSafeCommentId } from './importGuards';

export interface AppliedOdtComments {
  html: string;
  comments: DocumentComment[];
}

/** The annotation data the importer collects while walking the body. */
export interface CollectedOdtAnnotation {
  id: string;
  author: string;
  date: string;
  text: string;
}

const MARKER = /\[\[OW-(ACS|ACE):([^\]]+)\]\]/g;

/** The text of a rendered comment body or quote: tags into spaces, entities decoded. */
function commentText(html: string): string {
  return decodeHtmlEntities(
    html.replace(/<[^>]+>/g, ' ').replace(/\[\[OW-(ACS|ACE):[^\]]*\]\]/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/** The text between the open and the end marker of one comment, if both show. */
function quoteFor(html: string, id: string): string {
  const pattern = new RegExp(
    String.raw`\[\[OW-ACS:${id}\]\]([\s\S]*?)\[\[OW-ACE:${id}\]\]`,
  );
  return pattern.exec(html)?.[1] ?? '';
}

/**
 * Turn the paired annotation markers into comment marks and hand back the
 * comments their annotations describe. A marker pair without an annotation
 * or an annotation without a marker pair is dropped.
 */
export function applyOdtComments(
  html: string,
  annotations: CollectedOdtAnnotation[],
): AppliedOdtComments {
  const opens = new Set<string>();
  const closes = new Set<string>();
  for (const match of html.matchAll(MARKER)) {
    if (match[1] === 'ACS') opens.add(match[2] ?? '');
    else closes.add(match[2] ?? '');
  }

  const paired = [...opens].filter((id) => closes.has(id) && isSafeCommentId(id));
  const byId = new Map(
    annotations.filter((a) => isSafeCommentId(a.id)).map((a) => [a.id, a] as const),
  );

  const markedHtml = html
    .replace(/\[\[OW-ACS:([^\]]+)\]\]/g, (_whole, id: string) =>
      paired.includes(id) ? `<mark class="ow-comment-mark" data-comment-id="${id}">` : '',
    )
    .replace(/\[\[OW-ACE:([^\]]+)\]\]/g, (_whole, id: string) =>
      paired.includes(id) ? '</mark>' : '');

  const comments: DocumentComment[] = paired.flatMap((id) => {
    const annotation = byId.get(id);
    if (!annotation) return [];
    const quote = commentText(quoteFor(html, id));
    return [
      {
        id,
        author: annotation.author,
        text: commentText(annotation.text),
        quote,
        createdAt: annotation.date || new Date().toISOString(),
        resolved: false,
      },
    ];
  });

  return { html: markedHtml, comments };
}
