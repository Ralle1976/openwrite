import type { DocumentComment, TipTapNode } from '../types/document';

/**
 * Clean workspace start: OpenWrite opens ready to write immediately without
 * requiring users to clear demo content first. Ready-to-use examples & Word
 * templates live one click away in the "Beispiele & Vorlagen" gallery.
 */
export const DEFAULT_DOCUMENT_TITLE = '';

export const DEFAULT_COMMENTS: DocumentComment[] = [];

export const DEFAULT_DOCUMENT_CONTENT: TipTapNode = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

/**
 * Built-in multi-block sample fixture used by unit/round-trip test suites.
 */
export const SAMPLE_DOCUMENT_TITLE = 'Q4 Local-First Architecture Brief';

export const SAMPLE_COMMENTS: DocumentComment[] = [
  {
    id: 'note-1',
    author: 'Editorial Lead',
    text: 'Confirm offline persistence behavior across page reloads before sign-off.',
    quote: 'deterministic local-first storage',
    createdAt: '2026-12-01T09:30:00.000Z',
    resolved: false,
  },
];

export const SAMPLE_DOCUMENT_CONTENT: TipTapNode = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Q4 Local-First Architecture Brief' }],
    },
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'OpenWrite pairs calm editorial typography with ',
        },
        {
          type: 'text',
          marks: [{ type: 'comment', attrs: { commentId: 'note-1' } }],
          text: 'deterministic local-first storage',
        },
        {
          type: 'text',
          text: ', clean Markdown fluency, and standards-compliant OOXML (.docx) export.',
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: '1. Core Design Principles' }],
    },
    {
      type: 'blockquote',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Every document stays on your machine by default. No background telemetry, no forced cloud lock-in, and predictable print pagination before you export.',
            },
          ],
        },
      ],
    },
    {
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', marks: [{ type: 'bold' }], text: 'Structured Authoring: ' },
                {
                  type: 'text',
                  text: 'Use Markdown shortcuts (#, >, -, ```) or the top formatting ribbon seamlessly.',
                },
              ],
            },
          ],
        },
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', marks: [{ type: 'bold' }], text: 'Interoperable Formats: ' },
                {
                  type: 'text',
                  text: 'Import existing .docx or .md files and export clean OOXML packages or print-ready PDFs.',
                },
              ],
            },
          ],
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: '2. Format Compatibility Matrix' }],
    },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            {
              type: 'tableHeader',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Format' }] }],
            },
            {
              type: 'tableHeader',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Import' }] }],
            },
            {
              type: 'tableHeader',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Export' }] }],
            },
          ],
        },
        {
          type: 'tableRow',
          content: [
            {
              type: 'tableCell',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'OOXML (.docx)' }] }],
            },
            {
              type: 'tableCell',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Supported (Mammoth)' }] }],
            },
            {
              type: 'tableCell',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Supported (docx)' }] }],
            },
          ],
        },
        {
          type: 'tableRow',
          content: [
            {
              type: 'tableCell',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Markdown (.md)' }] }],
            },
            {
              type: 'tableCell',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Supported (CommonMark)' }] }],
            },
            {
              type: 'tableCell',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Supported (GFM)' }] }],
            },
          ],
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 3 },
      content: [{ type: 'text', text: 'Release Checklist' }],
    },
    {
      type: 'taskList',
      content: [
        {
          type: 'taskItem',
          attrs: { checked: true },
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'Verify local-first autosave persistence' }] },
          ],
        },
        {
          type: 'taskItem',
          attrs: { checked: false },
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'Review Paged Preview margins in A4 and Letter' }] },
          ],
        },
      ],
    },
    {
      type: 'codeBlock',
      attrs: { language: 'bash' },
      content: [{ type: 'text', text: 'npm run test && npm run build' }],
    },
  ],
};
