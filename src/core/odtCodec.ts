/**
 * Public ODT codec surface. Implementation lives in focused modules:
 * - `odtExport.ts` — TipTap JSON → .odt bytes (deterministic by default)
 * - `odtImport.ts` — .odt bytes → TipTap-ready HTML + metadata
 * - `odtXml.ts` — shared ODF XML escaping/parsing primitives
 */
export { exportOdtBytes, type OdtExportOptions } from './odtExport';
export { importOdtBuffer, type OdtImportResult } from './odtImport';
