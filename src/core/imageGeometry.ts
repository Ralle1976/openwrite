/**
 * The place of a picture in a document.
 *
 * The editor knows the width of a picture as a share of the text area and
 * the alignment it sits at. A file needs the size in the unit of its format,
 * and the height as well: the editor knows the proportions of the picture,
 * a file only has the bytes.
 */
import { clampImageWidthPercent } from './imageAttrs';
import { readImageSize } from './imageSize';

/** Where a picture sits in the text area. */
export type PictureAlign = 'left' | 'center' | 'right' | 'inline';

/** The alignment of a picture, the way the editor stores it. */
export function pictureAlignment(value: unknown): PictureAlign {
  if (value === 'left' || value === 'right' || value === 'inline') return value;
  return 'center';
}

/** The width of the text area of an A4 page in pixels, the fallback of a page without margins. */
export const DEFAULT_TEXT_WIDTH_PX = 642;

/** The proportions of a picture whose size cannot be read. */
const FALLBACK_RATIO = 0.6;

/**
 * The proportions of a picture, read from its bytes.
 *
 * A picture whose size cannot be read keeps the proportions the exporter
 * assumes, so the file stays readable.
 */
export function pictureRatio(bytes: Uint8Array | null, type: string | null): number {
  const size = bytes && type ? readImageSize(bytes, type) : null;
  if (!size || size.width <= 0) return FALLBACK_RATIO;
  return size.height / size.width;
}

/**
 * The width of a picture for a text area of `textWidth` pixels.
 *
 * The width is the share the editor gives the picture.
 */
export function pictureWidthPx(widthPct: unknown, textWidth: number): number {
  const area = textWidth > 0 ? textWidth : DEFAULT_TEXT_WIDTH_PX;
  return Math.round((area * clampImageWidthPercent(widthPct)) / 100);
}

/** Decode a safe base64 image data URI (`png`/`jpg`/`gif`/`bmp`) into raw bytes. */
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
