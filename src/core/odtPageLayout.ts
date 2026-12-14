/**
 * ODT export for Page Layout Pro: columns, watermark, page border.
 *
 * OpenDocument handles:
 * - Columns: style:columns on page-layout-properties with style:column children
 * - Watermark: draw:frame with draw:text-box in header (background graphic)
 * - Page border: fo:border properties on page-layout-properties
 */

import type { PageSetup, PageColumns, PageWatermark, PageBorder } from '../types/document';

/** Add column layout to page layout properties. */
export function buildOdtColumns(columns: PageColumns): string {
  if (columns.count <= 1) return '';

  const columnWidthMm = 100; // Will be calculated based on page width and gaps
  const gapMm = columns.gapMm;

  let columnsXml = `<style:columns fo:column-count="${columns.count}" fo:column-gap="${gapMm.toFixed(1)}mm"`;
  if (columns.divider) {
    columnsXml += ' style:column-sep="true" style:column-sep-width="0.5pt" style:column-sep-color="#000000"';
  }
  columnsXml += '>';

  // Add individual column definitions for equal width
  for (let i = 0; i < columns.count; i++) {
    columnsXml += `<style:column style:rel-width="${Math.round(10000 / columns.count)}"/>`;
  }

  columnsXml += '</style:columns>';
  return columnsXml;
}

/** Add page border to page layout properties. */
export function buildOdtPageBorder(border: PageBorder): string {
  const widthPt = border.widthPt.toFixed(2);
  const color = border.color.replace('#', '');
  const style = border.style;

  let borderXml = '';

  // Apply border to all four sides
  borderXml += ` fo:border-top="${widthPt}pt ${style} #${color}"`;
  borderXml += ` fo:border-bottom="${widthPt}pt ${style} #${color}"`;
  borderXml += ` fo:border-left="${widthPt}pt ${style} #${color}"`;
  borderXml += ` fo:border-right="${widthPt}pt ${style} #${color}"`;

  // Page tint (background color) - use fo:background-color on page layout
  if (border.tint) {
    const tintColor = border.tint.replace('#', '');
    borderXml += ` fo:background-color="#${tintColor}"`;
  }

  return borderXml;
}

/** Build watermark as a background graphic in the header. */
export function buildOdtWatermarkHeader(watermark: PageWatermark, pageWidthMm: number): string {
  // Watermark in ODT is typically a draw:frame with a text-box in the header
  // positioned diagonally across the page
  const angle = watermark.angle;

  // Calculate position for diagonal watermark
  // We'll use a frame that spans the page
  return `
    <draw:frame draw:name="Watermark" text:anchor-type="page" draw:z-index="0"
      svg:x="0cm" svg:y="0cm" svg:width="${pageWidthMm}mm" svg:height="297mm"
      draw:style-name="WatermarkFrameStyle">
      <draw:text-box fo:wrap-influence-on-position="disabled">
        <text:p text:style-name="WatermarkParagraphStyle">
          <draw:frame draw:name="WatermarkText" text:anchor-type="as-char"
            svg:width="100%" svg:height="100%"
            draw:style-name="WatermarkTextStyle"
            draw:transform="rotate(${angle})">
            <draw:text-box>
              <text:p text:style-name="WatermarkTextStyle">
                <text:span text:style-name="WatermarkTextSpanStyle">${escapeXml(watermark.text)}</text:span>
              </text:p>
            </draw:text-box>
          </draw:frame>
        </text:p>
      </draw:text-box>
    </draw:frame>
  `;
}

/** Build styles needed for watermark. */
export function buildOdtWatermarkStyles(watermark: PageWatermark): string {
  const color = watermark.color.replace('#', '');
  const opacity = Math.round(watermark.opacity * 100);
  return `
    <style:style style:name="WatermarkFrameStyle" style:family="graphic">
      <style:graphic-properties draw:fill="none" draw:stroke="none" style:run-through="background"/>
    </style:style>
    <style:style style:name="WatermarkParagraphStyle" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" style:justify-single-word="false"/>
    </style:style>
    <style:style style:name="WatermarkTextStyle" style:family="graphic">
      <style:graphic-properties draw:fill="none" draw:stroke="none"/>
    </style:style>
    <style:style style:name="WatermarkTextSpanStyle" style:family="text">
      <style:text-properties fo:font-family="Calibri" fo:font-size="60pt"
        fo:color="#${color}" fo:opacity="${opacity}%"
        style:text-underline-style="none" style:font-weight="normal" style:font-style="normal"/>
    </style:style>
  `;
}

/** Escape XML special characters. */
function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Update document style parts with page layout pro features. */
export function enhanceOdtDocumentStyles(
  parts: any,
  pageSetup: PageSetup,
): any {
  const enhanced = { ...parts };

  // Add columns to page layout properties
  if (pageSetup.columns && pageSetup.columns.count > 1) {
    // We need to inject columns into the page-layout-properties
    // This is done by modifying the styles XML after it's built
    // For now, return the parts with columns info
    enhanced.columns = pageSetup.columns;
  }

  if (pageSetup.pageBorder) {
    enhanced.pageBorder = pageSetup.pageBorder;
  }

  if (pageSetup.watermark) {
    enhanced.watermark = pageSetup.watermark;
  }

  return enhanced;
}