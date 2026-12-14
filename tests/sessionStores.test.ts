import { describe, expect, it } from 'vitest';
import { initialDocumentContent } from '../src/hooks/useSessionStores';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import type { LocalSessionStore } from '../src/core/sessionStore';

const STORED_DOC = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Stored before the app loaded' }] }],
};

const storeReading = (value: unknown): LocalSessionStore<unknown> => ({
  key: 'openwrite.document.v1',
  readSync: () => value,
  load: () => Promise.reject(new Error('not used here')),
  save: () => Promise.reject(new Error('not used here')),
});

describe('initialDocumentContent', () => {
  it('shows a stored document while the session is loading', () => {
    expect(initialDocumentContent(storeReading(STORED_DOC))).toBe(STORED_DOC);
  });

  it('never hands the editor a value that is not a document', () => {
    // TipTap parses a string as HTML, so a corrupted value must not reach it.
    for (const value of ['<b>not a document</b>', 42, null, { type: 'paragraph' }, undefined]) {
      expect(initialDocumentContent(storeReading(value))).toBe(DEFAULT_DOCUMENT_CONTENT);
    }
  });
});
