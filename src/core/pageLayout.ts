/**
 * Page Layout Pro extensions: multi-column, watermark, page border/tint.
 *
 * Extends PageSetup with optional layout features while keeping the base
 * PageSetup backward compatible. All validators reject foreign values.
 */

import type { PageSetup } from '../types/document';

export interface PageColumns {
  count: 1 | 2 | 3;
  gapMm: number;
  divider: boolean;
}

export interface PageWatermark {
  text: string;
  angle: number;
  opacity: number;
  color: string;
}

export interface PageBorder {
  style: 'solid' | 'dashed' | 'dotted';
  widthPt: number;
  color: string;
  tint?: string;
}

const COLUMNS_COUNT = [1, 2, 3] as const;
const GAP_MM_MIN = 0;
const GAP_MM_MAX = 20;
const WATERMARK_ANGLE_MIN = -180;
const WATERMARK_ANGLE_MAX = 180;
const WATERMARK_OPACITY_MIN = 0;
const WATERMARK_OPACITY_MAX = 1;
const BORDER_WIDTH_MIN = 0.25;
const BORDER_WIDTH_MAX = 12;
const BORDER_STYLES = ['solid', 'dashed', 'dotted'] as const;
const COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function normalizePageColumns(value: unknown): PageColumns | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as Record<string, unknown>;
  const count = typeof v.count === 'number' ? v.count : 1;
  const gapMm = typeof v.gapMm === 'number' ? v.gapMm : 6;
  const divider = typeof v.divider === 'boolean' ? v.divider : false;

  if (!COLUMNS_COUNT.includes(count as 1 | 2 | 3)) return undefined;
  if (!Number.isFinite(gapMm) || gapMm < GAP_MM_MIN || gapMm > GAP_MM_MAX) return undefined;
  if (typeof divider !== 'boolean') return undefined;

  return { count: count as 1 | 2 | 3, gapMm: Math.round(gapMm), divider };
}

export function normalizePageWatermark(value: unknown): PageWatermark | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as Record<string, unknown>;
  const text = typeof v.text === 'string' ? v.text.trim() : '';
  const angle = typeof v.angle === 'number' ? v.angle : 45;
  const opacity = typeof v.opacity === 'number' ? v.opacity : 0.15;
  const color = typeof v.color === 'string' ? v.color.toLowerCase() : '#999999';

  if (!text) return undefined;
  if (!Number.isFinite(angle) || angle < WATERMARK_ANGLE_MIN || angle > WATERMARK_ANGLE_MAX) return undefined;
  if (!Number.isFinite(opacity) || opacity < WATERMARK_OPACITY_MIN || opacity > WATERMARK_OPACITY_MAX) return undefined;
  if (!COLOR_RE.test(color)) return undefined;

  return {
    text: text.slice(0, 200),
    angle: Math.round(angle),
    opacity: Math.round(opacity * 100) / 100,
    color,
  };
}

export function normalizePageBorder(value: unknown): PageBorder | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as Record<string, unknown>;
  const style = typeof v.style === 'string' ? v.style : 'solid';
  const widthPt = typeof v.widthPt === 'number' ? v.widthPt : 0.75;
  const color = typeof v.color === 'string' ? v.color.toLowerCase() : '#000000';
  const tint = typeof v.tint === 'string' ? v.tint.toLowerCase() : undefined;

  if (!BORDER_STYLES.includes(style as 'solid' | 'dashed' | 'dotted')) return undefined;
  if (!Number.isFinite(widthPt) || widthPt < BORDER_WIDTH_MIN || widthPt > BORDER_WIDTH_MAX) return undefined;
  if (!COLOR_RE.test(color)) return undefined;
  if (tint !== undefined && !COLOR_RE.test(tint)) return undefined;

  return {
    style: style as 'solid' | 'dashed' | 'dotted',
    widthPt: Math.round(widthPt * 4) / 4,
    color,
    ...(tint ? { tint } : {}),
  };
}

export function normalizePageLayout(pageSetup: Partial<PageSetup>): Partial<PageSetup> {
  const result: Partial<PageSetup> = {};
  if (pageSetup.columns !== undefined) {
    const cols = normalizePageColumns(pageSetup.columns);
    if (cols) result.columns = cols;
  }
  if (pageSetup.watermark !== undefined) {
    const wm = normalizePageWatermark(pageSetup.watermark);
    if (wm) result.watermark = wm;
  }
  if (pageSetup.pageBorder !== undefined) {
    const pb = normalizePageBorder(pageSetup.pageBorder);
    if (pb) result.pageBorder = pb;
  }
  return result;
}

export function getDefaultColumns(): PageColumns {
  return { count: 1, gapMm: 6, divider: false };
}

export function getDefaultWatermark(): PageWatermark | undefined {
  return undefined;
}

export function getDefaultPageBorder(): PageBorder | undefined {
  return undefined;
}