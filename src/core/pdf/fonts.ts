/**
 * Font metrics and text encoding for the PDF writer.
 *
 * The PDF uses the base-14 fonts of the PDF specification, so nothing has to
 * be embedded and the file stays small. Every width is the AFM width of the
 * character in units of 1/1000 em, which is what the line breaker needs.
 */

export type PdfFontFamily = 'sans' | 'serif' | 'mono';

export interface PdfFontStyle {
  family: PdfFontFamily;
  bold: boolean;
  italic: boolean;
}

const HELVETICA = `278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278
556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556
1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778
667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556
333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556
556 556 333 500 278 556 500 722 500 500 500 334 260 334 584`;

const HELVETICA_BOLD = `278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278
556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611
975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778
667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556
333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611
611 611 389 556 333 611 556 778 556 556 500 389 280 389 584`;

const TIMES_ROMAN = `250 333 408 500 500 833 778 180 333 333 500 564 250 333 250 278
500 500 500 500 500 500 500 500 500 500 278 278 564 564 564 444
921 722 667 667 722 611 556 722 722 333 389 722 611 889 722 722
556 722 667 556 611 722 722 944 722 722 611 333 278 333 469 500
333 444 500 444 500 444 333 500 500 278 278 500 278 778 500 500
500 500 333 389 278 500 500 722 500 500 444 480 200 480 541`;

const TIMES_BOLD = `250 333 555 500 500 1000 833 278 333 333 500 570 250 333 250 278
500 500 500 500 500 500 500 500 500 500 333 333 570 570 570 500
930 722 667 722 722 667 611 778 778 389 500 778 667 944 722 778
611 778 722 556 667 722 722 1000 722 722 667 333 278 333 581 500
333 500 556 444 556 444 333 500 556 278 333 556 278 833 556 500
556 556 444 389 333 556 500 722 500 500 444 394 220 394 520`;

function parseWidths(table: string): number[] {
  return table.split(/\s+/).filter(Boolean).map((value) => Number.parseInt(value, 10));
}

const WIDTHS: Record<PdfFontFamily, { regular: number[]; bold: number[] }> = {
  sans: { regular: parseWidths(HELVETICA), bold: parseWidths(HELVETICA_BOLD) },
  serif: { regular: parseWidths(TIMES_ROMAN), bold: parseWidths(TIMES_BOLD) },
  mono: { regular: [], bold: [] },
};

/** The base-14 font names, in the order the PDF resource dictionary lists them. */
export const PDF_FONT_NAMES: Record<PdfFontFamily, { regular: string; bold: string; italic: string }> = {
  sans: { regular: 'Helvetica', bold: 'Helvetica-Bold', italic: 'Helvetica-Oblique' },
  serif: { regular: 'Times-Roman', bold: 'Times-Bold', italic: 'Times-Italic' },
  mono: { regular: 'Courier', bold: 'Courier-Bold', italic: 'Courier-Oblique' },
};

/** The resource key and the base-14 name of every font the exporter uses. */
export const PDF_FONT_RESOURCES: Record<string, string> = {
  H: 'Helvetica',
  'H-Bold': 'Helvetica-Bold',
  'H-Oblique': 'Helvetica-Oblique',
  'H-BoldOblique': 'Helvetica-BoldOblique',
  T: 'Times-Roman',
  'T-Bold': 'Times-Bold',
  'T-Oblique': 'Times-Italic',
  'T-BoldOblique': 'Times-BoldItalic',
  C: 'Courier',
  'C-Bold': 'Courier-Bold',
  'C-Oblique': 'Courier-Oblique',
  'C-BoldOblique': 'Courier-BoldOblique',
};

/** The resource key of a style inside the page resources. */
export function fontResourceKey(style: PdfFontStyle): string {
  const prefix = style.family === 'sans' ? 'H' : style.family === 'serif' ? 'T' : 'C';
  if (style.bold && style.italic) return `${prefix}-BoldOblique`;
  if (style.bold) return `${prefix}-Bold`;
  if (style.italic) return `${prefix}-Oblique`;
  return prefix;
}

/** The width of one character in units of 1/1000 em. */
export function charWidth(style: PdfFontStyle, char: string): number {
  if (style.family === 'mono') return 600;
  const code = char.charCodeAt(0);
  const table = style.bold ? WIDTHS[style.family].bold : WIDTHS[style.family].regular;
  if (code >= 32 && code <= 126) return table[code - 32];

  // Accented letters are as wide as the letter they are built from.
  const base = BASE_LETTER[char];
  if (base) {
    const baseCode = base.charCodeAt(0);
    if (baseCode >= 32 && baseCode <= 126) return table[baseCode - 32];
  }
  return style.bold ? 556 : 500;
}

/** The width of a text in points for the given font size. */
export function measureText(text: string, style: PdfFontStyle, size: number): number {
  let total = 0;
  for (const char of text) {
    total += charWidth(style, char);
  }
  return (total * size) / 1000;
}

/** Letters that are drawn like the letter without its diacritics. */
const BASE_LETTER: Record<string, string> = {
  'á': 'a', 'à': 'a', 'â': 'a', 'ä': 'a', 'ã': 'a', 'å': 'a',
  'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e',
  'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i',
  'ó': 'o', 'ò': 'o', 'ô': 'o', 'ö': 'o', 'õ': 'o',
  'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u',
  'ñ': 'n', 'ç': 'c', 'ý': 'y', 'ÿ': 'y',
  'Á': 'A', 'À': 'A', 'Â': 'A', 'Ä': 'A', 'Å': 'A',
  'É': 'E', 'È': 'E', 'Ê': 'E', 'Ë': 'E',
  'Í': 'I', 'Ì': 'I', 'Î': 'I', 'Ï': 'I',
  'Ó': 'O', 'Ò': 'O', 'Ô': 'O', 'Ö': 'O',
  'Ú': 'U', 'Ù': 'U', 'Û': 'U', 'Ü': 'U',
  'Ñ': 'N', 'Ç': 'C', 'Ý': 'Y',
  '„': '"', '“': '"', '”': '"', '‘': "'", '’': "'",
  '–': '-', '—': '-', '…': '.', '•': '*',
};

/** The Unicode characters WinAnsiEncoding places in the range 0x80 to 0x9F. */
const WINANSI_SPECIALS: Record<string, number> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85,
  '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a,
  '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92,
  '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97,
  '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c,
  'ž': 0x9e, 'Ÿ': 0x9f,
};

/** Map a text to the bytes of WinAnsiEncoding. */
export function toWinAnsiBytes(text: string): number[] {
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 63;
    if (code >= 32 && code <= 126) {
      bytes.push(code);
    } else if (code >= 0xa0 && code <= 0xff) {
      bytes.push(code);
    } else if (WINANSI_SPECIALS[char] !== undefined) {
      bytes.push(WINANSI_SPECIALS[char]);
    } else {
      bytes.push(0x3f); // '?'
    }
  }
  return bytes;
}

/** Escape a text for a PDF literal string and encode it as WinAnsi. */
export function pdfLiteralString(text: string): string {
  let out = '';
  for (const byte of toWinAnsiBytes(text)) {
    const char = String.fromCharCode(byte);
    if (char === '(' || char === ')' || char === '\\') {
      out += `\\${char}`;
    } else if (byte < 32) {
      out += `\\${byte.toString(8).padStart(3, '0')}`;
    } else {
      out += char;
    }
  }
  return out;
}

const hex16 = (code: number): string => code.toString(16).padStart(4, '0');

/**
 * A text outside the page content — the title of the file, the title of a
 * bookmark — as a PDF string.
 *
 * A reader decodes a plain string of the file by a table of its own, and for
 * the codes of the typographic signs those tables disagree — a title written
 * as WinAnsi came out garbled. So a text that is not plain ASCII is written as
 * a UTF-16 string, which every reader decodes alike.
 */
export function pdfTextString(text: string): string {
  if (/^[\x20-\x7e]*$/.test(text)) return `(${pdfLiteralString(text)})`;
  const units = ['FEFF'];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code > 0xffff) {
      units.push(hex16(0xd800 + ((code - 0x10000) >> 10)), hex16(0xdc00 + ((code - 0x10000) & 0x3ff)));
    } else {
      units.push(hex16(code));
    }
  }
  return `<${units.join('')}>`;
}
