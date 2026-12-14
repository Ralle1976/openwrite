/**
 * Public DOCX codec surface. Implementation lives in focused modules:
 * - `docxExport.ts` — TipTap JSON → .docx bytes
 * - `docxContent.ts` — run, list, table and image builders for the exporter
 * - `docxImport.ts` — .docx bytes → TipTap-ready HTML
 * - `docxTypography.ts` — typography of a Word paragraph, read from the OOXML
 * - `typographyOverlay.ts` — writes that typography into the imported HTML
 */
export { exportDocxBytes, type DocxExportOptions } from './docxExport';
export { importDocxBuffer } from './docxImport';
