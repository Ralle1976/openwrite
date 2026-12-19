/**
 * Image blocks of the .docx exporter.
 *
 * A local data URI is decoded and written as an embedded picture; anything
 * else falls back to a text placeholder so the document stays readable.
 */
import { AlignmentType, ImageRun, Paragraph, TextRun } from 'docx';
import type { TipTapNode } from '../types/document';
import { decodeDataUriImage, pictureAlignment, pictureRatio, pictureWidthPx } from './imageGeometry';

export { decodeDataUriImage };

/** The alignment of a picture in Word. */
function imageAlignment(value: unknown) {
  switch (pictureAlignment(value)) {
    case 'left':
    case 'inline':
      return AlignmentType.LEFT;
    case 'right':
      return AlignmentType.RIGHT;
    default:
      return AlignmentType.CENTER;
  }
}

/**
 * The picture of an image node, as Word wants it.
 *
 * `textWidthTwips` is the width the picture may use between the margins; the
 * width of the editor is a share of it.
 */
export function convertImageNode(node: TipTapNode, textWidthTwips = 0): Paragraph[] {
  const src = String(node.attrs?.src ?? '');
  const alt = String(node.attrs?.alt ?? '');
  const caption = String(node.attrs?.caption ?? '').trim();
  const alignment = imageAlignment(node.attrs?.align);

  const out: Paragraph[] = [];
  const decoded = decodeDataUriImage(src);

  if (decoded) {
    // Word measures a picture in pixels; a twip is a fifteenth of a pixel.
    const targetWidth = pictureWidthPx(node.attrs?.width, Math.round(textWidthTwips / 15));
    const targetHeight = Math.round(
      targetWidth * pictureRatio(decoded.data, decoded.type),
    );
    out.push(
      new Paragraph({
        children: [
          new ImageRun({
            type: decoded.type,
            data: decoded.data,
            transformation: { width: targetWidth, height: targetHeight },
            altText: {
              title: alt || 'Embedded image',
              description: alt || 'Embedded image',
              name: alt || 'image',
            },
          }),
        ],
        alignment,
        spacing: { before: 120, after: caption ? 40 : 140 },
      }),
    );
  } else if (src) {
    out.push(
      new Paragraph({
        children: [new TextRun({ text: `[Image: ${alt || src}]`, italics: true })],
        alignment,
        spacing: { before: 100, after: 100 },
      }),
    );
  }

  if (caption) {
    out.push(
      new Paragraph({
        children: [new TextRun({ text: caption, italics: true, size: 18, color: '6B655E' })],
        alignment,
        spacing: { after: 140 },
      }),
    );
  }

  return out;
}
