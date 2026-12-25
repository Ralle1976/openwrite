import React, { useEffect, useRef, useState } from 'react';
import { EditorContent, type Editor } from '@tiptap/react';
import { HeaderFooterBand } from './HeaderFooterBand';
import { HorizontalRuler } from './HorizontalRuler';
import { PageWatermarkOverlay } from './PageWatermarkOverlay';
import { pageBorderSurfaceStyle, pageColumnsBodyStyle } from '../core/pageLayoutCss';
import type { BandSlot } from '../hooks/useBandEditing';
import { isFirstPageBand, type EffectivePageDimensions } from '../core/pageSetup';
import type { HeaderFooterContext } from '../core/headerFooterTemplate';
import type { HeaderFooterConfig, PageSetup } from '../types/document';

interface WriteSheetProps {
  pageSetup: PageSetup;
  pageDimensions: EffectivePageDimensions;
  sheetPaddingStyle: string;
  /** Null while the band is switched off, which hides it on the page. */
  liveHeader: { left: string; right: string } | null;
  liveFooter: { left: string; right: string } | null;
  /** The bands the sheet shows: the bands of the first page. */
  liveBands: { header: HeaderFooterConfig; footer: HeaderFooterConfig };
  editor: Editor | null;
  title: string;
  /** The author of the change-tracking session, which the `{author}` token of a band shows. */
  author: string;
  zoom: number;
  /** How many pages the paged preview derives from the document. */
  totalPages: number;
  /** The one band slot of the app; null only on a print-only stack. */
  bandSlot: BandSlot | null;
  /** Whether the horizontal margin ruler renders directly above the paper sheet. */
  showRuler?: boolean;
  /** Opens Page Setup when double-clicking the horizontal ruler. */
  onOpenPageSetup?: () => void;
  /** Updates left/right page margins when dragging the ruler handles. */
  onMarginsChange?: (leftMm: number, rightMm: number) => void;
  /** Reports the automatic fit-to-width scale factor whenever it changes. */
  onFitScaleChange?: (fitScale: number) => void;
}

interface SheetMetrics {
  naturalWidth: number;
  naturalHeight: number;
  availableWidth: number;
  /** Below this width the sheet uses the whole canvas instead of the paper size. */
  narrow: boolean;
}

const NARROW_BREAKPOINT_PX = 768;

/**
 * The Write-mode sheet: the continuous page the user types on, with the
 * running header and footer bands that are edited directly on the page.
 *
 * The sheet keeps the proportions of the paper and is scaled down when the
 * window is too narrow for it — the page is never cut off and never has to be
 * scrolled sideways.
 */
export const WriteSheet: React.FC<WriteSheetProps> = ({
  pageSetup,
  pageDimensions,
  sheetPaddingStyle,
  liveHeader,
  liveFooter,
  liveBands,
  editor,
  title,
  author,
  zoom,
  totalPages,
  bandSlot,
  showRuler = true,
  onOpenPageSetup,
  onMarginsChange,
  onFitScaleChange,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const bandContext: HeaderFooterContext = {
    title,
    page: 1,
    total: totalPages,
    pageSize: pageSetup.pageSize,
    orientation: pageSetup.orientation,
    author,
  };
  const [metrics, setMetrics] = useState<SheetMetrics>({
    naturalWidth: 0,
    naturalHeight: 0,
    availableWidth: 0,
    narrow: false,
  });

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const canvas = sheet.closest('.ow-canvas-scroll');

    const measure = () => {
      const styles = canvas ? getComputedStyle(canvas) : null;
      const padding = styles
        ? Number.parseFloat(styles.paddingLeft) + Number.parseFloat(styles.paddingRight)
        : 0;
      setMetrics({
        naturalWidth: sheet.offsetWidth,
        naturalHeight: sheet.offsetHeight,
        availableWidth: canvas ? canvas.clientWidth - padding : 0,
        narrow: window.innerWidth <= NARROW_BREAKPOINT_PX,
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    if (canvas) observer.observe(canvas);
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [pageDimensions.widthMm, pageDimensions.heightMm]);

  const fitScale =
    !metrics.narrow &&
    metrics.naturalWidth > 0 &&
    metrics.availableWidth > 0 &&
    metrics.naturalWidth > metrics.availableWidth
      ? metrics.availableWidth / metrics.naturalWidth
      : 1;
  useEffect(() => {
    onFitScaleChange?.(fitScale);
  }, [fitScale, onFitScaleChange]);
  const scale = (zoom / 100) * fitScale;
  // On a narrow screen the sheet uses the whole canvas, so only the zoom
  // scales it. The scale container must not keep the paper width: the sheet's
  // `width: 100%` would resolve against it and stay as wide as the desktop
  // sheet, which the canvas then clips.
  const renderedWidth = metrics.narrow ? 0 : metrics.naturalWidth * scale;
  const renderedHeight = metrics.narrow ? 0 : metrics.naturalHeight * scale;

  return (
    <div className="ow-sheet-stage">
      {showRuler && (
        <HorizontalRuler
          widthMm={pageDimensions.widthMm}
          leftMarginMm={pageSetup.marginsMm.left}
          rightMarginMm={pageSetup.marginsMm.right}
          renderedWidthPx={renderedWidth}
          onOpenPageSetup={onOpenPageSetup}
          onMarginsChange={onMarginsChange}
        />
      )}
      <div
        className="ow-sheet-container"
        style={{
          width: renderedWidth > 0 ? `${renderedWidth}px` : undefined,
          height: renderedHeight > 0 ? `${renderedHeight}px` : undefined,
        }}
      >
      <div
        className="ow-sheet-scale"
        style={{
          transform: `scale(${scale})`,
          width: metrics.narrow
            ? '100%'
            : metrics.naturalWidth > 0
              ? `${metrics.naturalWidth}px`
              : undefined,
        }}
      >
        <div
          ref={sheetRef}
          className={`ow-sheet is-${pageSetup.pageSize.toLowerCase()} is-${pageSetup.orientation}`}
          data-has-page-border={pageSetup.pageBorder ? 'true' : undefined}
          style={{
            width: `${pageDimensions.widthMm}mm`,
            minHeight: `${pageDimensions.heightMm}mm`,
            padding: sheetPaddingStyle,
            ...pageBorderSurfaceStyle(pageSetup),
          }}
        >
          <PageWatermarkOverlay pageSetup={pageSetup} />
          {liveHeader && (
            <HeaderFooterBand
              band="header"
              firstPage={isFirstPageBand(pageSetup, 'header')}
              config={liveBands.header}
              resolved={liveHeader}
              context={bandContext}
              slot={bandSlot}
            />
          )}
          <div
            className="ow-sheet-body"
            data-columns={pageSetup.columns && pageSetup.columns.count > 1 ? String(pageSetup.columns.count) : undefined}
            style={pageColumnsBodyStyle(pageSetup)}
          >
            <EditorContent editor={editor} />
          </div>
          {liveFooter && (
            <HeaderFooterBand
              band="footer"
              firstPage={isFirstPageBand(pageSetup, 'footer')}
              config={liveBands.footer}
              resolved={liveFooter}
              context={bandContext}
              slot={bandSlot}
            />
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
