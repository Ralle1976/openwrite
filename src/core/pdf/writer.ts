/**
 * A small PDF 1.4 writer: objects, streams, the cross reference table and the
 * content stream operators the exporter needs.
 *
 * The writer knows nothing about the document — it only knows how to put
 * objects into a file and how to write the drawing operators.
 */
import { pdfLiteralString } from './fonts';

/**
 * The bytes of a string of the PDF file.
 *
 * A text of the file is ASCII or already carries one byte per character —
 * `pdfLiteralString` has turned it into WinAnsi — so the code of a character
 * is its byte. A UTF-8 encoder would write an accented letter as two.
 */
export function pdfBytes(text: string): Uint8Array {
  return Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff);
}

export interface PdfColor {
  r: number;
  g: number;
  b: number;
}

/** Turn a `#rrggbb` string into a PDF colour. */
export function hexToPdfColor(hex: string): PdfColor {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const int = Number.parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(int)) return { r: 0, g: 0, b: 0 };
  return { r: ((int >> 16) & 0xff) / 255, g: ((int >> 8) & 0xff) / 255, b: (int & 0xff) / 255 };
}

/** A coordinate of the file, cut to two decimals. */
export function formatNumber(value: number): string {
  return (Math.round(value * 100) / 100).toString();
}

/** Collects the objects of a PDF file and writes them with a cross reference table. */
export class PdfWriter {
  private readonly objects: Uint8Array[] = [];

  /** Add an object and return its number. */
  add(body: string): number {
    this.objects.push(pdfBytes(body));
    return this.objects.length;
  }

  /** Reserve an object number; the body is filled in later with `set`. */
  reserve(): number {
    this.objects.push(pdfBytes(''));
    return this.objects.length;
  }

  /** Fill in the body of a reserved object. */
  set(number: number, body: string): void {
    this.objects[number - 1] = pdfBytes(body);
  }

  /** Add a stream object; the stream data is written as raw bytes. */
  addStream(dictionary: string, data: Uint8Array): number {
    const header = pdfBytes(`<< ${dictionary} /Length ${data.length} >>\nstream\n`);
    const footer = pdfBytes('\nendstream');
    this.objects.push(concat([header, data, footer]));
    return this.objects.length;
  }

  /** Write the file: header, objects, cross reference table and trailer. */
  build(rootObject: number, infoObject: number): Uint8Array {
    const header = pdfBytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const chunks: Uint8Array[] = [header];
    const offsets: number[] = [];
    let cursor = header.length;

    this.objects.forEach((body, index) => {
      offsets.push(cursor);
      const chunk = pdfBytes(`${index + 1} 0 obj\n`);
      const end = pdfBytes('endobj\n');
      chunks.push(chunk, body, end);
      cursor += chunk.length + body.length + end.length;
    });

    const xrefOffset = cursor;
    const count = this.objects.length + 1;
    const rows: string[] = [`xref\n0 ${count}\n`, '0000000000 65535 f \n'];
    for (const offset of offsets) {
      rows.push(`${String(offset).padStart(10, '0')} 00000 n \n`);
    }

    const xref = pdfBytes(rows.join(''));
    const trailer = pdfBytes(
      `trailer\n<< /Size ${count} /Root ${rootObject} 0 R /Info ${infoObject} 0 R >>\n` +
        `startxref\n${xrefOffset}\n%%EOF\n`,
    );

    chunks.push(xref, trailer);
    return concat(chunks);
  }
}

/** Concatenate byte chunks into one array. */
export function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/**
 * The drawing operators of one page.
 *
 * The layout counts a page from its top down, so the stream takes its
 * coordinates that way and writes them as PDF coordinates, where the origin is
 * the bottom left corner and the y axis points up. A `y` is a distance from
 * the top edge of the page.
 */
export class ContentStream {
  private readonly parts: string[] = [];

  constructor(private readonly pageHeight: number) {}

  private toPdfY(y: number): number {
    return this.pageHeight - y;
  }

  /** Draw a line of text with its baseline `y` below the top edge of the page. */
  drawText(
    x: number,
    y: number,
    text: string,
    fontKey: string,
    size: number,
    color: PdfColor,
  ): void {
    if (!text) return;
    this.parts.push(
      `BT ${formatNumber(color.r)} ${formatNumber(color.g)} ${formatNumber(color.b)} rg ` +
        `/${fontKey} ${formatNumber(size)} Tf ` +
        `1 0 0 1 ${formatNumber(x)} ${formatNumber(this.toPdfY(y))} Tm ` +
        `(${pdfLiteralString(text)}) Tj ET\n`,
    );
  }

  /** Draw a centered, rotated watermark/callout text blended with white by `opacity`. */
  drawRotatedText(
    cx: number,
    cy: number,
    angleDeg: number,
    text: string,
    fontKey: string,
    size: number,
    color: PdfColor,
    opacity = 1,
    estimatedWidth = 0,
  ): void {
    if (!text) return;
    const alpha = Math.max(0.03, Math.min(1, opacity));
    const r = 1 - (1 - color.r) * alpha;
    const g = 1 - (1 - color.g) * alpha;
    const b = 1 - (1 - color.b) * alpha;
    const rad = (-angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const tx = cx - (estimatedWidth / 2) * cos + (size * 0.35) * sin;
    const ty = this.toPdfY(cy) - (estimatedWidth / 2) * sin - (size * 0.35) * cos;
    this.parts.push(
      `BT ${formatNumber(r)} ${formatNumber(g)} ${formatNumber(b)} rg ` +
        `/${fontKey} ${formatNumber(size)} Tf ` +
        `${formatNumber(cos)} ${formatNumber(sin)} ${formatNumber(-sin)} ${formatNumber(cos)} ${formatNumber(tx)} ${formatNumber(ty)} Tm ` +
        `(${pdfLiteralString(text)}) Tj ET\n`,
    );
  }

  /** Draw a filled rectangle; `y` is its top edge. */
  fillRect(x: number, y: number, width: number, height: number, color: PdfColor): void {
    this.parts.push(
      `${formatNumber(color.r)} ${formatNumber(color.g)} ${formatNumber(color.b)} rg ` +
        `${formatNumber(x)} ${formatNumber(this.toPdfY(y + height))} ${formatNumber(width)} ${formatNumber(height)} re f\n`,
    );
  }

  /** Draw the outline of a rectangle; `y` is its top edge. */
  strokeRect(
    x: number,
    y: number,
    width: number,
    height: number,
    color: PdfColor,
    lineWidth = 0.5,
    dash?: number[],
  ): void {
    const body =
      `${formatNumber(color.r)} ${formatNumber(color.g)} ${formatNumber(color.b)} RG ` +
      `${formatNumber(lineWidth)} w ` +
      `${formatNumber(x)} ${formatNumber(this.toPdfY(y + height))} ${formatNumber(width)} ${formatNumber(height)} re S\n`;
    this.parts.push(
      dash && dash.length > 0 ? `q [${dash.map(formatNumber).join(' ')}] 0 d ${body}Q\n` : body,
    );
  }

  /** Draw a single straight line. */
  strokeLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: PdfColor,
    lineWidth = 0.5,
    dash?: number[],
  ): void {
    const body =
      `${formatNumber(color.r)} ${formatNumber(color.g)} ${formatNumber(color.b)} RG ` +
      `${formatNumber(lineWidth)} w ` +
      `${formatNumber(x1)} ${formatNumber(this.toPdfY(y1))} m ${formatNumber(x2)} ${formatNumber(this.toPdfY(y2))} l S\n`;
    this.parts.push(
      dash && dash.length > 0 ? `q [${dash.map(formatNumber).join(' ')}] 0 d ${body}Q\n` : body,
    );
  }

  /** Draw an image with its top edge at `y`; `width` and `height` are the drawn size in points. */
  drawImage(name: string, x: number, y: number, width: number, height: number): void {
    this.parts.push(
      `q ${formatNumber(width)} 0 0 ${formatNumber(height)} ${formatNumber(x)} ${formatNumber(
        this.toPdfY(y + height),
      )} cm /${name} Do Q\n`,
    );
  }

  /** The raw content stream. */
  toString(): string {
    return this.parts.join('');
  }
}
