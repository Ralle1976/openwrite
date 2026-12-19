/**
 * Images in the PDF export.
 *
 * A JPEG is embedded as it is. A PNG is drawn into a canvas and encoded as a
 * JPEG, because a PDF needs the raw samples of the picture and not a PNG
 * container. Everything happens in the browser; no network call is made.
 */
import type { TipTapNode } from '../../types/document';
import { clampImageWidthPercent } from '../imageAttrs';
import { readJpegSize, readPngSize } from '../imageSize';
import type { LaidImage } from './layout';

export interface DataUrlParts {
  mimeType: string;
  bytes: Uint8Array;
}

function decodeBase64(value: string): Uint8Array {
  const binary = typeof atob === 'function' ? atob(value) : '';
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Split a `data:` URL into its mime type and its bytes. */
export function parseDataUrl(src: string): DataUrlParts | null {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(src);
  if (!match) return null;
  const mimeType = match[1] ?? 'application/octet-stream';
  const isBase64 = Boolean(match[2]);
  const payload = match[3] ?? '';
  if (!isBase64) {
    const bytes = new Uint8Array(payload.length);
    for (let i = 0; i < payload.length; i += 1) bytes[i] = payload.charCodeAt(i) & 0xff;
    return { mimeType, bytes };
  }
  return { mimeType, bytes: decodeBase64(payload) };
}

/** Draw a picture into a canvas and read it back as a JPEG. */
async function convertToJpeg(src: string, quality: number): Promise<Uint8Array | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth || 1;
    canvas.height = image.naturalHeight || 1;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const parts = parseDataUrl(dataUrl);
    return parts ? parts.bytes : null;
  } catch {
    return null;
  }
}

/** The image of a document node, ready to be embedded. */
export interface PreparedImage {
  bytes: Uint8Array;
  width: number;
  height: number;
  isJpeg: boolean;
}

/** Turn the `src` of an image node into bytes that a PDF can hold. */
export async function prepareImage(src: string): Promise<PreparedImage | null> {
  const parts = parseDataUrl(src);
  if (!parts) return null;

  if (parts.mimeType === 'image/jpeg' || parts.mimeType === 'image/jpg') {
    const size = readJpegSize(parts.bytes);
    if (!size) return null;
    return { bytes: parts.bytes, width: size.width, height: size.height, isJpeg: true };
  }

  if (parts.mimeType === 'image/png') {
    const size = readPngSize(parts.bytes);
    const jpeg = await convertToJpeg(src, 0.92);
    if (!jpeg) return null;
    return {
      bytes: jpeg,
      width: size?.width ?? 0,
      height: size?.height ?? 0,
      isJpeg: true,
    };
  }

  return null;
}

/** Collect the images of a document and size them for the page. */
export async function collectImages(
  doc: TipTapNode,
  contentWidth: number,
): Promise<Map<string, LaidImage>> {
  const images = new Map<string, LaidImage>();
  const sources = new Set<string>();

  const walk = (node: TipTapNode) => {
    if (node.type === 'image' || node.type === 'signatureBlock') {
      const src = String(node.attrs?.src ?? '');
      if (src) sources.add(src);
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc);

  for (const src of sources) {
    const prepared = await prepareImage(src);
    const node = findImageNode(doc, src);
    const percent = clampImageWidthPercent(node?.attrs?.width);
    const displayWidth = (contentWidth * percent) / 100;
    const ratio = prepared && prepared.width > 0 ? prepared.height / prepared.width : 0.6;
    images.set(src, {
      src,
      data: prepared
        ? {
            bytes: prepared.bytes,
            width: prepared.width,
            height: prepared.height,
            isJpeg: prepared.isJpeg,
          }
        : null,
      width: displayWidth,
      height: displayWidth * ratio,
      alt: String(node?.attrs?.alt ?? ''),
      caption: String(node?.attrs?.caption ?? ''),
      align:
        node?.attrs?.align === 'left' || node?.attrs?.align === 'inline'
          ? 'left'
          : node?.attrs?.align === 'right'
            ? 'right'
            : 'center',
    });
  }

  return images;
}

function findImageNode(doc: TipTapNode, src: string): TipTapNode | undefined {
  for (const node of doc.content ?? []) {
    if ((node.type === 'image' || node.type === 'signatureBlock') && String(node.attrs?.src ?? '') === src) {
      return node;
    }
    const found = findImageNode(node, src);
    if (found) return found;
  }
  return undefined;
}
