/**
 * How the comparison renders one block — both sides of it.
 *
 * The document side walks its TipTap nodes, the file side walks the parsed
 * elements of the import. Both hand back the same subset: escaped text, the
 * inline marks and links with a checked address. No attribute of a file
 * survives, so a block that comes as a `position:fixed` overlay cannot cover
 * the editor, and an element without text (an image, a script) contributes
 * nothing.
 */
import type { TipTapNode } from '../types/document';
import { sanitizeHtmlUrl } from './htmlSanitizer';
import { escapeHtml } from './htmlText';

/** The marks a comparison shows, as the tags they stand for. */
const MARK_TAGS: Record<string, string> = {
  bold: 'strong',
  italic: 'em',
  underline: 'u',
  strike: 's',
  code: 'code',
};

/** Simple node to HTML conversion for comparison display. */
export function nodeToHtml(node: TipTapNode): string {
  if (node.type === 'text') {
    // The text of a stored document is escaped: the comparison renders it.
    const text = escapeHtml(node.text ?? '');
    return (node.marks ?? []).reduce(
      (html, mark) => (MARK_TAGS[mark.type] ? `<${MARK_TAGS[mark.type]}>${html}</${MARK_TAGS[mark.type]}>` : html),
      text,
    );
  }

  const tag = node.type === 'heading' ? `h${node.attrs?.level ?? 1}` : node.type === 'blockquote' ? 'blockquote' : 'p';
  const content = (node.content ?? []).map(nodeToHtml).join('');
  return `<${tag}>${content}</${tag}>`;
}

/** The elements a block of the comparison may carry inside; every other one is unwrapped to its text. */
const COMPARE_INLINE_TAGS = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'del',
  'ins',
  'code',
  'sub',
  'sup',
]);

/** One block of a file, built from its text and its inline elements only. */
export function compareBlockHtml(block: Element): string {
  const inner = (node: Node): string => {
    if (node.nodeType === 3) return escapeHtml(node.nodeValue ?? '');
    if (node.nodeType !== 1) return '';
    const element = node as Element;
    const tag = element.tagName.toLowerCase();
    const content = Array.from(element.childNodes).map(inner).join('');
    if (tag === 'br') return '<br>';
    if (tag === 'a') {
      const href = sanitizeHtmlUrl(element.getAttribute('href') ?? '');
      return href
        ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${content}</a>`
        : content;
    }
    return COMPARE_INLINE_TAGS.has(tag) ? `<${tag}>${content}</${tag}>` : content;
  };
  const tag = block.tagName.toLowerCase();
  return `<${tag}>${Array.from(block.childNodes).map(inner).join('')}</${tag}>`;
}
