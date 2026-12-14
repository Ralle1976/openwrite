/**
 * What the layout derives while the record navigator stands (`AT-F34`): the
 * metrics and the paged preview describe the projected record, and the Write
 * sheet — outline, bands and page count — stays with the template the editor
 * shows. How the navigator walks the records is proven in the browser by
 * `scripts/merge-proof.mjs`.
 */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { applyMergeToDoc, applyMergeToPageSetup } from '../src/core/mailMerge';
import { computeDocumentMetrics } from '../src/core/metrics';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { useDocumentPresentation, type DocumentPresentation } from '../src/hooks/useDocumentPresentation';
import type { PageSetup, TipTapNode } from '../src/types/document';

type PresentationArgs = Parameters<typeof useDocumentPresentation>[0];

const text = (value: string): TipTapNode => ({ type: 'text', text: value });

const template: TipTapNode = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [text('Hallo {{name}}')] },
    { type: 'heading', attrs: { level: 2 }, content: [text('Aus {{city}}')] },
  ],
};
const setup: PageSetup = {
  ...DEFAULT_PAGE_SETUP,
  header: { enabled: true, left: 'An {{name}}', right: '{title}' },
};
const base: PresentationArgs = { docSnapshot: template, editor: null, title: 'Brief', pageSetup: setup, comments: [], author: 'Ada' };

let derived: DocumentPresentation;

/** Reads what the hook derives; the component renders nothing. */
function Capture(args: PresentationArgs): null {
  derived = useDocumentPresentation(args);
  return null;
}

function present(overrides: Partial<PresentationArgs> = {}): DocumentPresentation {
  renderToStaticMarkup(React.createElement(Capture, { ...base, ...overrides }));
  return derived;
}

describe('what the layout derives while the record navigator stands', () => {
  const anna = { name: 'Anna Maria', city: 'Berlin' };
  const projection = applyMergeToDoc(template, anna).doc;
  const projectedSetup = applyMergeToPageSetup(setup, anna).pageSetup;

  it('counts the words of the projected record, not of its placeholders', () => {
    const { metrics } = present({ previewDoc: projection, previewPageSetup: projectedSetup });
    expect(metrics).toEqual(computeDocumentMetrics(projection));
    // 'Hallo Anna Maria' and 'Aus Berlin' — the template counts four words.
    expect(metrics.words).toBe(5);
    expect(present().metrics.words).toBe(4);
  });

  it('hands the paged preview the projected body and its bands', () => {
    const projected = present({ previewDoc: projection, previewPageSetup: projectedSetup });
    expect(projected.previewHtml).toContain('Hallo Anna Maria');
    expect(projected.previewHtml).not.toContain('{{');
    expect(projected.previewPageSetup.header.left).toBe('An Anna Maria');
  });

  it('describes the template again when the navigator is closed', () => {
    const closed = present({ previewDoc: null, previewPageSetup: projectedSetup });
    expect(closed.previewPageSetup).toBe(setup);
    const plain = present();
    expect(plain.previewHtml).toBe(plain.editorHtml);
    expect(plain.previewPageSetup).toBe(setup);
  });

  it('keeps the Write sheet on the template the editor shows', () => {
    const projected = present({ previewDoc: projection, previewPageSetup: projectedSetup });
    const templateView = present();
    // The outline rail and the bands of the sheet name the template; so does the page total of its bands.
    expect(projected.outline).toEqual(templateView.outline);
    expect(projected.outline.map((item) => item.text)).toEqual(['Aus {{city}}']);
    expect(projected.liveHeader).toEqual(templateView.liveHeader);
    expect(projected.liveHeader?.left).toContain('{{name}}');
    expect(projected.liveTotalPages).toBe(templateView.liveTotalPages);
  });
});
