/**
 * Image blocks of the .docx exporter.
 *
 * A local data URI is decoded and written as an embedded picture; anything
 * else falls back to a text placeholder so the document stays readable.
 */
import { AlignmentType, ImageRun, Paragraph, TextRun } from 'docx';
import type { TipTapNode } from '../types/document';
import { pictureAlignment, pictureRatio, pictureWidthPx } from './imageGeometry';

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

export function decodeDataUriImage(src: string): {
  type: 'jpg' | 'png' | 'gif' | 'bmp';
  data: Uint8Array;
} | null {
  const match = /^data:image\/(png|jpeg|jpg|gif|bmp);base64,([A-Za-z0-9+/=]+)$/i.exec(src.trim());
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const type = rawExt === 'jpeg' ? 'jpg' : (rawExt as 'jpg' | 'png' | 'gif' | 'bmp');
  const b64 = match[2];
  let bytes: Uint8Array;
  if (typeof Buffer !== 'undefined') {
    bytes = new Uint8Array(Buffer.from(b64, 'base64'));
  } else {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
  }
  return { type, data: bytes };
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
