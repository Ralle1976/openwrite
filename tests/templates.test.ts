import { describe, expect, it } from 'vitest';
import { jsonToMarkdown } from '../src/core/markdown';
import { computeDocumentMetrics, extractOutline } from '../src/core/metrics';
import {
  cloneTemplateContent,
  DOCUMENT_TEMPLATES,
  getTemplateById,
  type DocumentTemplateId,
} from '../src/core/templates';

describe('document templates', () => {
  it('provides at least 4 distinct clean-room templates', () => {
    expect(DOCUMENT_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    const ids = new Set(DOCUMENT_TEMPLATES.map((t) => t.id));
    expect(ids.size).toBe(DOCUMENT_TEMPLATES.length);

    const expectedIds: DocumentTemplateId[] = [
      'blank',
      'business-letter',
      'technical-spec',
      'meeting-minutes',
    ];
    for (const id of expectedIds) {
      expect(ids.has(id)).toBe(true);
    }
  });

  it('gives every template complete metadata and a valid doc root', () => {
    for (const tpl of DOCUMENT_TEMPLATES) {
      expect(tpl.name.trim().length).toBeGreaterThan(0);
      expect(tpl.category.trim().length).toBeGreaterThan(0);
      expect(tpl.description.trim().length).toBeGreaterThan(0);
      expect(tpl.defaultTitle.trim().length).toBeGreaterThan(0);
      expect(tpl.content.type).toBe('doc');
      expect(Array.isArray(tpl.content.content)).toBe(true);
      expect(tpl.content.content?.length).toBeGreaterThan(0);
    }
  });

  it('looks up templates by id and returns undefined for unknown ids', () => {
    const spec = getTemplateById('technical-spec');
    expect(spec?.name).toBe('Technical Specification');
    expect(getTemplateById('nonexistent' as DocumentTemplateId)).toBeUndefined();
  });

  it('deep-clones template content so edits do not mutate the catalog', () => {
    const minutes = getTemplateById('meeting-minutes');
    expect(minutes).toBeDefined();
    const cloned = cloneTemplateContent(minutes!);
    expect(cloned).toEqual(minutes!.content);
    expect(cloned).not.toBe(minutes!.content);

    cloned.content?.push({ type: 'paragraph', content: [{ type: 'text', text: 'Extra' }] });
    expect(minutes!.content.content?.length).toBeLessThan(cloned.content?.length ?? 0);
  });

  it('produces valid metrics, outlines, and Markdown for structured templates', () => {
    const structuredIds: DocumentTemplateId[] = [
      'business-letter',
      'technical-spec',
      'meeting-minutes',
    ];
    for (const id of structuredIds) {
      const tpl = getTemplateById(id)!;
      const metrics = computeDocumentMetrics(tpl.content);
      const outline = extractOutline(tpl.content);
      const md = jsonToMarkdown(tpl.content, []);

      expect(metrics.words).toBeGreaterThan(30);
      expect(outline.length).toBeGreaterThanOrEqual(1);
      expect(md.trim().length).toBeGreaterThan(50);
    }
  });
});
