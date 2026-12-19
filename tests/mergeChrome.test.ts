// @vitest-environment happy-dom
/**
 * The surfaces of the mail merge in the chrome (`AT-U28`): the one entry in
 * the import menu, the source modal as a dialog of the suite, and the record
 * navigator in the find-bar pattern. The markup is read in the interface
 * language of a test run (English); where the focus goes when a surface
 * closes (`AT-U29`) is proven on a DOM by `tests/panelFocusReturn.test.tsx`
 * and in the real chrome by `scripts/merge-proof.mjs`.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ImportMenu } from '../src/components/ImportMenu';
import { MergeBar } from '../src/components/MergeBar';
import { MergeModal } from '../src/components/MergeModal';
import { parseMergeSource } from '../src/core/mailMergeSource';
import type { MailMerge } from '../src/hooks/useMailMerge';
import { I18nProvider } from '../src/i18n/context';

/** The markup a component of the suite renders in the interface language of a test run (English). */
const renderEnglish = (component: React.ReactElement): string =>
  renderToStaticMarkup(React.createElement(I18nProvider, null, component));

/** The mail merge session as its components read it; what a test leaves out is empty. */
function mergeOf(overrides: Partial<MailMerge> = {}): MailMerge {
  return {
    source: null,
    sourceError: null,
    unknownFields: [],
    navigatorOpen: true,
    previewActive: true,
    recordIndex: 0,
    format: 'docx',
    exporting: false,
    projectedDoc: null,
    projectedPageSetup: null,
    setFormat: vi.fn(),
    setPreviewActive: vi.fn(),
    togglePreview: vi.fn(),
    setRecordIndex: vi.fn(),
    loadSource: vi.fn(),
    loadSourceText: vi.fn(() => true),
    loadSampleSource: vi.fn(() => true),
    clearSource: vi.fn(),
    openNavigator: vi.fn(),
    closeNavigator: vi.fn(),
    insertField: vi.fn(),
    exportRecord: vi.fn(),
    exportAllRecords: vi.fn(),
    exportCombinedPdf: vi.fn(),
    exportDocxZip: vi.fn(),
    navigate: vi.fn(),
    ...overrides,
  };
}

describe('ImportMenu (the one entry of the mail merge)', () => {
  it('offers the mail merge source once, behind the import menu of the top bar', () => {
    const html = renderEnglish(
      React.createElement(ImportMenu, {
        onImportFile: vi.fn(),
        onOpenMerge: vi.fn(),
        onOpenLibrary: vi.fn(),
      }),
    );

    expect(html).toMatch(
      /<button[^>]*class="ow-btn ow-import-trigger"[^>]*aria-haspopup="menu"[^>]*aria-expanded="false"/,
    );
    expect(html).toContain('Import a document or a mail merge source');
    expect(html).toMatch(/<div[^>]*class="ow-export-menu ow-import-menu"[^>]*role="menu"[^>]*hidden=""/);
    expect(html.match(/role="menuitem"/g)).toHaveLength(3);
    expect(html.match(/Mail merge source…/g)).toHaveLength(1);
    expect(html.match(/Document library…/g)).toHaveLength(1);
    expect(html).toContain('Load a CSV or JSON source for the mail merge');
  });
});

describe('MergeBar (record navigator in the find-bar pattern)', () => {
  const source = parseMergeSource('name,city\nAnna,Berlin\nMax,Hamburg', 'csv');

  it('names the record, steps through the batch, and offers the format, both exports and the close', () => {
    const html = renderEnglish(
      React.createElement(MergeBar, { merge: mergeOf({ source, recordIndex: 1, format: 'pdf' }) }),
    );

    expect(html).toMatch(
      /<div[^>]*class="ow-merge-bar"[^>]*role="dialog"[^>]*aria-label="Mail merge record navigator"/,
    );
    expect(html).toMatch(/<span[^>]*class="ow-find-count"[^>]*aria-live="polite"[^>]*>Record 2 of 2<\/span>/);
    expect(html).toMatch(/<button[^>]*aria-label="Previous record"/);
    expect(html).toMatch(/<button[^>]*aria-label="Next record"/);
    expect(html).toMatch(/<select[^>]*aria-label="Export format of the merge"/);
    expect(html).toMatch(/<option[^>]*value="pdf"[^>]*selected=""[^>]*>\.pdf<\/option>/);
    expect(html).toContain('Export record');
    expect(html).toContain('Export all');
    expect(html).toMatch(/<button[^>]*title="Close \(Esc\)"[^>]*aria-label="Close mail merge"/);
  });

  it('lists every field of the source as a chip that carries its placeholder', () => {
    const html = renderEnglish(React.createElement(MergeBar, { merge: mergeOf({ source }) }));

    expect(html).toContain('aria-label="Merge fields — a click inserts the placeholder at the caret"');
    expect(html.match(/<button[^>]*title="\{\{name\}\}"[^>]*>\{\{name\}\}<\/button>/g)).toHaveLength(1);
    expect(html.match(/<button[^>]*title="\{\{city\}\}"[^>]*>\{\{city\}\}<\/button>/g)).toHaveLength(1);
  });

  it('disables the record steps of a batch of one and names the fields no record fills', () => {
    const html = renderEnglish(
      React.createElement(MergeBar, {
        merge: mergeOf({ source: parseMergeSource('name\nAnna', 'csv'), unknownFields: ['city'] }),
      }),
    );

    expect(html).toContain('Record 1 of 1');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Previous record"/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Next record"/);
    expect(html).toMatch(
      /<p[^>]*class="ow-merge-unknown"[^>]*role="status"[^>]*>Unknown merge fields rendered empty: city<\/p>/,
    );
  });

  it('holds both exports back while one runs, without dropping the focus to the page', () => {
    const html = renderEnglish(
      React.createElement(MergeBar, { merge: mergeOf({ source, exporting: true }) }),
    );

    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Export record<\/button>/);
    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Export all<\/button>/);
    expect(html).not.toContain('disabled=""');
  });

  it('renders nothing without a source', () => {
    expect(renderEnglish(React.createElement(MergeBar, { merge: mergeOf() }))).toBe('');
  });
});

describe('MergeModal (source modal)', () => {
  it('reads as a dialog of the suite: a named title, a close control and the source type by name', () => {
    const html = renderEnglish(React.createElement(MergeModal, { merge: mergeOf(), onClose: vi.fn() }));

    const labelledBy = /aria-labelledby="([^"]+)"/.exec(html)?.[1];
    // The class of its own carries the rule for a phone: never more than 70 % of the screen.
    expect(html).toMatch(
      /<div[^>]*class="ow-modal ow-modal-compact ow-merge-modal"[^>]*role="dialog"[^>]*aria-modal="true"/,
    );
    expect(html).toContain(`<h2 id="${labelledBy}" class="ow-modal-title">Mail merge source</h2>`);
    expect(html).toMatch(/<button[^>]*aria-label="Close mail merge source"/);
    expect(html).toMatch(/<select[^>]*aria-label="Source type of the mail merge"/);
    expect(html).toContain('CSV (comma separated)');
    expect(html).toContain('JSON array');
    expect(html).toContain('<input type="file" accept=".csv,.tsv,.txt,.json"');
    expect(html).toContain('The file is read locally; nothing leaves this machine.');
    expect(html).not.toContain('role="alert"');
  });

  it('words the reason an import ended in an alert', () => {
    const html = renderEnglish(
      React.createElement(MergeModal, {
        merge: mergeOf({ sourceError: 'Row 2 uses ";" as its delimiter. RFC 4180 needs a comma.' }),
        onClose: vi.fn(),
      }),
    );

    expect(html).toMatch(/<p[^>]*class="ow-merge-error"[^>]*role="alert"[^>]*>/);
    expect(html).toContain('RFC 4180 needs a comma.');
  });

  it('names the fields of a loaded source as the placeholders the document uses', () => {
    const html = renderEnglish(
      React.createElement(MergeModal, {
        merge: mergeOf({ source: parseMergeSource('name,city\nAnna,Berlin', 'csv') }),
        onClose: vi.fn(),
      }),
    );

    expect(html).toContain('1 records, 2 fields');
    expect(html.match(/<li[^>]*class="ow-merge-field-name"[^>]*>\{\{name\}\}<\/li>/g)).toHaveLength(1);
    expect(html.match(/<li[^>]*class="ow-merge-field-name"[^>]*>\{\{city\}\}<\/li>/g)).toHaveLength(1);
    expect(html).toContain('Remove source');
  });
});
