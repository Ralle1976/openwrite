import React from 'react';
import { pageWatermarkData } from '../core/pageLayoutCss';
import type { PageSetup } from '../types/document';

interface PageWatermarkOverlayProps {
  pageSetup: PageSetup;
}

/** Non-interactive diagonal watermark rendered inside Write mode and Paged Preview sheets. */
export const PageWatermarkOverlay: React.FC<PageWatermarkOverlayProps> = ({ pageSetup }) => {
  const wm = pageWatermarkData(pageSetup);
  if (!wm) return null;

  return (
    <div
      className="ow-page-watermark"
      aria-hidden="true"
      style={{
        color: wm.color,
        opacity: wm.opacity,
        transform: `translate(-50%, -50%) rotate(${wm.angle}deg)`,
      }}
    >
      {wm.text}
    </div>
  );
};
