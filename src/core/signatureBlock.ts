import type { SignatureBlockAttributes, SignatureMode, SignatureStatus } from '../types/document';
import { decodeHtmlEntities } from './htmlSanitizer';
import { escapeHtml } from './htmlText';
import { clampImageWidthPercent } from './imageAttrs';

export const DEFAULT_SIGNATURE_WIDTH_PCT = 55;
export const MAX_SIGNATURE_DATA_URL_LENGTH = 524_288;
export const MAX_SIGNATURE_TEXT_LENGTH = 120;
export const MAX_SIGNATURE_SVG_PATH_LENGTH = 32_768;
export const DEFAULT_SIGNATURE_INK_COLOR = '#14213d';

const SAFE_PNG_DATA_URL_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/i;
const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const SVG_PATH_CHAR_RE = /[^0-9eE.,+\-\sMLHVCSQTAZmlhvcsqtaz]/g;

/** Verify that a signature image URL is a bounded base64-encoded PNG data URI. */
export function isSafeSignaturePngDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 'data:image/png;base64,'.length && trimmed.length <= MAX_SIGNATURE_DATA_URL_LENGTH && SAFE_PNG_DATA_URL_RE.test(trimmed);
}

/** Normalize capture mode (`draw` | `upload` | `typed`), mapping common aliases. */
export function normalizeSignatureMode(raw: unknown): SignatureMode {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val === 'upload' || val === 'image') return 'upload';
  if (val === 'typed' || val === 'type') return 'typed';
  return 'draw';
}

/** Normalize approval status (`signed` | `approved` | `pending`), mapping `draft` -> `pending`. */
export function normalizeSignatureStatus(raw: unknown, fallback: SignatureStatus = 'signed'): SignatureStatus {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val === 'approved') return 'approved';
  if (val === 'pending' || val === 'draft') return 'pending';
  if (val === 'signed') return 'signed';
  return fallback;
}

/** Normalize `#rgb` / `#rrggbb` ink color into lowercase `#rrggbb`. */
export function normalizeSignatureInkColor(raw: unknown, fallback = DEFAULT_SIGNATURE_INK_COLOR): string {
  if (typeof raw !== 'string') return fallback;
  const match = HEX_COLOR_RE.exec(raw.trim().toLowerCase());
  if (!match) return fallback;
  const hex = match[1];
  return hex.length === 3 ? `#${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}` : `#${hex}`;
}

/** Normalize typed signature font preset identifier. */
export function normalizeSignatureFontStyle(raw: unknown): string {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val === 'classic' || val === 'serif') return 'classic';
  if (val === 'clean' || val === 'sans' || val === 'mono') return 'clean';
  return 'script';
}

/** Strip control characters, trim, and cap signer metadata strings. */
export function sanitizeSignatureText(raw: unknown, maxLen = MAX_SIGNATURE_TEXT_LENGTH): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/** Restrict SVG path data strictly to path commands and coordinates. */
export function sanitizeSignatureSvgPath(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(SVG_PATH_CHAR_RE, '').replace(/\s+/g, ' ').trim().slice(0, MAX_SIGNATURE_SVG_PATH_LENGTH);
}

function fnvMix32(bytes: Uint8Array, seed: number, prime: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < bytes.length; i += 1) {
    h ^= bytes[i];
    h = Math.imul(h, prime) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Compute a deterministic short digest preview over canonical signature fields. */
export function computeSignatureDigestPreview(attrs: Partial<SignatureBlockAttributes>): string {
  const src = isSafeSignaturePngDataUrl(attrs.src) ? attrs.src.trim() : '';
  const signerName = sanitizeSignatureText(attrs.signerName);
  const svgPath = sanitizeSignatureSvgPath(attrs.svgPath);
  if (!src && !signerName && !svgPath) return '';
  const canonical = [
    normalizeSignatureStatus(attrs.status, src ? 'signed' : 'pending'),
    normalizeSignatureMode(attrs.captureMode),
    signerName,
    sanitizeSignatureText(attrs.signerRole),
    sanitizeSignatureText(attrs.signedDate),
    sanitizeSignatureText(attrs.signedPlace),
    svgPath,
    src,
  ].join('\u001f');
  const bytes = new TextEncoder().encode(canonical);
  const hi = fnvMix32(bytes, 0x811c9dc5, 0x01000193).toString(16).padStart(8, '0');
  const lo = fnvMix32(bytes, 0x9e3779b9, 0x27d4eb2d).toString(16).padStart(8, '0');
  return `sig-${hi}-${lo}`;
}

/** Normalize any raw signature payload into canonical SignatureBlockAttributes. */
export function normalizeSignatureAttributes(raw: unknown): SignatureBlockAttributes {
  const c = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const src = isSafeSignaturePngDataUrl(c.src) ? c.src.trim() : isSafeSignaturePngDataUrl(c.pngDataUrl) ? c.pngDataUrl.trim() : '';
  const signerName = sanitizeSignatureText(c.signerName);
  const signerRole = sanitizeSignatureText(c.signerRole ?? c.role);
  let signedDate = sanitizeSignatureText(c.signedDate);
  const signedPlace = sanitizeSignatureText(c.signedPlace);
  if (!signedDate && !signedPlace && typeof c.locationDate === 'string') signedDate = sanitizeSignatureText(c.locationDate);
  const captureMode = normalizeSignatureMode(c.captureMode ?? c.mode);
  const status = normalizeSignatureStatus(c.status, src ? 'signed' : 'pending');
  const width = clampImageWidthPercent(c.width, DEFAULT_SIGNATURE_WIDTH_PCT);
  const inkColor = normalizeSignatureInkColor(c.inkColor);
  const fontStyle = normalizeSignatureFontStyle(c.fontStyle);
  const svgPath = sanitizeSignatureSvgPath(c.svgPath);
  const base: SignatureBlockAttributes = {
    src,
    signerName,
    signerRole,
    signedDate,
    signedPlace,
    status,
    captureMode,
    width,
    ...(inkColor !== DEFAULT_SIGNATURE_INK_COLOR ? { inkColor } : {}),
    ...(fontStyle !== 'script' ? { fontStyle } : {}),
    ...(svgPath ? { svgPath } : {}),
  };
  const digest = computeSignatureDigestPreview(base);
  return digest ? { ...base, verificationDigestPreview: digest } : base;
}

/** Format an accessible status badge with non-color symbol redundancy. */
export function formatSignatureBadge(status: SignatureStatus, customLabel?: string): { status: SignatureStatus; label: string; symbol: string; text: string } {
  const normalized = normalizeSignatureStatus(status);
  const symbol = normalized === 'approved' ? '✔' : normalized === 'pending' ? '○' : '✓';
  const defaultLabel = normalized === 'approved' ? 'Approved' : normalized === 'pending' ? 'Pending' : 'Signed';
  const label = sanitizeSignatureText(customLabel, 40) || defaultLabel;
  return { status: normalized, label, symbol, text: `${symbol} ${label}` };
}

/** Format signature block metadata into readable plain text for metrics and text exports. */
export function formatSignaturePlainText(raw: unknown): string {
  const attrs = normalizeSignatureAttributes(raw);
  const badge = formatSignatureBadge(attrs.status);
  const details = [attrs.signerName, attrs.signerRole, attrs.signedPlace, attrs.signedDate].filter(Boolean).join(', ');
  return details ? `${badge.text}: ${details}` : badge.text;
}

/** Serialize normalized signature attributes into the canonical contract HTML element. */
export function buildSignatureBlockHtml(raw: Partial<SignatureBlockAttributes>): string {
  const attrs = normalizeSignatureAttributes(raw);
  const badge = formatSignatureBadge(attrs.status);
  const alt = attrs.signerName ? `Signature: ${attrs.signerName}` : 'Signature';
  const optionalAttrs = [
    attrs.inkColor ? ` data-ink-color="${escapeHtml(attrs.inkColor)}"` : '',
    attrs.fontStyle ? ` data-font-style="${escapeHtml(attrs.fontStyle)}"` : '',
    attrs.svgPath ? ` data-svg-path="${escapeHtml(attrs.svgPath)}"` : '',
    attrs.verificationDigestPreview ? ` data-digest="${escapeHtml(attrs.verificationDigestPreview)}"` : '',
  ].join('');
  const imgHtml = attrs.src
    ? `<div class="ow-signature-visual"><img src="${escapeHtml(attrs.src)}" alt="${escapeHtml(alt)}" class="ow-signature-img" /></div>`
    : '<div class="ow-signature-visual ow-signature-empty"></div>';
  const metaParts = [
    `<span class="ow-signature-badge" data-signature-badge="${attrs.status}">${escapeHtml(badge.text)}</span>`,
    attrs.signerName ? `<span class="ow-signature-signer">${escapeHtml(attrs.signerName)}</span>` : '',
    attrs.signerRole ? `<span class="ow-signature-role">${escapeHtml(attrs.signerRole)}</span>` : '',
    attrs.signedPlace ? `<span class="ow-signature-place">${escapeHtml(attrs.signedPlace)}</span>` : '',
    attrs.signedDate ? `<span class="ow-signature-date">${escapeHtml(attrs.signedDate)}</span>` : '',
  ].filter(Boolean).join('');

  return (
    `<div data-ow-signature="true" data-signer-name="${escapeHtml(attrs.signerName)}"` +
    ` data-signer-role="${escapeHtml(attrs.signerRole)}" data-signed-date="${escapeHtml(attrs.signedDate)}"` +
    ` data-signed-place="${escapeHtml(attrs.signedPlace)}" data-status="${attrs.status}"` +
    ` data-capture-mode="${attrs.captureMode}" data-width="${attrs.width}"${optionalAttrs}` +
    ` class="ow-signature-block ow-signature-status-${attrs.status}"` +
    ` style="width: ${attrs.width}%; max-width: 100%;"><div class="ow-signature-card">${imgHtml}` +
    `<div class="ow-signature-meta">${metaParts}</div></div></div>`
  );
}

/** Parse a `div[data-ow-signature="true"]` HTML string or DOM element into normalized attributes. */
export function parseSignatureBlockHtml(input: string | Element): SignatureBlockAttributes | null {
  let readAttr: (name: string) => string;
  let src = '';
  if (typeof input !== 'string') {
    if (input.getAttribute('data-ow-signature') === null) return null;
    const img = input.querySelector('img[src^="data:image/png;base64,"]') ?? input.querySelector('img');
    src = img?.getAttribute('src') ?? '';
    readAttr = (name) => input.getAttribute(name) ?? '';
  } else {
    const openMatch = /<div\b([^>]*\bdata-ow-signature\b[^>]*)>/i.exec(input);
    if (!openMatch) return null;
    const imgMatch = /<img\b[^>]*\bsrc=(?:"([^"]+)"|'([^']+)')/i.exec(input);
    src = decodeHtmlEntities(imgMatch?.[1] ?? imgMatch?.[2] ?? '');
    readAttr = (name) => {
      const m = new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`, 'i').exec(openMatch[1]);
      return decodeHtmlEntities(m?.[1] ?? m?.[2] ?? '');
    };
  }
  return normalizeSignatureAttributes({
    src,
    signerName: readAttr('data-signer-name'),
    signerRole: readAttr('data-signer-role'),
    signedDate: readAttr('data-signed-date'),
    signedPlace: readAttr('data-signed-place'),
    status: readAttr('data-status'),
    captureMode: readAttr('data-capture-mode'),
    width: readAttr('data-width'),
    inkColor: readAttr('data-ink-color'),
    fontStyle: readAttr('data-font-style'),
    svgPath: readAttr('data-svg-path'),
  });
}
