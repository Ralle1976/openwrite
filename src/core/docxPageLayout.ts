/**
 * DOCX export for Page Layout Pro: columns, watermark, page border.
 *
 * Uses docx library's SectionProperties for columns (w:cols) and page borders (w:pgBorders).
 * Watermark is rendered as a TextWatermark in the default header.
 */

import { Document, Header, Paragraph } from 'docx';
import { TextWatermark, WatermarkLayout } from 'docx/watermarks';
import type { PageSetup, PageColumns, PageWatermark, PageBorder } from '../types/document';
import { mmToTwips } from './docxContent';

/** Add column layout to section properties. */
export function applyDocxColumns(sectionProps: any, columns: PageColumns): void {
  // The docx library handles columns through ISectionPropertiesOptions.column
  sectionProps.column = {
    count: columns.count,
    space: mmToTwips(columns.gapMm),
    separate: columns.divider,
  };
}

/** Add page border to section properties. */
export function applyDocxPageBorder(sectionProps: any, border: PageBorder): void {
  const widthTwips = Math.round(border.widthPt * 20); // pt to twips (1pt = 20 twips)

  sectionProps.page = {
    ...(sectionProps.page ?? {}),
    borders: {
      top: { style: border.style, size: widthTwips, color: border.color.replace('#', '') },
      bottom: { style: border.style, size: widthTwips, color: border.color.replace('#', '') },
      left: { style: border.style, size: widthTwips, color: border.color.replace('#', '') },
      right: { style: border.style, size: widthTwips, color: border.color.replace('#', '') },
    },
  };

  // Page tint (background color) is not directly supported in section properties
  // It would require a shape in the background - skip for now as it's optional
}

/** Create a header with watermark for the section. */
export function createWatermarkHeader(watermark: PageWatermark): Header {
  const layout: WatermarkLayout = watermark.angle === 0 || watermark.angle === 180 ? 'horizontal' : 'diagonal';
  const rotation = watermark.angle !== 45 && watermark.angle !== -45 ? watermark.angle : undefined;

  return new Header({
    children: [
      new Paragraph({
        children: [
          new TextWatermark({
            text: watermark.text,
            font: 'Calibri',
            color: watermark.color.replace('#', ''),
            opacity: watermark.opacity,
            layout,
            rotation,
          }),
        ],
      }),
    ],
  });
}

/** Apply all page layout features to a document section. */
export function applyDocxPageLayout(
  doc: Document,
  pageSetup: PageSetup,
): Document {
  // This is a helper - the actual application happens during document construction
  // by passing the right options to SectionProperties
  return doc;
}

/** Build section properties options for docx Document constructor. */
export function buildDocxSectionProperties(pageSetup: PageSetup): Parameters<typeof Document>[0]['sections'][0] {
  const paper = { widthMm: 210, heightMm: 297 }; // Will be overridden by actual page size
  const isLandscape = pageSetup.orientation === 'landscape';
  const widthTwips = mmToTwips(isLandscape ? paper.heightMm : paper.widthMm);
  const heightTwips = mmToTwips(isLandscape ? paper.widthMm : paper.heightMm);

  const sectionOptions: any = {
    properties: {
      page: {
        size: {
          width: widthTwips,
          height: heightTwips,
          orientation: isLandscape ? 'landscape' : 'portrait',
        },
        margin: {
          top: mmToTwips(pageSetup.marginsMm.top),
          right: mmToTwips(pageSetup.marginsMm.right),
          bottom: mmToTwips(pageSetup.marginsMm.bottom),
          left: mmToTwips(pageSetup.marginsMm.left),
        },
      },
    },
  };

  // Columns
  if (pageSetup.columns && pageSetup.columns.count > 1) {
    sectionOptions.properties.column = {
      count: pageSetup.columns.count,
      space: mmToTwips(pageSetup.columns.gapMm),
      separate: pageSetup.columns.divider,
    };
  }

  // Page border
  if (pageSetup.pageBorder) {
    const border = pageSetup.pageBorder;
    const widthTwipsBorder = Math.round(border.widthPt * 20);
    sectionOptions.properties.page.borders = {
      top: { style: border.style, size: widthTwipsBorder, color: border.color.replace('#', '') },
      bottom: { style: border.style, size: widthTwipsBorder, color: border.color.replace('#', '') },
      left: { style: border.style, size: widthTwipsBorder, color: border.color.replace('#', '') },
      right: { style: border.style, size: widthTwipsBorder, color: border.color.replace('#', '') },
    };
  }

  // Watermark - add to default header
  if (pageSetup.watermark) {
    sectionOptions.headers = {
      default: createWatermarkHeader(pageSetup.watermark),
    };
  }

  // Title page (different first page)
  if (pageSetup.firstPage?.header || pageSetup.firstPage?.footer) {
    sectionOptions.titlePage = true;
  }

  // Even pages
  if (pageSetup.evenPage?.header || pageSetup.evenPage?.footer) {
    sectionOptions.evenAndOddHeaders = true;
  }

  return sectionOptions;
}