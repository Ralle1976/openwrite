/**
 * Built-in document templates — public surface.
 *
 * The content lives in the modules under ./templates/: node builders, the
 * German template bodies, and the gallery registry. Everything re-exported
 * here is the API the rest of the app and the tests import.
 */
export type { DocumentTemplateId, DocumentTemplate } from './templates/types';
export { SAMPLE_MERGE_CSV } from './templates/sampleMergeCsv';
export { DOCUMENT_TEMPLATES, getTemplateById, cloneTemplateContent } from './templates/registry';
