/**
 * Writes the manual page breaks of a Word document into the HTML mammoth produced.
 *
 * mammoth maps structure but drops page breaks, so this overlay reads them from
 * `word/document.xml` and places the marker in front of the block whose text
 * follows the break. A break that cannot be matched to a block is dropped
 * instead of being placed by guesswork.
 */
import type { DocxParagraphTypography } from './docxTypography';
import { findHtmlBlocks } from './htmlBlocks';
import { decodeHtmlEntities } from './htmlSanitizer';
import { PAGE_BREAK_HTML } from './pageBreakMarker';
import { normalizeText } from './typographyOverlay';

export function applyDocxPageBreaks(
  html: string,
  paragraphs: DocxParagraphTypography[],
): string {
  if (!paragraphs.some((paragraph) => paragraph.pageBreakBefore || paragraph.pageBreakAfter)) {
    return html;
  }

  const blocks = findHtmlBlocks(html);
  if (blocks.length === 0) return html;

  let result = '';
  let position = 0;
  let paragraphIndex = 0;
  let pendingBreak = false;

  for (const entry of blocks) {
    const blockText = normalizeText(decodeHtmlEntities(entry.block.text));
    let matchedIndex = -1;
    for (let index = paragraphIndex; index < paragraphs.length; index += 1) {
      if (normalizeText(paragraphs[index].text) === blockText) {
        matchedIndex = index;
        break;
      }
    }
    if (matchedIndex < 0) continue;

    // Break-only paragraphs between the last matched block and this one are the
    // boundary that this block starts on.
    for (let index = paragraphIndex; index < matchedIndex; index += 1) {
      const skipped = paragraphs[index];
      if (skipped.pageBreakBefore || skipped.pageBreakAfter) pendingBreak = true;
    }

    const matched = paragraphs[matchedIndex];
    if (matched.pageBreakBefore) pendingBreak = true;

    result += html.slice(position, entry.start);
    if (pendingBreak) result += PAGE_BREAK_HTML;
    result += html.slice(entry.start, entry.end);
    position = entry.end;

    pendingBreak = matched.pageBreakAfter;
    paragraphIndex = matchedIndex + 1;
  }

  result += html.slice(position);
  return result;
}
