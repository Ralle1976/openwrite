import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { readImportedFile } from '../src/core/documentImport';
import { parseSessionDocument } from '../src/core/sessionHydration';

// The validator the app passes for `.openwrite.json` imports: the test the
// next session start makes, so nothing gets in that the next start cannot read.
const schema = getSchema([StarterKit]);
const validator = (doc: unknown) => parseSessionDocument(schema, doc) !== null;

const READABLE_DOC = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Imported heading' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Imported body' }] },
  ],
};

/** Structural errors that a schema parse alone creates without complaint. */
const STRUCTURAL_ERRORS: Array<[string, unknown]> = [
  [
    'a paragraph inside a paragraph',
    {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'outer' },
            { type: 'paragraph', content: [{ type: 'text', text: 'inner' }] },
          ],
        },
      ],
    },
  ],
  ['text directly in the document', { type: 'doc', content: [{ type: 'text', text: 'loose' }] }],
];

function sidecar(doc: unknown): File {
  const payload = { version: '0.4', title: 'Imported', doc, comments: [] };
  return new File([JSON.stringify(payload)], 'doc.openwrite.json', { type: 'application/json' });
}

describe('sidecar import against the editor schema', () => {
  it('imports a document the editor can read', async () => {
    const outcome = await readImportedFile(sidecar(READABLE_DOC), validator);

    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.file.content).toEqual({ kind: 'json', doc: READABLE_DOC });
      expect(outcome.file.title).toBe('Imported');
    }
  });

  it.each(STRUCTURAL_ERRORS)('rejects %s instead of putting it into the editor', async (_name, doc) => {
    // The schema creates these nodes without an error; only the check sees what is wrong.
    expect(schema.nodeFromJSON(doc)).toBeDefined();

    expect(await readImportedFile(sidecar(doc), validator)).toEqual({
      ok: false,
      error: 'Invalid OpenWrite JSON',
    });
  });
});
