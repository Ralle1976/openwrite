/**
 * Signature & Approval Block layout and drawing for PDF export.
 *
 * Draws a hairline approval card with a status badge, embedded PNG signature
 * (when available) or crisp vector ink strokes, signature baseline, and signer
 * metadata in exact PDF page coordinates.
 */
import type { TipTapNode } from '../../../types/document';
import { formatSignatureBadge, formatSignaturePlaceDateLine, normalizeSignatureData, type SignatureStatus } from '../../signatureRoundTrip';
import type { DrawContext } from '../draw';
import { fontResourceKey, measureText, type PdfFontStyle } from '../fonts';
import type { LaidBlock, LaidImage } from '../layout';
import { hexToPdfColor } from '../writer';

export interface LaidSignature {
  width: number;
  height: number;
  imageBoxHeight: number;
  signerName: string;
  signerRole: string;
  placeDate: string;
  status: SignatureStatus;
  captureMode: 'draw' | 'upload' | 'typed';
  hasSrc: boolean;
  image?: LaidImage;
}

const BADGE_COLORS: Record<SignatureStatus, { fill: string; border: string; text: string }> = {
  signed: { fill: '#EAF3EF', border: '#1F5E4B', text: '#1F5E4B' },
  approved: { fill: '#EEF2FF', border: '#1D4ED8', text: '#1D4ED8' },
  pending: { fill: '#FEF3C7', border: '#A14908', text: '#A14908' },
};

const CARD_PAD_X = 12;
const CARD_PAD_Y = 10;

export function layoutSignatureBlock(
  node: TipTapNode,
  contentWidth: number,
  images: Map<string, LaidImage>,
): Extract<LaidBlock, { kind: 'signature' }> {
  const data = normalizeSignatureData(node.attrs);
  const image = data.src ? images.get(data.src) : undefined;
  const cardWidth = Math.max(190, Math.min(contentWidth, (contentWidth * data.width) / 100));
  const innerWidth = Math.max(120, cardWidth - CARD_PAD_X * 2);
  let imageBoxHeight = 46;
  if (image && image.width > 0 && image.height > 0) {
    const ratio = image.height / image.width;
    imageBoxHeight = Math.max(36, Math.min(76, innerWidth * ratio));
  }
  const placeDate = formatSignaturePlaceDateLine(data);
  const metaHeight = placeDate ? 34 : 22;
  const height = CARD_PAD_Y * 2 + imageBoxHeight + 10 + metaHeight;
  return {
    kind: 'signature',
    spaceBefore: 10,
    spaceAfter: 10,
    signature: {
      width: cardWidth,
      height,
      imageBoxHeight,
      signerName: data.signerName || 'Signer',
      signerRole: data.signerRole,
      placeDate,
      status: data.status,
      captureMode: data.captureMode,
      hasSrc: Boolean(data.src),
      image,
    },
  };
}

function drawVectorInkStamp(
  context: DrawContext,
  x: number,
  y: number,
  width: number,
  height: number,
  sig: LaidSignature,
): void {
  const { stream } = context;
  const ink = hexToPdfColor('#1C1917');
  const baselineY = y + height - 6;
  if (sig.status === 'pending' && !sig.hasSrc) {
    stream.strokeLine(x, baselineY, x + Math.min(120, width), baselineY, hexToPdfColor('#94A3B8'), 0.6, [3, 3]);
    return;
  }
  const span = Math.min(128, width * 0.72);
  const midY = y + height * 0.48;
  const points: Array<[number, number]> = [
    [x + 4, midY + 4],
    [x + span * 0.14, y + height * 0.25],
    [x + span * 0.26, midY + 7],
    [x + span * 0.42, y + height * 0.22],
    [x + span * 0.56, midY + 5],
    [x + span * 0.72, midY - 4],
    [x + span * 0.92, midY + 2],
  ];
  for (let i = 0; i < points.length - 1; i += 1) {
    stream.strokeLine(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], ink, 1.15);
  }
}

export function drawSignatureBlock(
  context: DrawContext,
  sig: LaidSignature,
  top: number,
  areaLeft: number,
  _areaWidth: number,
): void {
  const { stream } = context;
  const cardX = areaLeft;
  const cardW = sig.width;
  const cardH = sig.height;

  // Card background and hairline border.
  stream.fillRect(cardX, top, cardW, cardH, hexToPdfColor('#FAFBFD'));
  stream.strokeRect(cardX, top, cardW, cardH, hexToPdfColor('#D5DBE4'), 0.75);

  // Status badge pill at top-right.
  const badgeText = formatSignatureBadge(sig.status).toUpperCase();
  const badgeStyle: PdfFontStyle = { family: 'sans', bold: true, italic: false };
  const badgeFont = fontResourceKey(badgeStyle);
  const badgeTextW = measureText(badgeText, badgeStyle, 7.5);
  const badgeW = badgeTextW + 12;
  const badgeH = 14;
  const badgeX = cardX + cardW - CARD_PAD_X - badgeW;
  const badgeY = top + CARD_PAD_Y;
  const palette = BADGE_COLORS[sig.status];
  stream.fillRect(badgeX, badgeY, badgeW, badgeH, hexToPdfColor(palette.fill));
  stream.strokeRect(badgeX, badgeY, badgeW, badgeH, hexToPdfColor(palette.border), 0.5);
  stream.drawText(badgeX + 6, badgeY + 10, badgeText, badgeFont, 7.5, hexToPdfColor(palette.text));

  // Signature visual area (embedded image when rasterized, else vector ink stamp).
  const mediaX = cardX + CARD_PAD_X;
  const mediaY = top + CARD_PAD_Y;
  const mediaW = Math.max(80, cardW - CARD_PAD_X * 2 - badgeW - 8);
  const imageName = sig.image?.data ? context.images.get(sig.image.src) : undefined;
  if (imageName && sig.image && sig.image.width > 0 && sig.image.height > 0) {
    const scale = Math.min(mediaW / sig.image.width, sig.imageBoxHeight / sig.image.height);
    const drawW = sig.image.width * scale;
    const drawH = sig.image.height * scale;
    stream.drawImage(imageName, mediaX, mediaY + (sig.imageBoxHeight - drawH) / 2, drawW, drawH);
  } else {
    drawVectorInkStamp(context, mediaX, mediaY, mediaW, sig.imageBoxHeight, sig);
  }

  // Baseline divider.
  const lineY = top + CARD_PAD_Y + sig.imageBoxHeight + 3;
  stream.strokeLine(cardX + CARD_PAD_X, lineY, cardX + cardW - CARD_PAD_X, lineY, hexToPdfColor('#BCC5D3'), 0.6);

  // Signer metadata footer.
  const nameStyle: PdfFontStyle = { family: 'sans', bold: true, italic: false };
  const nameLine = sig.signerRole ? `${sig.signerName} — ${sig.signerRole}` : sig.signerName;
  stream.drawText(cardX + CARD_PAD_X, lineY + 13, nameLine, fontResourceKey(nameStyle), 9.5, hexToPdfColor('#1C1917'));
  if (sig.placeDate) {
    const metaStyle: PdfFontStyle = { family: 'sans', bold: false, italic: false };
    stream.drawText(cardX + CARD_PAD_X, lineY + 25, sig.placeDate, fontResourceKey(metaStyle), 8, hexToPdfColor('#525866'));
  }
}
