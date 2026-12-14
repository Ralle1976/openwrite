/**
 * The PDF render pass.
 *
 * Draws the prepared records page by page into content streams and writes the
 * page objects, the outline and the document information of the PDF file.
 */
import { resolveHeaderFooter } from '../../headerFooterTemplate';
import { bandsForPage } from '../../pageSetup';
import { drawPage, type DrawContext } from '../draw';
import { PDF_FONT_RESOURCES, pdfTextString } from '../fonts';
import { writeOutline, type OutlineItem } from '../outlines';

import { ContentStream, PdfWriter, pdfBytes } from '../writer';
import { internalLinkAnnotation, linkAnnotation } from './annotations';
import type { PdfExportOptions } from './shared';
import { type PreparedPdfRecord } from './prepare';

function offsetOutlineItems(items: OutlineItem[], pageOffset: number): OutlineItem[] {
  if (pageOffset === 0) return items;
  return items.map((item) => ({
    entry: { ...item.entry, page: item.entry.page + pageOffset },
    children: offsetOutlineItems(item.children, pageOffset),
  }));
}

export async function renderPreparedRecordsPdf(
  records: PreparedPdfRecord[],
  documentTitle: string,
  options: PdfExportOptions,
): Promise<Uint8Array> {
  const writer = new PdfWriter();
  const catalogNumber = writer.reserve();
  const pagesNumber = writer.reserve();

  const fontNumbers: Record<string, number> = {};
  for (const [key, baseFont] of Object.entries(PDF_FONT_RESOURCES)) {
    fontNumbers[key] = writer.add(
      `<< /Type /Font /Subtype /Type1 /BaseFont /${baseFont} /Encoding /WinAnsiEncoding >>`,
    );
  }

  // Embed every unique image once across all pages/records.
  const imageNames = new Map<string, string>();
  const imageNumbers: number[] = [];
  for (const record of records) {
    for (const image of record.images.values()) {
      if (!image.data || imageNames.has(image.src)) continue;
      imageNames.set(image.src, `Im${imageNames.size}`);
      imageNumbers.push(
        writer.addStream(
          `/Type /XObject /Subtype /Image /Width ${image.data.width} /Height ${image.data.height} ` +
            '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
          image.data.bytes,
        ),
      );
    }
  }

  const fontEntries = Object.entries(fontNumbers)
    .map(([key, number]) => `/${key} ${number} 0 R`)
    .join(' ');
  const xobjectEntries = [...imageNames.entries()]
    .map(([, name], index) => `/${name} ${imageNumbers[index]} 0 R`)
    .join(' ');
  const resources =
    `<< /Font << ${fontEntries} >>` +
    (xobjectEntries ? ` /XObject << ${xobjectEntries} >>` : '') +
    ' >>';

  // Reserve all page object numbers upfront so internal TOC links can jump forward cleanly.
  const totalPages = records.reduce((sum, rec) => sum + rec.pages.length, 0);
  const pageNumbers = Array.from({ length: totalPages }, () => writer.reserve());

  const combinedOutline: OutlineItem[] = [];
  let pageOffset = 0;

  for (const record of records) {
    const { setup, geometry, pages } = record;
    if (records.length === 1) {
      combinedOutline.push(...record.outline);
    } else if (pages.length > 0) {
      combinedOutline.push({
        entry: {
          level: 1,
          title: record.title || `Record ${combinedOutline.length + 1}`,
          page: pageOffset,
          left: geometry.marginLeft,
          top: geometry.height - geometry.marginTop,
        },
        children: offsetOutlineItems(record.outline, pageOffset),
      });
    }

    pages.forEach((page, index) => {
      const globalPageIndex = pageOffset + index;
      const total = pages.length;
      const bands = bandsForPage(setup, index + 1);
      const contextOf = {
        title: record.title,
        page: index + 1,
        total,
        pageSize: setup.pageSize,
        orientation: setup.orientation,
        author: options.author,
      };
      const header = resolveHeaderFooter(bands.header, contextOf);
      const footer = resolveHeaderFooter(bands.footer, contextOf);

      const context: DrawContext = {
        stream: new ContentStream(geometry.height),
        geometry,
        images: imageNames,
        links: [],
        internalLinks: [],
      };
      drawPage(context, page, header, footer);

      const streamNumber = writer.addStream('', pdfBytes(context.stream.toString()));
      const annotations = [
        ...context.links.map((link) => linkAnnotation(link, geometry.height)),
        ...(context.internalLinks ?? []).map((link) =>
          internalLinkAnnotation(
            link,
            pageNumbers[pageOffset + link.targetPage] ?? pageNumbers[globalPageIndex],
            geometry.height,
          ),
        ),
      ];
      writer.set(
        pageNumbers[globalPageIndex],
        `<< /Type /Page /Parent ${pagesNumber} 0 R ` +
          `/MediaBox [0 0 ${geometry.width} ${geometry.height}] ` +
          `/Resources ${resources} /Contents ${streamNumber} 0 R` +
          (annotations.length > 0 ? ` /Annots [ ${annotations.join(' ')} ]` : '') +
          ' >>',
      );
    });

    pageOffset += pages.length;
  }

  const outlineNumber = combinedOutline.length > 0 ? writer.reserve() : null;
  if (outlineNumber !== null) writeOutline(writer, combinedOutline, pageNumbers, outlineNumber);

  writer.set(
    pagesNumber,
    `<< /Type /Pages /Kids [${pageNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageNumbers.length} >>`,
  );
  writer.set(
    catalogNumber,
    `<< /Type /Catalog /Pages ${pagesNumber} 0 R` +
      (outlineNumber !== null ? ` /Outlines ${outlineNumber} 0 R` : '') +
      ' >>',
  );
  const infoNumber = writer.add(
    `<< /Title ${pdfTextString(documentTitle)} /Producer (OpenWrite) >>`,
  );

  return writer.build(catalogNumber, infoNumber);
}
