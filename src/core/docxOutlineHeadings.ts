/**
 * The headings Word keeps in its document map that mammoth cannot see.
 *
 * A paragraph can carry its outline level directly in its own `w:pPr`
 * (`w:outlineLvl`) instead of following a style that carries one. mammoth
 * maps styles, not direct formatting, so such a paragraph imports as a
 * plain paragraph even though Word shows it in the document map. The reader
 * of the typography carries the level beside the text, so the promotion
 * walks the same blocks the typography overlay walks and matches them the
 * same way — by text, forward — and a block mammoth left a plain `p` is
 * re-tagged to the heading its level names. A heading the style made keeps
 * its level only while the paragraph carries no direct level of its own:
 * Word lets the direct `w:outlineLvl` win over the level of the style.
 */
import { findHtmlBlocks } from './htmlBlocks';
import { decodeHtmlEntities } from './htmlSanitizer';
import { normalizeText } from './typographyOverlay';
import type { DocxParagraphTypography } from './docxTypography';

/** The heading a paragraph becomes, null when it stays a paragraph. */
function headingLevelOf(paragraph: DocxParagraphTypography): number | null {
  const level = paragraph.outlineLevel;
  if (level === null || level < 0 || level > 5) return null;
  return level + 1;
}

/**
 * Make the paragraphs that carry a direct outline level the headings they
 * are in Word. A top-level block mammoth left a plain `p` is re-tagged to
 * the heading its level names; a heading the style made keeps its level
 * unless the paragraph carries a direct level of its own, which wins the
 * way direct formatting does. A quote keeps its quote, and a paragraph
 * without text cannot carry a heading.
 */
export function applyDocxOutlineHeadings(
  html: string,
  paragraphs: DocxParagraphTypography[],
): string {
  if (paragraphs.length === 0) return html;

  const blocks = findHtmlBlocks(html);
  if (blocks.length === 0) return html;

  let result = '';
  let position = 0;
  let paragraphIndex = 0;

  for (const entry of blocks) {
    const blockText = normalizeText(decodeHtmlEntities(entry.block.text));
    let matched: DocxParagraphTypography | null = null;
    for (let index = paragraphIndex; index < paragraphs.length; index += 1) {
      if (normalizeText(paragraphs[index].text) === blockText) {
        matched = paragraphs[index];
        paragraphIndex = index + 1;
        break;
      }
    }
    if (!matched) continue;

    const level = headingLevelOf(matched);
    if (level === null) continue;
    if (normalizeText(matched.text) === '') continue;
    if (entry.block.parents.length > 0) continue;

    const isPlainParagraph = /^<p[\s>]/i.test(entry.block.openTag);
    const headingTag = /^<h([1-6])[\s>]/i.exec(entry.block.openTag);
    // The style already says the level the paragraph carries directly.
    if (!isPlainParagraph && (!headingTag || Number.parseInt(headingTag[1], 10) === level)) {
      continue;
    }

    result += html.slice(position, entry.start);
    const openTag = isPlainParagraph
      ? entry.block.openTag.replace(/^<p/i, `<h${level}`)
      : entry.block.openTag.replace(/^<h[1-6]/i, `<h${level}`);
    const closeTag = isPlainParagraph
      ? entry.block.closeTag.replace(/^<\/p>/i, `</h${level}>`)
      : entry.block.closeTag.replace(/^<\/h[1-6]>/i, `</h${level}>`);
    result += `${openTag}${entry.block.inner}${closeTag}`;
    position = entry.end;
  }

  result += html.slice(position);
  return result;
}
