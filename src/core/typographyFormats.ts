/**
 * Conversions between the editor's typography values and the formats the
 * exporters write.
 *
 * OOXML counts font sizes in half-points and line spacing in 240ths of a
 * line; ODF writes points and percent. Keeping the arithmetic here means the
 * codecs stay readable and the conversions can be tested on their own.
 */

import { normalizeFontSize, normalizeLineHeight } from './typography';

export { DOCX_LINE_UNIT } from './typography';

/** OOXML stores font sizes in half-points. */
export function docxFontSizeHalfPoints(points: number): number {
  return Math.round(points * 2);
}

/** OOXML stores colours without the leading hash, in upper case. */
export function docxColorValue(color: string): string {
  return color.replace('#', '').toUpperCase();
}

/** Convert a line-height multiplier into the OOXML 240ths-of-a-line unit. */
export function docxLineSpacing(lineHeight: number): number {
  return Math.round(lineHeight * 240);
}

/** Convert OOXML 240ths-of-a-line back into a multiplier. */
export function docxLineSpacingToLineHeight(value: number): number | null {
  return normalizeLineHeight(value / 240);
}

/** ODF writes font sizes in points and line heights in percent. */
export function odtFontSize(points: number): string {
  return `${points}pt`;
}

export function odtLineHeight(lineHeight: number): string {
  return `${Math.round(lineHeight * 100)}%`;
}

/** Read an ODF font size ("14pt") into points. */
export function parseOdtFontSize(raw: string | undefined): number | null {
  if (!raw) return null;
  const match = /^(-?\d+(?:\.\d+)?)\s*pt$/i.exec(raw.trim());
  return match ? normalizeFontSize(Number.parseFloat(match[1])) : null;
}

/** Read an ODF line height ("150%") into a multiplier. */
export function parseOdtLineHeight(raw: string | undefined): number | null {
  if (!raw) return null;
  const match = /^(-?\d+(?:\.\d+)?)\s*%$/.exec(raw.trim());
  return match ? normalizeLineHeight(Number.parseFloat(match[1]) / 100) : null;
}
