/**
 * Running headers and footers of a PDF page.
 *
 * Writes the two halves of a band on one baseline, the way the page setup
 * positions them.
 */
import { measureText, type PdfFontStyle } from '../fonts';
import { hexToPdfColor } from '../writer';
import { type DrawContext } from '../draw';

export const BAND_COLOR = '#57534E';
export const BAND_FONT_SIZE = 9;
export const BAND_STYLE: PdfFontStyle = { family: 'sans', bold: false, italic: false };

export interface Band {
  left: string;
  right: string;
}

/** Write the two halves of a running header or footer on one baseline. */
export function drawBand(context: DrawContext, band: Band, baseline: number): void {
  const { geometry, stream } = context;
  const color = hexToPdfColor(BAND_COLOR);
  stream.drawText(geometry.marginLeft, baseline, band.left, 'H', BAND_FONT_SIZE, color);
  const rightX = geometry.width - geometry.marginRight - measureText(band.right, BAND_STYLE, BAND_FONT_SIZE);
  stream.drawText(rightX, baseline, band.right, 'H', BAND_FONT_SIZE, color);
}
