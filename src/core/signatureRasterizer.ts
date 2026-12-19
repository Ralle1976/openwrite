import { readImageSize } from './imageSize';
import { DEFAULT_SIGNATURE_INK_COLOR, normalizeSignatureFontStyle, normalizeSignatureInkColor } from './signatureBlock';
import { encodeRgbaToPngDataUrl, paintStrokesToRgba } from './signaturePng';

export { encodeRgbaToPngDataUrl } from './signaturePng';

export interface SignaturePoint { x: number; y: number; pressure?: number; }
export interface SignatureStroke { points: readonly SignaturePoint[]; width?: number; }
export interface PaperCleanupOptions { luminanceThreshold?: number; chromaThreshold?: number; feather?: number; padding?: number; targetInkColor?: string; }
export interface CropBounds { x: number; y: number; width: number; height: number; }

export const MAX_SIGNATURE_UPLOAD_BYTES = 2 * 1024 * 1024;
export const MAX_SIGNATURE_SOURCE_DIM = 2048;
export const MAX_SIGNATURE_OUTPUT_WIDTH = 720;
export const MAX_SIGNATURE_OUTPUT_HEIGHT = 240;
export const MAX_STROKE_POINTS = 10_000;

const ALLOWED_UPLOAD_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/bmp']);
const DATA_URL_IMAGE_RE = /^data:(image\/(?:png|jpeg|jpg|webp|gif|bmp));base64,([A-Za-z0-9+/=]+)$/i;

/** Enforce file byte-size and MIME caps before decoding any uploaded signature image. */
export function validateSignatureUpload(sizeBytes: number, mimeType = 'image/png'): void {
  const mime = mimeType.trim().toLowerCase();
  if (!ALLOWED_UPLOAD_MIMES.has(mime)) throw new Error(`Unsupported signature image type: ${mime || 'unknown'}`);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) throw new Error('Signature image is empty');
  if (sizeBytes > MAX_SIGNATURE_UPLOAD_BYTES) throw new Error(`Signature image exceeds ${MAX_SIGNATURE_UPLOAD_BYTES} byte limit`);
}

/** Enforce pixel dimension caps before allocating raster buffers. */
export function validateSignatureDimensions(width: number, height: number): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error('Signature image has invalid dimensions');
  }
  if (width > MAX_SIGNATURE_SOURCE_DIM || height > MAX_SIGNATURE_SOURCE_DIM) {
    throw new Error(`Signature dimensions exceed ${MAX_SIGNATURE_SOURCE_DIM}px cap`);
  }
}

/** Scale dimensions proportionally to stay inside output width/height caps. */
export function fitDimensionsWithinCap(width: number, height: number, maxW = MAX_SIGNATURE_OUTPUT_WIDTH, maxH = MAX_SIGNATURE_OUTPUT_HEIGHT): { width: number; height: number } {
  validateSignatureDimensions(width, height);
  const scale = Math.min(1, maxW / width, maxH / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function parseHexRgb(hex: string): [number, number, number] {
  const norm = normalizeSignatureInkColor(hex, DEFAULT_SIGNATURE_INK_COLOR);
  return [Number.parseInt(norm.slice(1, 3), 16), Number.parseInt(norm.slice(3, 5), 16), Number.parseInt(norm.slice(5, 7), 16)];
}

/** Convert light/neutral paper pixels to transparent alpha while preserving ink strokes. */
export function cleanPaperBackgroundRgba(data: Uint8ClampedArray, width: number, height: number, options: PaperCleanupOptions = {}): { data: Uint8ClampedArray; inkPixels: number } {
  validateSignatureDimensions(width, height);
  if (data.length < width * height * 4) throw new Error('RGBA buffer smaller than dimensions');
  const lumThresh = options.luminanceThreshold ?? 205;
  const chromaThresh = options.chromaThreshold ?? 36;
  const feather = Math.max(0, options.feather ?? 24);
  const tint = options.targetInkColor ? parseHexRgb(options.targetInkColor) : null;
  const out = new Uint8ClampedArray(data);
  let inkPixels = 0;

  for (let i = 0; i < width * height * 4; i += 4) {
    const a = out[i + 3];
    if (a === 0) continue;
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    if (lum >= lumThresh && chroma <= chromaThresh) {
      out[i + 3] = 0;
      continue;
    }
    if (feather > 0 && lum >= lumThresh - feather && chroma <= chromaThresh + 12) {
      out[i + 3] = Math.round(a * Math.max(0, Math.min(1, (lumThresh - lum) / feather)));
    }
    if (out[i + 3] > 8) {
      inkPixels += 1;
      if (tint) {
        out[i] = tint[0];
        out[i + 1] = tint[1];
        out[i + 2] = tint[2];
      }
    }
  }
  return { data: out, inkPixels };
}

/** Find tight bounding box of non-transparent pixels expanded by padding. */
export function computeOpaqueBoundingBox(data: Uint8ClampedArray, width: number, height: number, alphaThreshold = 8, padding = 6): CropBounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > alphaThreshold) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  const pad = Math.max(0, Math.floor(padding));
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  return { x, y, width: Math.min(width, maxX + 1 + pad) - x, height: Math.min(height, maxY + 1 + pad) - y };
}

/** Slice an RGBA buffer to the given crop bounds. */
export function cropRgbaBuffer(data: Uint8ClampedArray, width: number, bounds: CropBounds): Uint8ClampedArray {
  const out = new Uint8ClampedArray(bounds.width * bounds.height * 4);
  for (let row = 0; row < bounds.height; row += 1) {
    const srcStart = ((bounds.y + row) * width + bounds.x) * 4;
    out.set(data.subarray(srcStart, srcStart + bounds.width * 4), row * bounds.width * 4);
  }
  return out;
}

/** Clean paper background, auto-crop to ink bounds, and output a transparent PNG data URL. */
export function cleanupRgbaToPng(data: Uint8ClampedArray, width: number, height: number, options: PaperCleanupOptions = {}): { pngDataUrl: string; width: number; height: number; inkPixels: number } {
  const cleaned = cleanPaperBackgroundRgba(data, width, height, options);
  const bounds = computeOpaqueBoundingBox(cleaned.data, width, height, 8, options.padding ?? 6);
  if (!bounds || cleaned.inkPixels === 0) throw new Error('No signature ink detected after paper cleanup');
  const cropped = cropRgbaBuffer(cleaned.data, width, bounds);
  return { pngDataUrl: encodeRgbaToPngDataUrl(cropped, bounds.width, bounds.height), width: bounds.width, height: bounds.height, inkPixels: cleaned.inkPixels };
}

/** Convert freehand pointer strokes to a compact SVG path string (capped at MAX_STROKE_POINTS). */
export function strokesToSvgPath(strokes: readonly SignatureStroke[]): string {
  const parts: string[] = [];
  let remaining = MAX_STROKE_POINTS;
  for (const stroke of strokes) {
    if (remaining <= 0 || stroke.points.length === 0) break;
    const pts = stroke.points.slice(0, remaining);
    remaining -= pts.length;
    parts.push(`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`);
    for (let i = 1; i < pts.length; i += 1) parts.push(`L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`);
  }
  return parts.join(' ');
}

/** Rasterize freehand pointer strokes into an auto-cropped transparent PNG data URL + SVG path. */
export function rasterizeStrokesToPng(
  strokes: readonly SignatureStroke[],
  options: { inkColor?: string; strokeWidth?: number; width?: number; height?: number; padding?: number } = {},
): { pngDataUrl: string; svgPath: string; width: number; height: number } {
  const width = Math.min(MAX_SIGNATURE_OUTPUT_WIDTH, Math.max(64, Math.round(options.width ?? 480)));
  const height = Math.min(MAX_SIGNATURE_OUTPUT_HEIGHT, Math.max(32, Math.round(options.height ?? 160)));
  const rgb = parseHexRgb(options.inkColor ?? DEFAULT_SIGNATURE_INK_COLOR);
  const strokeW = Math.min(10, Math.max(1, options.strokeWidth ?? 2.6));
  const rgba = paintStrokesToRgba(strokes, width, height, strokeW, rgb);
  const bounds = computeOpaqueBoundingBox(rgba, width, height, 8, options.padding ?? 8);
  if (!bounds) throw new Error('Signature canvas has no drawn strokes');
  return { pngDataUrl: encodeRgbaToPngDataUrl(cropRgbaBuffer(rgba, width, bounds), bounds.width, bounds.height), svgPath: strokesToSvgPath(strokes), width: bounds.width, height: bounds.height };
}

/** Rasterize a typed signature string into an auto-cropped transparent PNG data URL. */
export function rasterizeTypedSignatureToPng(
  text: string,
  options: { inkColor?: string; fontStyle?: string; width?: number; height?: number; padding?: number } = {},
): { pngDataUrl: string; width: number; height: number } {
  const clean = text.trim();
  if (!clean) throw new Error('Typed signature text is empty');
  const ink = normalizeSignatureInkColor(options.inkColor, DEFAULT_SIGNATURE_INK_COLOR);
  const preset = normalizeSignatureFontStyle(options.fontStyle);
  const width = Math.min(MAX_SIGNATURE_OUTPUT_WIDTH, Math.max(120, Math.round(options.width ?? 480)));
  const height = Math.min(MAX_SIGNATURE_OUTPUT_HEIGHT, Math.max(48, Math.round(options.height ?? 140)));
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = canvas?.getContext('2d') ?? null;
  if (!canvas || !ctx) {
    // Headless fallback: synthesize a deterministic calligraphic flourish scaled to text length.
    const count = Math.min(18, Math.max(4, clean.length));
    const points: SignaturePoint[] = Array.from({ length: count * 2 }, (_, idx) => ({
      x: 24 + idx * 9,
      y: height * 0.55 + Math.sin(idx * 0.9 + clean.charCodeAt(idx % clean.length) * 0.1) * 14,
    }));
    const res = rasterizeStrokesToPng([{ points }], { inkColor: ink, width, height, padding: options.padding });
    return { pngDataUrl: res.pngDataUrl, width: res.width, height: res.height };
  }
  canvas.width = width;
  canvas.height = height;
  const fontFamily =
    preset === 'classic'
      ? 'Georgia, "Times New Roman", serif'
      : preset === 'clean'
        ? '"Segoe UI", system-ui, sans-serif'
        : '"Brush Script MT", "Segoe Script", cursive, Georgia, serif';
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = ink;
  ctx.font = `${preset === 'clean' ? '600' : 'italic'} 42px ${fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(clean, width / 2, height / 2, width - 24);
  const imgData = ctx.getImageData(0, 0, width, height);
  const bounds = computeOpaqueBoundingBox(imgData.data, width, height, 8, options.padding ?? 8);
  if (!bounds) throw new Error('Typed signature rendered empty');
  return { pngDataUrl: encodeRgbaToPngDataUrl(cropRgbaBuffer(imgData.data, width, bounds), bounds.width, bounds.height), width: bounds.width, height: bounds.height };
}

/** Decode an uploaded File/Blob/data-URL, clean paper background, crop, and return transparent PNG. */
export async function cleanupUploadedImageToPng(source: File | Blob | string, options: PaperCleanupOptions = {}): Promise<{ pngDataUrl: string; width: number; height: number }> {
  let dataUrl: string;
  if (typeof source === 'string') {
    const m = DATA_URL_IMAGE_RE.exec(source.trim());
    if (!m) throw new Error('Invalid uploaded signature image data URL');
    validateSignatureUpload(Math.floor((m[2].length * 3) / 4), m[1]);
    const rawBytes = typeof Buffer !== 'undefined' ? Uint8Array.from(Buffer.from(m[2], 'base64')) : Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    const ext = m[1].split('/')[1];
    const headerSize = readImageSize(rawBytes, ext === 'jpeg' ? 'jpg' : ext);
    if (headerSize) validateSignatureDimensions(headerSize.width, headerSize.height);
    dataUrl = source.trim();
  } else {
    validateSignatureUpload(source.size, source.type || 'image/png');
    dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Read failed')));
      reader.onerror = () => reject(new Error('Unable to read signature image'));
      reader.readAsDataURL(source);
    });
  }
  if (typeof Image === 'undefined' || typeof document === 'undefined') throw new Error('Browser canvas unavailable for image upload cleanup');
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid signature image payload'));
    el.src = dataUrl;
  });
  const fitted = fitDimensionsWithinCap(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = fitted.width;
  canvas.height = fitted.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for image cleanup');
  ctx.drawImage(img, 0, 0, fitted.width, fitted.height);
  const result = cleanupRgbaToPng(ctx.getImageData(0, 0, fitted.width, fitted.height).data, fitted.width, fitted.height, options);
  return { pngDataUrl: result.pngDataUrl, width: result.width, height: result.height };
}
