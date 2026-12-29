export const DEFAULT_IMAGE_WIDTH_PCT = 75;
export const MIN_IMAGE_WIDTH_PCT = 15;
export const MAX_IMAGE_WIDTH_PCT = 100;

/**
 * Clamp an image width attribute into the supported percentage range.
 * Non-numeric attributes (e.g. `width="wide"` from an imported document) fall back
 * to the default instead of leaking `NaN` into export geometry.
 */
export function clampImageWidthPercent(
  raw: unknown,
  fallback: number = DEFAULT_IMAGE_WIDTH_PCT,
): number {
  const parsed =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string'
        ? Number.parseFloat(raw)
        : Number.NaN;
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(MAX_IMAGE_WIDTH_PCT, Math.max(MIN_IMAGE_WIDTH_PCT, parsed));
}

/**
 * Alt text as text. TipTap's default attribute parser reads `alt="2024"` or
 * `alt="true"` back as a number or boolean, and sessions saved that way still
 * carry one; anything that is not text is dropped.
 */
export function readAltText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : '';
}
