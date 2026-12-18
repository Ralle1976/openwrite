/**
 * The styles part of an OpenDocument file.
 *
 * OpenDocument keeps the paper, the margins and the bands of a document in
 * `styles.xml`: the page layout describes the sheet, the master page carries
 * the running bands next to the bands of the first page.
 */
import type { PageMargins, PageOrientation } from '../types/document';

/** Paragraph style that carries a manual page break (`fo:break-before`). */
export const PAGE_BREAK_STYLE = 'P_page_break';

/** What the styles part needs to know about the document. */
export interface DocumentStyleParts {
  pageWidthMm: number;
  pageHeightMm: number;
  orientation: PageOrientation;
  marginsMm: PageMargins;
  /** The tab stop that carries the right half of a band to the right margin. */
  bandTabStop: string;
  /** The running band of the document. */
  headerXml: string;
  footerXml: string;
  /** The band of the first page, when the document has a title page of its own. */
  firstHeaderXml: string;
  firstFooterXml: string;
  /** The bands of the even pages, when the document prints them differently. */
  evenHeaderXml: string;
  evenFooterXml: string;
  /** Optional Page Layout Pro extensions (columns, border/tint, watermark). */
  columnsXml?: string;
  pageBorderAttrs?: string;
  watermarkStylesXml?: string;
}

/**
 * Build the styles part of an OpenDocument file.
 *
 * The bands of the first page sit next to the running bands on the master
 * page — that is how OpenDocument says "the first page has a head of its own".
 * The same goes for the bands of the left pages, which are the even pages.
 */
export function buildDocumentStylesXml(parts: DocumentStyleParts): string {
  const { pageWidthMm, pageHeightMm, orientation, marginsMm, bandTabStop } = parts;
  const borderAttr = parts.pageBorderAttrs ?? '';
  const colsXml = parts.columnsXml ?? '';
  const wmStyles = parts.watermarkStylesXml ?? '';
  const pageLayoutProps = `<style:page-layout-properties fo:page-width="${pageWidthMm.toFixed(1)}mm" fo:page-height="${pageHeightMm.toFixed(1)}mm" style:print-orientation="${orientation}" fo:margin-top="${marginsMm.top}mm" fo:margin-right="${marginsMm.right}mm" fo:margin-bottom="${marginsMm.bottom}mm" fo:margin-left="${marginsMm.left}mm"${borderAttr}${colsXml ? `>${colsXml}</style:page-layout-properties>` : '/>'}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2">
  <office:styles>
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:line-height="150%"/>
      <style:text-properties fo:font-family="Segoe UI, sans-serif" fo:font-size="11pt" fo:color="#1C1917"/>
    </style:default-style>
    <style:style style:name="Text_20_body" style:display-name="Text body" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="2.5mm"/>
    </style:style>
    <style:style style:name="Title" style:display-name="Title" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="4mm" fo:margin-bottom="3mm" fo:keep-with-next="always"/>
      <style:text-properties fo:font-family="Georgia, serif" fo:font-size="24pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Subtitle" style:display-name="Subtitle" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="4mm"/>
      <style:text-properties fo:font-family="Segoe UI, sans-serif" fo:font-size="13pt" fo:font-style="italic" fo:color="#525866"/>
    </style:style>
    <style:style style:name="Heading_20_1" style:display-name="Heading 1" style:family="paragraph" style:default-outline-level="1">
      <style:paragraph-properties fo:margin-top="4mm" fo:margin-bottom="2.5mm" fo:keep-with-next="always"/>
      <style:text-properties fo:font-family="Georgia, serif" fo:font-size="20pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Heading_20_2" style:display-name="Heading 2" style:family="paragraph" style:default-outline-level="2">
      <style:paragraph-properties fo:margin-top="3mm" fo:margin-bottom="2mm" fo:keep-with-next="always"/>
      <style:text-properties fo:font-family="Georgia, serif" fo:font-size="15pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Heading_20_3" style:display-name="Heading 3" style:family="paragraph" style:default-outline-level="3">
      <style:paragraph-properties fo:margin-top="3mm" fo:margin-bottom="1.5mm" fo:keep-with-next="always"/>
      <style:text-properties fo:font-family="Georgia, serif" fo:font-size="12.5pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Heading_20_4" style:display-name="Heading 4" style:family="paragraph" style:default-outline-level="4">
      <style:text-properties fo:font-size="11.5pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Heading_20_5" style:display-name="Heading 5" style:family="paragraph" style:default-outline-level="5">
      <style:text-properties fo:font-size="11pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Heading_20_6" style:display-name="Heading 6" style:family="paragraph" style:default-outline-level="6">
      <style:text-properties fo:font-size="10.5pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="Internet_20_link" style:display-name="Internet link" style:family="text">
      <style:text-properties fo:color="#1F5E4B" style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"/>
    </style:style>
    <style:style style:name="Header" style:family="paragraph">
      <style:paragraph-properties>${bandTabStop}</style:paragraph-properties>
      <style:text-properties fo:font-size="9pt" fo:color="#6B655E"/>
    </style:style>
    <style:style style:name="Footer" style:family="paragraph">
      <style:paragraph-properties>${bandTabStop}</style:paragraph-properties>
      <style:text-properties fo:font-size="9pt" fo:color="#6B655E"/>
    </style:style>
    <style:style style:name="${PAGE_BREAK_STYLE}" style:display-name="Page Break" style:family="paragraph">
      <style:paragraph-properties fo:break-before="page"/>
    </style:style>
    ${wmStyles}
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="Mpm1">
      ${pageLayoutProps}
    </style:page-layout>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="Mpm1">${parts.headerXml}${parts.footerXml}${parts.firstHeaderXml}${parts.firstFooterXml}${parts.evenHeaderXml}${parts.evenFooterXml}</style:master-page>
  </office:master-styles>
</office:document-styles>`;
}
