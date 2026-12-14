import { describe, expect, it } from 'vitest';
import { getSchema, Node } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { readImportedFile } from '../src/core/documentImport';
import { buildRecoveryFile, type RecoveryFile } from '../src/core/recoveryFile';
import { parseSessionDocument } from '../src/core/sessionHydration';
import type { DocumentComment, PageSetup } from '../src/types/document';

// As written by a newer build, which has a node this build's schema does not know.
const NEWER_DOC = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Stored body' }] },
    { type: 'footnote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'note' }] }] },
  ],
};

const NOTES: DocumentComment[] = [
  {
    id: 'note-1',
    author: 'Editorial Lead',
    text: 'Check the footnote before this goes out.',
    quote: 'Stored body',
    createdAt: '2026-11-30T09:00:00.000Z',
    resolved: false,
  },
];

// Not the default page setup, so a file that fell back to it would be caught.
const PAGE_SETUP: PageSetup = {
  pageSize: 'Letter',
  orientation: 'landscape',
  marginsMm: { top: 12, right: 14, bottom: 12, left: 14 },
  header: { enabled: true, left: '{title}', right: 'Confidential' },
  footer: { enabled: false, left: '', right: '' },
};

const Footnote = Node.create({ name: 'footnote', group: 'block', content: 'paragraph+' });

const schema = getSchema([StarterKit]);
const newerSchema = getSchema([StarterKit, Footnote]);

const imported = (file: RecoveryFile, targetSchema = schema) =>
  readImportedFile(
    new File([file.content], file.filename, { type: file.type }),
    (doc: unknown) => parseSessionDocument(targetSchema, doc) !== null,
  );

describe('buildRecoveryFile', () => {
  it('hands out the stored session as it was, in the exchange format', () => {
    const file = buildRecoveryFile('Q4 Brief', NEWER_DOC, NOTES, PAGE_SETUP);

    expect(file.filename).toBe('openwrite-stored-copy.openwrite.json');
    expect(file.type).toBe('application/json;charset=utf-8');
    expect(JSON.parse(file.content)).toEqual({
      version: '0.4',
      title: 'Q4 Brief',
      doc: NEWER_DOC,
      comments: NOTES,
      pageSetup: PAGE_SETUP,
    });
  });

  it('gives a build whose schema knows the stored nodes the whole document back', async () => {
    const outcome = await imported(buildRecoveryFile('Q4 Brief', NEWER_DOC, NOTES, PAGE_SETUP), newerSchema);

    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.file.content).toEqual({ kind: 'json', doc: NEWER_DOC });
      expect(outcome.file.title).toBe('Q4 Brief');
      expect(outcome.file.comments).toEqual(NOTES);
      expect(outcome.file.pageSetup).toEqual(PAGE_SETUP);
    }
  });

  it('is refused by a build that cannot read the value, which stays in the file', async () => {
    const file = buildRecoveryFile('Q4 Brief', NEWER_DOC, NOTES, PAGE_SETUP);

    expect(await imported(file)).toEqual({ ok: false, error: 'Invalid OpenWrite JSON' });
    expect(JSON.parse(file.content)).toEqual({
      version: '0.4',
      title: 'Q4 Brief',
      doc: NEWER_DOC,
      comments: NOTES,
      pageSetup: PAGE_SETUP,
    });
  });

  it('carries a value that is not a document too, under a blank title', () => {
    for (const value of ['OPENWRITE-NOT-A-DOCUMENT', 42, null, ['not', 'a', 'doc']]) {
      expect(JSON.parse(buildRecoveryFile('', value, [], PAGE_SETUP).content)).toEqual({
        version: '0.4',
        title: 'Untitled Document',
        doc: value,
        comments: [],
        pageSetup: PAGE_SETUP,
      });
    }
  });
});
