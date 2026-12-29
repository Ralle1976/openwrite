import { describe, expect, it } from 'vitest';
import { importMarkdownDocument, jsonToMarkdown, markdownToHtml } from '../src/core/markdown';
import { SAMPLE_COMMENTS, SAMPLE_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import type { TipTapNode } from '../src/types/document';

describe('Markdown serialization and parsing (AT-1)', () => {
  it('serializes headings, bold, lists, tables, tasks, blockquotes, and code blocks', () => {
    const md = jsonToMarkdown(SAMPLE_DOCUMENT_CONTENT);
    expect(md).toContain('# Q4 Local-First Architecture Brief');
    expect(md).toContain('## 1. Core Design Principles');
    expect(md).toContain('> Every document stays on your machine by default.');
    expect(md).toContain('- **Structured Authoring: **Use Markdown shortcuts');
    expect(md).toContain('| Format | Import | Export |');
    expect(md).toContain('- [x] Verify local-first autosave persistence');
    expect(md).toContain('```bash\nnpm run test && npm run build\n```');
  });

  it('parses CommonMark/GFM markdown into clean HTML', () => {
    const html = markdownToHtml('# Title\n\nHello **world**.\n\n- Item A\n- Item B\n');
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<strong>world</strong>');
    expect(html).toContain('<li>Item A</li>');
  });

  it('serializes embedded images with alt-text/caption and margin notes', () => {
    const docWithImage: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: {
            src: 'data:image/png;base64,iVBORw0KGgo=',
            alt: 'Architecture diagram',
            caption: 'Figure 1: Local-first sync flow',
          },
        },
      ],
    };
    const md = jsonToMarkdown(docWithImage, SAMPLE_COMMENTS);
    expect(md).toContain('![Architecture diagram](data:image/png;base64,iVBORw0KGgo=)');
    expect(md).toContain('*Figure 1: Local-first sync flow*');
    expect(md).toContain('## Margin Notes');
    expect(md).toContain('[Open] Editorial Lead');
  });

  it('exports the final text: a tracked deletion is not written into the Markdown file', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'The report is finished' },
            {
              type: 'text',
              text: ' draft status',
              marks: [
                {
                  type: 'deletion',
                  attrs: { changeId: 'c-1', author: 'Ada', date: '2026-12-07T00:00:00.000Z' },
                },
              ],
            },
            {
              type: 'text',
              text: ' and reviewed.',
              marks: [
                {
                  type: 'insertion',
                  attrs: { changeId: 'c-2', author: 'Ada', date: '2026-12-07T00:00:00.000Z',
                  },
                },
              ],
            },
          ],
        },
      ],
    };
    const md = jsonToMarkdown(doc);
    expect(md).toContain('The report is finished and reviewed.');
    expect(md).not.toContain('draft status');
  });

  it('normalizes GFM task lists and YAML frontmatter on markdown import (v0.6)', () => {
    const raw = `---
title: Release Checklist
author: Engineering
---

# Release Checklist

- [x] Run unit tests
- [ ] Verify visual proof
`;
    const imported = importMarkdownDocument(raw, 'ignored-filename.md');
    expect(imported.title).toBe('Release Checklist');
    expect(imported.html).not.toContain('author: Engineering');
    expect(imported.html).toContain('<ul data-type="taskList">');
    expect(imported.html).toContain('<li data-type="taskItem" data-checked="true">Run unit tests</li>');
    expect(imported.html).toContain('<li data-type="taskItem" data-checked="false">Verify visual proof</li>');

    const fromHeading = importMarkdownDocument('# Heading Title\n\nBody text.');
    expect(fromHeading.title).toBe('Heading Title');

    const fromFilename = importMarkdownDocument('Plain paragraph only.', 'meeting-notes.markdown');
    expect(fromFilename.title).toBe('meeting-notes');
  });
});
describe('QA-Batch #72-#76 list-in-list markdown export fidelity', () => {
  it('#72 keeps a code block inside a list item fenced', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [{
        type: 'orderedList',
        attrs: { start: 1 },
        content: [{
          type: 'listItem',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'intro' }] },
            {
              type: 'codeBlock',
              attrs: { language: 'bash' },
              content: [{ type: 'text', text: 'npm run test\nnpm run build\n' }],
            },
          ],
        }],
      }],
    };
    const md = jsonToMarkdown(doc);
    expect(md).toContain('1. intro');
    expect(md).toContain('   ```bash');
    expect(md).toContain('   npm run test');
    expect(md).toContain('   npm run build');
    expect(md).toContain('   ```');
  });

  it('#73 keeps a table inside a list item as GFM pipe table', () => {
    const cell = (text: string) => ({ type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
    const doc: TipTapNode = {
      type: 'doc',
      content: [{
        type: 'bulletList',
        content: [{
          type: 'listItem',
          content: [{
            type: 'table',
            content: [
              { type: 'tableRow', content: [{ type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] }] }, { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'B' }] }] }] },
              { type: 'tableRow', content: [cell('1'), cell('2')] },
            ],
          }],
        }],
      }],
    };
    const md = jsonToMarkdown(doc);
    expect(md).toContain('| A | B |');
    expect(md).toContain('| --- | --- |');
    expect(md).toContain('| 1 | 2 |');
  });

  it('#74 preserves the ordered-list start attribute', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [{
        type: 'orderedList',
        attrs: { start: 5 },
        content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'fifth' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'sixth' }] }] },
        ],
      }],
    };
    const md = jsonToMarkdown(doc);
    expect(md).toContain('5. fifth');
    expect(md).toContain('6. sixth');
    expect(md).not.toContain('1. fifth');
  });

  it('#75 separates a paragraph after a nested list with a blank line', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [{
        type: 'bulletList',
        content: [{
          type: 'listItem',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'outer' }] },
            { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'nested' }] }] }] },
            { type: 'paragraph', content: [{ type: 'text', text: 'after nested' }] },
          ],
        }],
      }],
    };
    const md = jsonToMarkdown(doc);
    expect(md).toContain('- outer');
    expect(md).toContain('  - nested');
    expect(md).toMatch(/  - nested\n\n  after nested/);
  });

  it('#76 keeps an empty item holding only a nested list as a list item', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [{
        type: 'orderedList',
        attrs: { start: 1 },
        content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one' }] }] },
          { type: 'listItem', content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'sub' }] }] }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'three' }] }] },
        ],
      }],
    };
    const md = jsonToMarkdown(doc);
    expect(md).toContain('1. one');
    expect(md).toContain('2. - sub');
    expect(md).toContain('3. three');
  });
});
