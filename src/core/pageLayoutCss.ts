import type React from 'react';
import {
  normalizePageBorder,
  normalizePageColumns,
  normalizePageWatermark,
} from './pageLayout';
import type { PageSetup, PageWatermark } from '../types/document';

/** CSS style for multi-column text flow inside `.ow-sheet-body` / `.ow-page-body`. */
export function pageColumnsBodyStyle(pageSetup: PageSetup): React.CSSProperties | undefined {
  const cols = normalizePageColumns(pageSetup.columns);
  if (!cols || cols.count <= 1) return undefined;
  return {
    columnCount: cols.count,
    columnGap: `${cols.gapMm}mm`,
    columnRule: cols.divider ? '1px solid #cbd5e1' : 'none',
  };
}

/** CSS border and optional paper tint for `.ow-sheet` and `.ow-page-card`. */
export function pageBorderSurfaceStyle(pageSetup: PageSetup): React.CSSProperties | undefined {
  const pb = normalizePageBorder(pageSetup.pageBorder);
  if (!pb) return undefined;
  return {
    border: `${pb.widthPt}pt ${pb.style} ${pb.color}`,
    ...(pb.tint ? { backgroundColor: pb.tint } : {}),
  };
}

/** Validated watermark payload ready for overlay rendering, or null when inactive. */
export function pageWatermarkData(pageSetup: PageSetup): PageWatermark | null {
  return normalizePageWatermark(pageSetup.watermark) ?? null;
}
