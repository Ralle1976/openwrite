import { AlignmentType, BorderStyle, ImageRun, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import type { TipTapNode } from '../../types/document';
import { decodeDataUriImage, pictureRatio, pictureWidthPx } from '../imageGeometry';
import {
  SIGNATURE_PENDING_LINE,
  encodeSignatureMarker,
  formatSignaturePlaceDateLine,
  formatSignatureSummaryLine,
  normalizeSignatureData,
} from '../signatureRoundTrip';

/** Convert a `signatureBlock` node into a styled OOXML approval card table. */
export function convertSignatureDocxBlocks(node: TipTapNode, textWidthTwips: number): Table[] {
  const data = normalizeSignatureData(node.attrs);
  const decoded = data.src ? decodeDataUriImage(data.src) : null;
  const cellChildren: Paragraph[] = [];
  if (decoded && decoded.type === 'png') {
    const widthPx = Math.max(120, pictureWidthPx(data.width, Math.round(textWidthTwips / 15)));
    const heightPx = Math.max(36, Math.round(widthPx * pictureRatio(decoded.data, 'png')));
    cellChildren.push(new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { before: 40, after: 80 },
      children: [new ImageRun({ type: 'png', data: decoded.data, transformation: { width: widthPx, height: heightPx }, altText: { title: data.signerName || 'Signature', description: encodeSignatureMarker(data), name: 'OpenWriteSignature' } })],
    }));
  } else {
    cellChildren.push(new Paragraph({ spacing: { before: 80, after: 60 }, children: [new TextRun({ text: SIGNATURE_PENDING_LINE, color: '8A8F99' })] }));
  }
  cellChildren.push(new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: formatSignatureSummaryLine(data), bold: true, size: 20, color: '1C1917' })] }));
  const placeDate = formatSignaturePlaceDateLine(data);
  if (placeDate) cellChildren.push(new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: placeDate, size: 18, color: '525866' })] }));
  const cardTwips = Math.max(3200, Math.round(((textWidthTwips > 0 ? textWidthTwips : 9638) * data.width) / 100));
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'D5DBE4' };
  return [new Table({
    width: { size: cardTwips, type: WidthType.DXA },
    rows: [new TableRow({ children: [new TableCell({ width: { size: cardTwips, type: WidthType.DXA }, shading: { fill: 'FAFBFD' }, borders: { top: border, bottom: border, left: border, right: border }, margins: { top: 140, bottom: 140, left: 180, right: 180 }, children: cellChildren })] })],
  })];
}
