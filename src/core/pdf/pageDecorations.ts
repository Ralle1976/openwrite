/**
 * Page-level PDF decorations for Page Layout Pro:
 * page tint fill, page border, diagonal watermark, and column dividers.
 */
import { fontResourceKey, measureText, type PdfFontStyle } from './fonts';
import type { PdfPageGeometry } from './pagination';
import { ContentStream, hexToPdfColor } from './writer';

function borderDash(style: string): number[] | undefined {
  if (style === 'dashed') return [6, 4];
  if (style === 'dotted') return [2, 2];
  return undefined;
}

/** Draw background tint, page border, watermark, and multi-column dividers behind page content. */
export function drawPageDecorations(stream: ContentStream, geometry: PdfPageGeometry): void {
  const { pageBorder, watermark } = geometry;

  if (pageBorder?.tint) {
    stream.fillRect(0, 0, geometry.width, geometry.height, hexToPdfColor(pageBorder.tint));
  }

  if (pageBorder) {
    const inset = 20;
    const width = Math.max(0.5, pageBorder.widthPt || 1);
    const color = hexToPdfColor(pageBorder.color || '#1F5E4B');
    const dash = borderDash(pageBorder.style);
    stream.strokeRect(
      inset,
      inset,
      Math.max(20, geometry.width - inset * 2),
      Math.max(20, geometry.height - inset * 2),
      color,
      width,
      dash,
    );
  }

  if (watermark?.text.trim()) {
    const font: PdfFontStyle = { family: 'sans', bold: true, italic: false };
    const text = watermark.text.trim();
    const maxSpan = Math.min(geometry.width, geometry.height) * 0.75;
    let size = 54;
    let textWidth = measureText(text, font, size);
    if (textWidth > maxSpan && textWidth > 0) {
      size = Math.max(18, Math.floor((size * maxSpan) / textWidth));
      textWidth = measureText(text, font, size);
    }
    stream.drawRotatedText(
      geometry.width / 2,
      geometry.height / 2,
      watermark.angle ?? -45,
      text,
      fontResourceKey(font),
      size,
      hexToPdfColor(watermark.color || '#94A3B8'),
      watermark.opacity ?? 0.14,
      textWidth,
    );
  }

  const colCount = geometry.columnCount ?? 1;
  if (colCount > 1 && geometry.columnDivider) {
    const colWidth = geometry.columnWidth ?? geometry.contentWidth;
    const gap = geometry.columnGap ?? 0;
    const top = geometry.marginTop + geometry.headerHeight;
    const bottom = top + geometry.contentHeight;
    const dividerColor = hexToPdfColor('#D4CFC7');
    for (let i = 0; i < colCount - 1; i++) {
      const x = geometry.marginLeft + i * (colWidth + gap) + colWidth + gap / 2;
      stream.strokeLine(x, top, x, bottom, dividerColor, 0.5);
    }
  }
}
