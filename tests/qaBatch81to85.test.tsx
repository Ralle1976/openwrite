// @vitest-environment happy-dom
/**
 * The boundaries of QA batch #81-#85 that work on values alone: the notes of
 * a Word file on their way into the editor, the source URLs on their way out
 * into DOCX, ODT and the sources tab, and the margin notes a stored session
 * carries. What runs in a real browser is measured by `npm run proof:privacy`
 * and `npm run proof:sanitizer`.
 */
import JSZip from 'jszip';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SourcesTab } from '../src/components/references/SourcesTab';
import { applyDocxFootnoteMarkers, applyDocxNotes } from '../src/core/docxNotesImport';
import { exportDocxBytes } from '../src/core/docxCodec';
import { exportOdtBytes } from '../src/core/odtCodec';
import { normalizeStoredComments } from '../src/hooks/useSessionStores';
import { I18nProvider } from '../src/i18n/context';
import type { DocumentSource, TipTapNode } from '../src/types/document';

const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

/** A Word package whose body references one footnote and one endnote of the given texts. */
async function notesPackage(footnoteText: string, endnoteText: string): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document ${W_NS}><w:body><w:p><w:r><w:t>Body</w:t></w:r>` +
      '<w:r><w:footnoteReference w:id="1"/></w:r><w:r><w:t> and</w:t></w:r>' +
      '<w:r><w:endnoteReference w:id="2"/></w:r></w:p></w:body></w:document>',
  );
  zip.file(
    'word/footnotes.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:footnotes ${W_NS}><w:footnote w:id="1"><w:p><w:r><w:t>${footnoteText}</w:t></w:r></w:p></w:footnote></w:footnotes>`,
  );
  zip.file(
    'word/endnotes.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:endnotes ${W_NS}><w:endnote w:id="2"><w:p><w:r><w:t>${endnoteText}</w:t></w:r></w:p></w:endnote></w:endnotes>`,
  );
  return zip.generateAsync({ type: 'arraybuffer' });
}

describe('#81 the notes of a Word file stay text', () => {
  it('escapes the tags a footnote and an endnote carry as literal text', async () => {
    const pkg = await notesPackage(
      'Me &amp; you &lt;/div&gt;&lt;img src=x onerror=alert(1)&gt;&lt;div data-ow-signature="true"&gt;signed&lt;/div&gt;',
      '&lt;a href="javascript:alert(1)"&gt;click&lt;/a&gt;',
    );
    const applied = await applyDocxNotes('<p>Body[[OW-FN:1]] and[[OW-EN:2]]</p>', pkg);

    // The wrapper and the two notes are the only elements the notes bring along.
    expect(applied.html.match(/<div\b/g)).toHaveLength(3);
    expect(applied.warnings).toEqual([]);
    expect(applied.html).toContain(
      '<p>Me &amp; you &lt;/div&gt;&lt;img src=x onerror=alert(1)&gt;&lt;div data-ow-signature=&quot;true&quot;&gt;signed&lt;/div&gt;</p>',
    );
    expect(applied.html).toContain('<p>&lt;a href=&quot;javascript:alert(1)&quot;&gt;click&lt;/a&gt;</p>');
    for (const markup of ['<img', '<a ', 'data-ow-signature="true"', 'onerror=alert(1)>']) {
      expect(applied.html).not.toContain(markup);
    }
  });

  it('still marks the references the body carries', async () => {
    const pkg = await notesPackage('Plain note', 'Plain endnote');
    const marked = await applyDocxFootnoteMarkers(pkg);
    const applied = await applyDocxNotes('<p>Body[[OW-FN:1]] and[[OW-EN:2]]</p>', marked!);
    expect(applied.html).toContain('<p>Plain note</p>');
    expect(applied.html).toContain('<p>Plain endnote</p>');
  });
});

const SOURCES: DocumentSource[] = [
  {
    id: 's1',
    citationKey: 'knuth1984',
    author: 'Knuth, D.',
    title: 'The Art of Computer Programming',
    year: '1973',
    publisher: 'Addison-Wesley',
    url: 'https://example.org/knuth',
  },
  { id: 's2', citationKey: 'script', author: 'Eve', title: 'Scripted', year: '', publisher: '', url: 'javascript:alert(1)' },
  { id: 's3', citationKey: 'file', author: 'Eve', title: 'Filed', year: '', publisher: '', url: 'file:///C:/Windows/win.ini' },
  { id: 's4', citationKey: 'data', author: 'Eve', title: 'Data', year: '', publisher: '', url: 'data:text/html,<script>alert(1)</script>' },
];
const UNSAFE_URLS = ['javascript:', 'file:///', 'data:text/html'];
const BIB_DOC: TipTapNode = { type: 'doc', content: [{ type: 'bibliography', attrs: { title: 'References' } }] };

describe('#82 a source URL is validated where it leaves the app', () => {
  it('DOCX: only the http(s) address becomes a hyperlink', async () => {
    const zip = await JSZip.loadAsync(await exportDocxBytes('Sources', BIB_DOC, [], undefined, { sources: SOURCES }));
    const rels = await zip.file('word/_rels/document.xml.rels')!.async('string');
    const body = await zip.file('word/document.xml')!.async('string');

    expect(rels.match(/TargetMode="External"/g)).toHaveLength(1);
    expect(rels).toContain('Target="https://example.org/knuth"');
    expect(body).toContain('https://example.org/knuth');
    // The entries themselves stay, with their label.
    expect(body).toContain('The Art of Computer Programming');
    expect(body).toContain('Scripted');
    for (const unsafe of UNSAFE_URLS) {
      expect(rels).not.toContain(unsafe);
      expect(body).not.toContain(unsafe);
    }
  });

  it('ODT: only the http(s) address becomes a link', async () => {
    const zip = await JSZip.loadAsync(await exportOdtBytes('Sources', BIB_DOC, [], undefined, { sources: SOURCES }));
    const content = await zip.file('content.xml')!.async('string');

    expect(content.match(/<text:a /g)).toHaveLength(1);
    expect(content).toContain('xlink:href="https://example.org/knuth"');
    expect(content).toContain('Scripted');
    for (const unsafe of UNSAFE_URLS) {
      expect(content).not.toContain(unsafe);
    }
  });

  it('sources tab: only the http(s) address becomes an anchor', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <SourcesTab
          editor={null}
          docSnapshot={BIB_DOC}
          sources={SOURCES}
          onSourcesChange={vi.fn()}
          onStatusMessage={vi.fn()}
        />
      </I18nProvider>,
    );
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('href="https://example.org/knuth"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Scripted');
    for (const unsafe of UNSAFE_URLS) {
      expect(html).not.toContain(unsafe);
    }
  });

  it('a stored session reads its margin notes the way an import does', () => {
    const stored = [
      { id: 'note-1', author: 'Ada', text: 'Keep this', quote: '', createdAt: '2026-01-01T00:00:00.000Z', resolved: false },
      { id: '<img src=x onerror=alert(1)>', author: 'Eve', text: 'No usable id', quote: '', createdAt: '', resolved: false },
      { id: 'note-2', parentId: 'note-missing', author: 'Eve', text: 'Orphan reply', quote: '', createdAt: '', resolved: false },
      'not an object',
      null,
    ];
    expect(normalizeStoredComments(stored).map((comment) => comment.id)).toEqual(['note-1']);
    expect(normalizeStoredComments({ id: 'note-1' })).toEqual([]);
  });
});
