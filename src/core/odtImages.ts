/**
 * The pictures of an OpenDocument file.
 *
 * A picture stands in a frame that carries its width in millimetres, and the
 * paragraph around the frame carries the alignment. The editor knows the
 * width of a picture as a share of the text area, so the frame is read
 * against the width of the page.
 */
import type { PageSetup } from '../types/document';
import { escapeHtml } from './htmlCodec';
import { clampImageWidthPercent } from './imageAttrs';
import { BASE_PAGE_DIMENSIONS } from './pageSetup';
import { findChild, findChildren, extractXmlText, type XmlNode } from './odtXml';

/** The width of the text area of the page, in millimetres. */
export function textWidthMm(setup: PageSetup | undefined): number {
  if (!setup) return 0;
  const paper = BASE_PAGE_DIMENSIONS[setup.pageSize];
  const pageWidth = setup.orientation === 'landscape' ? paper.heightMm : paper.widthMm;
  return pageWidth - setup.marginsMm.left - setup.marginsMm.right;
}

/** The millimetres of an OpenDocument length, empty when it has none. */
function lengthMm(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^([\d.]+)(mm|cm|in|pt)$/.exec(value.trim());
  if (!match) return null;
  const amount = Number.parseFloat(match[1]);
  if (!Number.isFinite(amount)) return null;
  if (match[2] === 'cm') return amount * 10;
  if (match[2] === 'in') return amount * 25.4;
  if (match[2] === 'pt') return amount * (25.4 / 72);
  return amount;
}

/** Where a picture sits, the way the editor stores it. */
export type PictureAlign = 'left' | 'center' | 'right' | 'inline';

/** The alignment of a picture, the way the editor stores it. */
export function pictureAlign(textAlign: string | null | undefined): PictureAlign {
  if (textAlign === 'left' || textAlign === 'right' || textAlign === 'inline') return textAlign;
  return 'center';
}

/** The share of the text area the picture takes, in percent. */
export function pictureWidthPercent(frame: XmlNode, textWidth: number): number {
  const width = lengthMm(frame.attrs['svg:width']);
  if (width === null || textWidth <= 0) return clampImageWidthPercent(undefined);
  return clampImageWidthPercent((width / textWidth) * 100);
}

/**
 * The picture of a paragraph, as the editor reads it.
 *
 * `dataUri` is the picture itself, `caption` the text under it.
 */
export function pictureHtml(
  dataUri: string,
  alt: string,
  widthPct: number,
  align: PictureAlign,
  caption: string,
): string {
  const figCap = caption ? `\n  <figcaption>${escapeHtml(caption)}</figcaption>` : '';
  return [
    `<figure data-ow-image data-align="${align}" style="text-align:${align};">`,
    `\n  <img src="${escapeHtml(dataUri)}" alt="${escapeHtml(alt)}" data-width="${widthPct}" data-align="${align}">${figCap}`,
    '\n</figure>',
  ].join('');
}

/** The frame of a picture, empty when the paragraph holds none. */
export function pictureFrame(paragraph: XmlNode): XmlNode | null {
  return findChild(paragraph, 'draw:frame') ?? null;
}

const RASTER_HREF_RE = /\.(png|jpe?g|gif|webp|bmp)$/i;
const RASTER_MIME_RE = /^image\/(png|jpeg|jpg|gif|webp|bmp)$/i;

/** Pick the best raster `draw:image` inside a `draw:frame` (preferring supported raster formats over vector fallbacks). */
export function pickOdtImageElement(frame: XmlNode): XmlNode | undefined {
  const images = findChildren(frame, 'draw:image');
  if (images.length === 0) return undefined;
  return (
    images.find((img) => {
      const mime = (img.attrs['draw:mime-type'] ?? img.attrs['loext:mime-type'] ?? '').trim();
      const href = (img.attrs['xlink:href'] ?? '').trim();
      return RASTER_MIME_RE.test(mime) || RASTER_HREF_RE.test(href);
    }) ?? images[0]
  );
}

/** Whether a paragraph carries visible text outside any `draw:frame` children. */
export function hasNonFrameText(node: XmlNode): boolean {
  for (const child of node.children) {
    if (typeof child === 'string') {
      if (child.trim() !== '') return true;
      continue;
    }
    if (child.tag === 'draw:frame') continue;
    if (child.tag === 'text:s' || child.tag === 'text:tab' || child.tag === 'text:line-break') {
      continue;
    }
    if (extractXmlText(child).trim() !== '') return true;
  }
  return false;
}

export interface ResolvedOdtFrameImage {
  dataUri: string;
  href: string;
  alt: string;
}

/**
 * Resolve the image inside an ODF `draw:frame` (supporting both archive
 * `xlink:href` references and inline `office:binary-data` base64 payloads).
 */
export async function resolveOdtFrameImage(
  frame: XmlNode,
  resolveImageDataUri?: (href: string) => Promise<string>,
): Promise<ResolvedOdtFrameImage | null> {
  const imgEl = pickOdtImageElement(frame);
  if (!imgEl) return null;

  const svgTitle = findChild(frame, 'svg:title');
  const alt = frame.attrs['draw:name'] || (svgTitle ? extractXmlText(svgTitle).trim() : '') || '';
  const href = (imgEl.attrs['xlink:href'] ?? '').trim();
  if (href) {
    const dataUri = resolveImageDataUri ? await resolveImageDataUri(href) : '';
    return { dataUri, href, alt };
  }

  const binaryNode = findChild(imgEl, 'office:binary-data');
  if (binaryNode) {
    const b64 = extractXmlText(binaryNode).replace(/\s+/g, '');
    if (b64 && /^[A-Za-z0-9+/=]+$/.test(b64)) {
      const rawMime = (imgEl.attrs['draw:mime-type'] ?? imgEl.attrs['loext:mime-type'] ?? '').trim().toLowerCase();
      const mime = RASTER_MIME_RE.test(rawMime)
        ? rawMime === 'image/jpg'
          ? 'image/jpeg'
          : rawMime
        : 'image/png';
      return { dataUri: `data:${mime};base64,${b64}`, href: '', alt };
    }
  }

  return null;
}

/** The caption that follows a picture and the paragraph that carries it. */
export interface CaptionAfter {
  text: string;
  /** The index of the paragraph, -1 when the picture has no caption. */
  index: number;
}

/**
 * The caption that follows a picture.
 *
 * The exporter writes the caption in a paragraph of its own, right under the
 * picture.
 */
export function captionAfter(children: Array<XmlNode | string>, index: number): CaptionAfter {
  for (let next = index + 1; next < children.length; next += 1) {
    const candidate = children[next];
    // The file carries the whitespace between the elements as text.
    if (typeof candidate === 'string') continue;
    if (candidate.tag !== 'text:p') return { text: '', index: -1 };
    const styleName = candidate.attrs['text:style-name'] ?? '';
    if (!styleName.startsWith('P_caption')) return { text: '', index: -1 };
    return { text: extractXmlText(candidate).trim(), index: next };
  }
  return { text: '', index: -1 };
}
