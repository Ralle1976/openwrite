/**
 * The page-break marker contract.
 *
 * One block-level element represents a manual page break: the editor node, the
 * HTML export and the importers all agree on this shape, and the paginator
 * recognises it to start a new page. Keeping the strings in one module stops
 * the editor, the codecs and the stylesheet from drifting apart.
 */
export const PAGE_BREAK_CLASS = 'ow-page-break';
export const PAGE_BREAK_ATTRIBUTE = 'data-page-break';

/** Serialized form of a manual page break. */
export const PAGE_BREAK_HTML = `<div class="${PAGE_BREAK_CLASS}" ${PAGE_BREAK_ATTRIBUTE}="true"></div>`;

const CLASS_ATTR_RE = /class\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
const DATA_ATTR_RE = /\bdata-page-break\s*=\s*(?:"true"|'true'|true)(?=[\s/>])/i;
const STYLE_ATTR_RE = /style\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
const PAGE_BREAK_CSS_RE = /(?:page-break|break)-(?:after|before)\s*:\s*(?:always|page)\b/i;

/** Read an attribute value from the opening tag of an element. */
function attributeValue(openTag: string, pattern: RegExp): string {
  const match = pattern.exec(openTag);
  return match ? (match[1] ?? match[2] ?? '') : '';
}

/**
 * Whether an opening tag carries the page-break marker.
 *
 * A class, the data attribute or the CSS declaration Word and LibreOffice write
 * for a page break each identify the element; nothing else does.
 */
export function hasPageBreakMarker(openTag: string): boolean {
  const classNames = attributeValue(openTag, CLASS_ATTR_RE).split(/\s+/);
  if (classNames.includes(PAGE_BREAK_CLASS)) return true;
  if (DATA_ATTR_RE.test(openTag)) return true;
  return PAGE_BREAK_CSS_RE.test(attributeValue(openTag, STYLE_ATTR_RE));
}

/** Whether a DOM element is a page-break marker (editor parsing and import). */
export function isPageBreakElement(element: Element): boolean {
  if (element.tagName.toLowerCase() !== 'div') return false;
  if (element.classList.contains(PAGE_BREAK_CLASS)) return true;
  if (element.getAttribute(PAGE_BREAK_ATTRIBUTE) === 'true') return true;
  return PAGE_BREAK_CSS_RE.test(element.getAttribute('style') ?? '');
}

/** Whether an HTML block consists of nothing but a page-break marker. */
export function isPageBreakBlock(html: string): boolean {
  const trimmed = html.trim();
  const openTag = /^<div\b[^>]*>/i.exec(trimmed)?.[0];
  if (!openTag || !/<\/div>$/i.test(trimmed)) return false;
  if (!hasPageBreakMarker(openTag)) return false;
  const inner = trimmed.slice(openTag.length).replace(/<\/div>\s*$/i, '').trim();
  return inner === '';
}
