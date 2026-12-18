/**
 * The automatic Table of Contents block of a PDF page.
 *
 * Draws the rows with leader dots and collects the clickable GoTo regions
 * the annotations pass turns into internal links.
 */
import { fontResourceKey, measureText, type PdfFontStyle } from '../fonts';
import type { LaidBlock } from '../layout';
import { hexToPdfColor } from '../writer';
import { type DrawContext } from '../draw';
import { BAND_STYLE } from './bands';

/** Draw an automatic Table of Contents block with leader dots and clickable GoTo regions. */
export function drawTocBlock(
  context: DrawContext,
  toc: Extract<LaidBlock, { kind: 'toc' }>,
  top: number,
  areaLeft?: number,
  areaWidth?: number,
): void {
  const { geometry, stream } = context;
  const accent = hexToPdfColor('#1F5E4B');
  const titleColor = hexToPdfColor('#1C1917');
  const rowColor = hexToPdfColor('#1E293B');
  const mutedColor = hexToPdfColor('#64748B');

  const left = areaLeft ?? geometry.marginLeft;
  const blockWidth = areaWidth ?? geometry.contentWidth;
  const right = left + blockWidth;
  const titleStyle: PdfFontStyle = { family: 'sans', bold: true, italic: false };
  stream.drawText(left, top + 14, toc.title, fontResourceKey(titleStyle), 13, titleColor);
  stream.strokeLine(left, top + 20, right, top + 20, accent, 1);

  let rowTop = top + toc.leadHeight;
  for (const row of toc.rows) {
    const indent = (row.level - 1) * 14;
    const rowX = left + indent;
    const size = row.level === 1 ? 10.5 : row.level === 2 ? 10 : 9.5;
    const style: PdfFontStyle = { family: 'sans', bold: row.level === 1, italic: false };
    const fontKey = fontResourceKey(style);
    const baseline = rowTop + row.height - size * 0.35;

    const pageLabel = row.pageNumber > 0 ? String(row.pageNumber) : '';
    const pageWidth = pageLabel
      ? measureText(pageLabel, { family: 'sans', bold: true, italic: false }, size)
      : 0;
    const maxTitleWidth = Math.max(40, blockWidth - indent - pageWidth - 18);

    let label = row.title;
    if (measureText(label, style, size) > maxTitleWidth) {
      while (label.length > 1 && measureText(`${label}...`, style, size) > maxTitleWidth) {
        label = label.slice(0, -1);
      }
      label = `${label.trimEnd()}...`;
    }

    stream.drawText(rowX, baseline, label, fontKey, size, row.level === 1 ? titleColor : rowColor);
    if (pageLabel) {
      const labelWidth = measureText(label, style, size);
      const leaderStart = rowX + labelWidth + 6;
      const pageX = right - pageWidth;
      const leaderEnd = pageX - 6;
      if (leaderEnd - leaderStart > 10) {
        const dotWidth = Math.max(2, measureText('. ', BAND_STYLE, size));
        const dotCount = Math.floor((leaderEnd - leaderStart) / dotWidth);
        if (dotCount > 0) {
          stream.drawText(leaderStart, baseline, '. '.repeat(dotCount), 'H', size, mutedColor);
        }
      }
      stream.drawText(pageX, baseline, pageLabel, 'HB', size, titleColor);
    }

    if (row.targetPage !== undefined && context.internalLinks) {
      context.internalLinks.push({
        targetPage: row.targetPage,
        targetLeft: row.targetLeft ?? geometry.marginLeft,
        targetTop: row.targetTop ?? geometry.height - geometry.marginTop,
        x1: left,
        x2: right,
        top: rowTop,
        bottom: rowTop + row.height,
      });
    }

    rowTop += row.height;
  }
}
