/**
 * Top-level paragraph blocks of an HTML fragment.
 *
 * Only paragraphs outside lists and table cells are returned; those belong to
 * mammoth and keep its markup.
 */

const BLOCK_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
/** Tags whose paragraphs belong to a list or a table and are left alone. */
const NESTED_BLOCK_PARENTS = new Set(['li', 'td', 'th']);

export interface HtmlBlock {
  openTag: string;
  inner: string;
  closeTag: string;
  text: string;
  /** The tags the block sits inside — a paragraph of a quote sits in one. */
  parents: string[];
}

/** Find the top-level paragraph blocks of an HTML fragment. */
export function findHtmlBlocks(html: string): Array<{ start: number; end: number; block: HtmlBlock }> {
  const blocks: Array<{ start: number; end: number; block: HtmlBlock }> = [];
  const tagPattern = /<(\/?)([a-zA-Z0-9]+)([^>]*?)(\/?)>/g;
  const stack: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = tagPattern.exec(html)) !== null) {
    const [full, closing, rawName, , selfClose] = match;
    const name = rawName.toLowerCase();
    if (closing) {
      const index = stack.lastIndexOf(name);
      if (index >= 0) stack.length = index;
      continue;
    }
    if (selfClose || name === 'br' || name === 'img' || name === 'hr') continue;

    const parentIsNested = stack.some((tag) => NESTED_BLOCK_PARENTS.has(tag));
    if (BLOCK_TAGS.has(name) && !parentIsNested) {
      const closePattern = new RegExp(`</${name}\\s*>`, 'i');
      const rest = html.slice(tagPattern.lastIndex);
      const closeMatch = closePattern.exec(rest);
      if (closeMatch) {
        const innerStart = tagPattern.lastIndex;
        const innerEnd = innerStart + closeMatch.index;
        const closeEnd = innerEnd + closeMatch[0].length;
        const inner = html.slice(innerStart, innerEnd);
        blocks.push({
          start: match.index,
          end: closeEnd,
          block: {
            openTag: full,
            inner,
            closeTag: closeMatch[0],
            text: inner.replace(/<[^>]+>/g, ''),
            parents: [...stack],
          },
        });
      }
    }
    stack.push(name);
  }

  return blocks;
}
