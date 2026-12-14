import { createCellStyleRegistry, createColumnStyleRegistry, type InlineStyleRegistry, type ParagraphStyleRegistry } from '../odtStyles';
import { escapeXml } from '../odtXml';
import { ODT_MIME, type EmbeddedPicture } from './serializeHelpers';

type CellStyleRegistry = ReturnType<typeof createCellStyleRegistry>;
type ColumnStyleRegistry = ReturnType<typeof createColumnStyleRegistry>;

/** The fixed automatic styles and the style registries of one export. */
export function buildAutoStyles(
  registry: InlineStyleRegistry,
  paragraphRegistry: ParagraphStyleRegistry,
  cellRegistry: CellStyleRegistry,
  columnRegistry: ColumnStyleRegistry,
): string {
  const listLevelsBullet = [1, 2, 3]
    .map(
      (lvl) =>
        `<text:list-level-style-bullet text:level="${lvl}" text:bullet-char="•"><style:list-level-properties text:space-before="${(lvl * 6).toFixed(1)}mm" text:min-label-width="4mm"/></text:list-level-style-bullet>`,
    )
    .join('');
  const listLevelsOrdered = [1, 2, 3]
    .map(
      (lvl) =>
        `<text:list-level-style-number text:level="${lvl}" style:num-format="1" style:num-suffix="."><style:list-level-properties text:space-before="${(lvl * 6).toFixed(1)}mm" text:min-label-width="5mm"/></text:list-level-style-number>`,
    )
    .join('');
  const listLevelsTask = [1, 2, 3]
    .map(
      (lvl) =>
        `<text:list-level-style-bullet text:level="${lvl}" text:bullet-char=""><style:list-level-properties text:space-before="${(lvl * 5).toFixed(1)}mm" text:min-label-width="2mm"/></text:list-level-style-bullet>`,
    )
    .join('');
  return [
    `<style:style style:name="P_quote" style:family="paragraph"><style:paragraph-properties fo:margin-left="8mm" fo:padding-left="3mm" fo:border-left="0.75pt solid #1F5E4B" fo:margin-bottom="2.5mm"/><style:text-properties fo:font-style="italic" fo:color="#57534E"/></style:style>`,
    `<style:style style:name="P_code" style:family="paragraph"><style:paragraph-properties fo:background-color="#F3F1EC" fo:padding="1.5mm" fo:margin-bottom="0.5mm"/><style:text-properties fo:font-family="Consolas, monospace" fo:font-size="9.5pt"/></style:style>`,
    `<style:style style:name="P_hr" style:family="paragraph"><style:paragraph-properties fo:border-bottom="0.75pt solid #E4E0D8" fo:margin-top="3mm" fo:margin-bottom="3mm"/></style:style>`,
    `<style:style style:name="P_caption" style:family="paragraph"><style:text-properties fo:font-size="9.5pt" fo:font-style="italic" fo:color="#6B655E"/></style:style>`,
    `<style:style style:name="Footnote" style:family="paragraph"><style:paragraph-properties fo:margin-left="4.5mm" fo:text-indent="-4.5mm" fo:margin-bottom="0.5mm"/><style:text-properties fo:font-size="9pt"/></style:style>`,
    `<style:style style:name="TableStandard" style:family="table"><style:table-properties table:align="margins"/></style:style>`,
    `<style:style style:name="TableCol" style:family="table-column"><style:table-column-properties style:rel-column-width="1*"/></style:style>`,
    `<style:style style:name="TableCellHeader" style:family="table-cell"><style:table-cell-properties fo:background-color="#F3F1EC" fo:padding="1.8mm" fo:border="0.5pt solid #D4CFC7"/></style:style>`,
    `<style:style style:name="TableCellBody" style:family="table-cell"><style:table-cell-properties fo:padding="1.8mm" fo:border="0.5pt solid #D4CFC7"/></style:style>`,
    `<style:style style:name="FrameImage" style:family="graphic" style:parent-style-name="Graphics"><style:graphic-properties style:vertical-pos="top" style:vertical-rel="baseline"/></style:style>`,
    `<text:list-style style:name="L_bullet">${listLevelsBullet}</text:list-style>`,
    `<text:list-style style:name="L_ordered">${listLevelsOrdered}</text:list-style>`,
    `<text:list-style style:name="L_task">${listLevelsTask}</text:list-style>`,
    ...registry.styles.values(),
    ...paragraphRegistry.styles.values(),
    ...cellRegistry.styles.values(),
    ...columnRegistry.styles.values(),
  ].join('\n    ');
}

/** The content.xml of the package: automatic styles plus the body. */
export function buildContentXml(autoStyles: string, changesXml: string, bodyChunks: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2">
  <office:automatic-styles>
    ${autoStyles}
  </office:automatic-styles>
  <office:body>
    <office:text>
      ${changesXml}
      ${bodyChunks.join('\n      ')}
    </office:text>
  </office:body>
</office:document-content>`;
}

/** The manifest that names every part and picture of the package. */
export function buildManifestXml(pictures: EmbeddedPicture[]): string {
  const pictureEntries = pictures
    .map((pic) => `<manifest:file-entry manifest:full-path="${escapeXml(pic.href)}" manifest:media-type="${pic.mime}"/>`)
    .join('\n  ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="${ODT_MIME}"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
  ${pictureEntries}
</manifest:manifest>`;
}
