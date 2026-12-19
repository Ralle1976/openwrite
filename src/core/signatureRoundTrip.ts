import type { TipTapNode } from '../types/document';
import { decodeDataUriImage, pictureRatio } from './imageGeometry';
import { decodeHtmlEntities, escapeHtml } from './htmlCodec';
import type { EmbeddedPicture } from './odtExport/serializeHelpers';
import type { ParagraphStyleRegistry } from './odtStyles';
import { encodeOdfText, escapeXml, extractXmlText, findChild, type XmlNode } from './odtXml';

export type SignatureMode = 'draw' | 'upload' | 'typed';
export type SignatureStatus = 'signed' | 'approved' | 'pending';

export interface SignatureBlockData {
  src: string;
  signerName: string;
  signerRole: string;
  signedDate: string;
  signedPlace: string;
  status: SignatureStatus;
  captureMode: SignatureMode;
  width: number;
}

const SAFE_PNG_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/i;
const MARKER_PREFIX = 'ow-sig:v1:';
export const SIGNATURE_PENDING_LINE = '__________________________';
const MAX_PNG_LENGTH = 2_000_000;

export function isSafeSignaturePng(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_PNG_LENGTH && SAFE_PNG_RE.test(trimmed);
}

export function normalizeSignatureData(raw: Record<string, unknown> | undefined): SignatureBlockData {
  const s = raw?.status;
  const m = raw?.captureMode;
  const w = Number(raw?.width);
  const srcRaw = raw?.src ?? raw?.imageDataUrl ?? raw?.dataUrl ?? '';
  return {
    src: isSafeSignaturePng(srcRaw) ? srcRaw.trim() : '',
    signerName: String(raw?.signerName ?? '').trim(),
    signerRole: String(raw?.signerRole ?? '').trim(),
    signedDate: String(raw?.signedDate ?? '').trim(),
    signedPlace: String(raw?.signedPlace ?? '').trim(),
    status: s === 'approved' || s === 'pending' ? s : 'signed',
    captureMode: m === 'upload' || m === 'typed' ? m : 'draw',
    width: Number.isFinite(w) && w > 0 ? Math.min(100, Math.max(15, Math.round(w))) : 50,
  };
}

export function formatSignatureBadge(status: SignatureStatus): string {
  return status === 'approved' ? 'Approved' : status === 'pending' ? 'Pending' : 'Signed';
}

export function formatSignatureSummaryLine(data: SignatureBlockData): string {
  const badge = `[${formatSignatureBadge(data.status)}] ${data.signerName || 'Signature'}`;
  return data.signerRole ? `${badge} — ${data.signerRole}` : badge;
}

export function formatSignaturePlaceDateLine(data: SignatureBlockData): string {
  return [data.signedPlace, data.signedDate].filter(Boolean).join(' · ');
}

export function buildSignatureBlockHtml(raw: Record<string, unknown> | undefined): string {
  const d = normalizeSignatureData(raw);
  const badge = formatSignatureBadge(d.status);
  const placeDate = formatSignaturePlaceDateLine(d);
  const imgHtml = d.src
    ? `<div class="ow-signature-media"><img src="${escapeHtml(d.src)}" alt="${escapeHtml(d.signerName || 'Signature')}" class="ow-signature-img"></div>`
    : `<div class="ow-signature-placeholder">${escapeHtml(badge)}</div>`;
  const roleHtml = d.signerRole ? `<span class="ow-signature-role">${escapeHtml(d.signerRole)}</span>` : '';
  const placeDateHtml = placeDate ? `<span class="ow-signature-place-date">${escapeHtml(placeDate)}</span>` : '';
  return (
    `<div class="ow-signature-block" data-ow-signature="true"` +
    ` data-signer-name="${escapeHtml(d.signerName)}" data-signer-role="${escapeHtml(d.signerRole)}"` +
    ` data-signed-date="${escapeHtml(d.signedDate)}" data-signed-place="${escapeHtml(d.signedPlace)}"` +
    ` data-status="${d.status}" data-capture-mode="${d.captureMode}" data-width="${d.width}">` +
    `<div class="ow-signature-card" style="width:${d.width}%;max-width:100%;">${imgHtml}` +
    `<div class="ow-signature-meta"><span class="ow-signature-badge ow-signature-badge--${d.status}">${badge}</span>` +
    `<strong class="ow-signature-name">${escapeHtml(d.signerName || 'Signer')}</strong>${roleHtml}${placeDateHtml}</div></div></div>`
  );
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  const b64 = typeof Buffer !== 'undefined' ? Buffer.from(bytes).toString('base64') : btoa(bin);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): string | null {
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
    if (typeof Buffer !== 'undefined') return Buffer.from(padded, 'base64').toString('utf8');
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function encodeSignatureMarker(data: SignatureBlockData): string {
  const payload = { n: data.signerName, r: data.signerRole, d: data.signedDate, p: data.signedPlace, s: data.status, m: data.captureMode, w: data.width };
  return `${MARKER_PREFIX}${toBase64Url(JSON.stringify(payload))}`;
}

export function decodeSignatureMarker(marker: string): Partial<SignatureBlockData> | null {
  const idx = marker.indexOf(MARKER_PREFIX);
  if (idx < 0) return null;
  const json = fromBase64Url(marker.slice(idx + MARKER_PREFIX.length).split(/\s+/)[0] ?? '');
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    return {
      signerName: typeof parsed.n === 'string' ? parsed.n : '',
      signerRole: typeof parsed.r === 'string' ? parsed.r : '',
      signedDate: typeof parsed.d === 'string' ? parsed.d : '',
      signedPlace: typeof parsed.p === 'string' ? parsed.p : '',
      status: parsed.s === 'approved' || parsed.s === 'pending' ? parsed.s : 'signed',
      captureMode: parsed.m === 'upload' || parsed.m === 'typed' ? parsed.m : 'draw',
      width: typeof parsed.w === 'number' ? parsed.w : 50,
    };
  } catch {
    return null;
  }
}

function readAttr(tag: string, name: string): string {
  const m = new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return decodeHtmlEntities(m?.[1] ?? m?.[2] ?? '');
}

function parseSummaryFallback(paragraphs: string[]): Partial<SignatureBlockData> | null {
  const summary = paragraphs.find((p) => /^\[(Signed|Approved|Pending)\]\s*/i.test(p));
  const m = summary ? /^\[(Signed|Approved|Pending)\]\s*(.+)$/i.exec(summary) : null;
  if (!summary || !m) return null;
  const status = m[1].toLowerCase() as SignatureStatus;
  const [namePart, rolePart = ''] = m[2].split(/\s+—\s+/);
  const rest = paragraphs[paragraphs.indexOf(summary) + 1] ?? '';
  const parts = rest ? rest.split(/\s+·\s+/) : [];
  const signedPlace = parts.length > 1 ? parts[0] : '';
  const signedDate = parts.length > 1 ? parts[1] : parts[0] ?? '';
  return { status, signerName: namePart.trim(), signerRole: rolePart.trim(), signedPlace: signedPlace.trim(), signedDate: signedDate.trim() };
}

export function restoreDocxSignatureHtml(html: string): string {
  return html.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (full, inner: string) => {
    if (/<table\b/i.test(inner)) return full;
    const imgMatch = /<img\b[^>]*>/i.exec(inner);
    if (imgMatch) {
      const meta = decodeSignatureMarker(readAttr(imgMatch[0], 'alt'));
      if (meta) return buildSignatureBlockHtml({ ...meta, src: readAttr(imgMatch[0], 'src') });
    }
    const texts = [...inner.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '')).trim());
    if (texts[0] === SIGNATURE_PENDING_LINE) {
      const fallback = parseSummaryFallback(texts.slice(1));
      if (fallback) return buildSignatureBlockHtml({ ...fallback, status: fallback.status ?? 'pending' });
    }
    return full;
  });
}

export function serializeSignatureOdt(
  node: TipTapNode,
  paragraphRegistry: ParagraphStyleRegistry,
  contentWidthMm: number,
  pictures: EmbeddedPicture[],
): string[] {
  const data = normalizeSignatureData(node.attrs);
  const marker = encodeSignatureMarker(data);
  const bodyStyle = paragraphRegistry.getStyleName('Text_20_body', { textAlign: 'left' });
  const parts: string[] = [];
  const decoded = data.src ? decodeDataUriImage(data.src) : null;
  if (decoded && decoded.type === 'png') {
    const picIndex = pictures.length + 1;
    const href = `Pictures/signature-${picIndex}.png`;
    pictures.push({ href, mime: 'image/png', data: decoded.data });
    const imgWidthMm = ((contentWidthMm * data.width) / 100).toFixed(2);
    const imgHeightMm = (((contentWidthMm * data.width) / 100) * pictureRatio(decoded.data, 'png')).toFixed(2);
    parts.push(`<text:p text:style-name="${bodyStyle}"><draw:frame draw:style-name="FrameImage" draw:name="${escapeXml(data.signerName || `Signature${picIndex}`)}" text:anchor-type="as-char" svg:width="${imgWidthMm}mm" svg:height="${imgHeightMm}mm"><draw:image xlink:href="${href}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/><svg:title>${escapeXml(data.signerName || 'Signature')}</svg:title><svg:desc>${escapeXml(marker)}</svg:desc></draw:frame></text:p>`);
  }
  parts.push(`<text:p text:style-name="${bodyStyle}">${encodeOdfText(formatSignatureSummaryLine(data))}</text:p>`);
  const placeDate = formatSignaturePlaceDateLine(data);
  if (placeDate) {
    parts.push(`<text:p text:style-name="${paragraphRegistry.getStyleName('P_caption', { textAlign: 'left' })}">${encodeOdfText(placeDate)}</text:p>`);
  }
  return [`<text:section text:name="${escapeXml(marker)}">${parts.join('')}</text:section>`];
}

export async function restoreOdtSignatureSection(
  sectionNode: XmlNode,
  resolveImageDataUri: (href: string) => Promise<string>,
): Promise<string | null> {
  let meta = decodeSignatureMarker(sectionNode.attrs['text:name'] ?? '');
  let src = '';
  for (const child of sectionNode.children) {
    if (typeof child === 'string' || child.tag !== 'text:p') continue;
    const frame = findChild(child, 'draw:frame');
    if (!frame) continue;
    const desc = findChild(frame, 'svg:desc');
    if (!meta && desc) meta = decodeSignatureMarker(extractXmlText(desc));
    const href = findChild(frame, 'draw:image')?.attrs['xlink:href'] ?? '';
    if (href) src = await resolveImageDataUri(href);
  }
  return meta ? buildSignatureBlockHtml({ ...meta, src }) : null;
}

export function serializeSignatureMarkdown(raw: Record<string, unknown> | undefined): string {
  return buildSignatureBlockHtml(raw);
}
