/**
 * Link annotations of the PDF writer.
 *
 * Turns the links the drawing pass collects into the annotation dictionaries
 * of the PDF file.
 */
import { formatNumber } from '../writer';
import { pdfLiteralString } from '../fonts';
import { type PdfInternalLink, type PdfLink } from '../draw';

/** A web address as the 7-bit ASCII a PDF URI action is made of. */
export function asciiUri(url: string): string {
  let out = '';
  for (const char of url) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0x21 && code <= 0x7e) {
      out += char;
    } else {
      const bytes = new TextEncoder().encode(char);
      out += Array.from(bytes, (byte) => `%${byte.toString(16).padStart(2, '0')}`).join('');
    }
  }
  return out;
}

/** A link of a page as a link annotation: a rectangle without a border that opens the address. */
export function linkAnnotation(link: PdfLink, pageHeight: number): string {
  const rect = [
    link.x1,
    pageHeight - link.bottom,
    link.x2,
    pageHeight - link.top,
  ].map(formatNumber);
  return (
    `<< /Type /Annot /Subtype /Link /Rect [${rect.join(' ')}] /Border [0 0 0] ` +
    `/A << /S /URI /URI (${pdfLiteralString(asciiUri(link.href))}) >> >>`
  );
}

/** An internal page-jump link annotation targeting another page in the same PDF. */
export function internalLinkAnnotation(
  link: PdfInternalLink,
  targetPageObjectNumber: number,
  pageHeight: number,
): string {
  const rect = [
    link.x1,
    pageHeight - link.bottom,
    link.x2,
    pageHeight - link.top,
  ].map(formatNumber);
  return (
    `<< /Type /Annot /Subtype /Link /Rect [${rect.join(' ')}] /Border [0 0 0] ` +
    `/Dest [${targetPageObjectNumber} 0 R /XYZ ${formatNumber(link.targetLeft)} ` +
    `${formatNumber(link.targetTop)} null] >>`
  );
}
