// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';

import { buildExportFile } from '../src/core/documentExport';
import { importMarkdownDocument } from '../src/core/markdown';
import { extractPlainText } from '../src/core/metrics';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { TipTapNode } from '../src/types/document';

const ITEMS = new Set(['listItem', 'taskItem']);
const LISTS = new Set(['bulletList', 'orderedList', 'taskList']);

/** Every list item as `${depth}:${text}`, depth `1` being the outermost list. */
function outline(node: TipTapNode, depth = 0): string[] {
  if (ITEMS.has(node.type)) {
    const [label, ...rest] = node.content ?? [];
    return [`${depth}:${extractPlainText(label)}`, ...rest.flatMap((child) => outline(child, depth))];
  }
  return (node.content ?? []).flatMap((child) =>
    outline(child, LISTS.has(node.type) ? depth + 1 : depth),
  );
}

const text = (value: string): TipTapNode => ({ type: 'text', text: value });
const para = (value: string): TipTapNode => ({ type: 'paragraph', content: [text(value)] });
const item = (...content: TipTapNode[]): TipTapNode => ({ type: 'listItem', content });
const bullet = (...items: TipTapNode[]): TipTapNode => ({ type: 'bulletList', content: items });
const ordered = (...items: TipTapNode[]): TipTapNode => ({ type: 'orderedList', content: items });
const taskItem = (checked: boolean, ...content: TipTapNode[]): TipTapNode => ({
  type: 'taskItem',
  attrs: { checked },
  content,
});

const EIGHT_PLAIN_ITEMS = Array.from({ length: 8 }, (_, i) => item(para(`Item ${i + 1}`)));
const EIGHT_PLAIN_LINES = Array.from({ length: 8 }, (_, i) => `${i + 1}. Item ${i + 1}`);

/** A block holding a nested list and the Markdown it is written as. */
const CASES = [
  {
    where: 'a bullet list inside an ordered item',
    block: ordered(
      item(para('First'), bullet(item(para('a')), item(para('b')))),
      item(para('Second')),
    ),
    md: '1. First\n   - a\n   - b\n2. Second',
  },
  {
    where: 'a bullet list inside the ninth and the tenth ordered item',
    block: ordered(
      ...EIGHT_PLAIN_ITEMS,
      item(para('Nine'), bullet(item(para('a')))),
      item(para('Ten'), bullet(item(para('b')))),
      item(para('Eleven')),
    ),
    md: [...EIGHT_PLAIN_LINES, '9. Nine', '   - a', '10. Ten', '    - b', '11. Eleven'].join('\n'),
  },
  {
    where: 'an ordered list inside an ordered list inside a bullet item',
    block: bullet(
      item(
        para('Outer'),
        ordered(item(para('Inner'), ordered(item(para('Deep')))), item(para('Inner two'))),
      ),
    ),
    md: '- Outer\n  1. Inner\n     1. Deep\n  2. Inner two',
  },
  {
    where: 'a bullet list inside an ordered item inside a blockquote',
    block: {
      type: 'blockquote',
      content: [
        ordered(item(para('First'), bullet(item(para('a')), item(para('b')))), item(para('Second'))),
      ],
    },
    md: '> 1. First\n>    - a\n>    - b\n> 2. Second',
  },
  {
    where: 'a bullet list inside a task item',
    block: {
      type: 'taskList',
      content: [
        taskItem(true, para('Done'), bullet(item(para('nested')))),
        taskItem(false, para('Next')),
      ],
    },
    md: '- [x] Done\n  - nested\n- [ ] Next',
  },
];

describe('#71', () => {
  const editors: Editor[] = [];

  const open = (html: string) => {
    const editor = new Editor({
      extensions: [StarterKit, TaskList, TaskItem.configure({ nested: true })],
      content: html,
    });
    editors.push(editor);
    return editor;
  };

  afterEach(() => {
    for (const editor of editors) editor.destroy();
    editors.length = 0;
  });

  /** The file the export menu writes, read back by the Markdown import and opened in the editor. */
  const roundTrip = async (block: TipTapNode) => {
    const file = await buildExportFile({
      format: 'markdown',
      title: 'Nested',
      doc: { type: 'doc', content: [block] },
      comments: [],
      pageSetup: DEFAULT_PAGE_SETUP,
      author: 'Ada',
    });
    const exported = await file.blob.text();
    const imported = importMarkdownDocument(exported, 'ignored.md');
    return { exported, imported, reopened: open(imported.html) };
  };

  describe.each(CASES)('Markdown round trip of $where', ({ block, md }) => {
    it('writes what lies inside an item under the marker of the item', async () => {
      const { exported } = await roundTrip(block);
      expect(exported).toBe(`---\ntitle: Nested\n---\n\n${md}\n`);
    });

    it('reads every item back at its depth', async () => {
      const { imported, reopened } = await roundTrip(block);
      expect(imported.title).toBe('Nested');
      expect(outline(reopened.getJSON() as TipTapNode)).toEqual(outline(block));
    });
  });

  it('keeps hostile inline content inside a nested item inert across the round trip', async () => {
    const hostile: TipTapNode = {
      type: 'paragraph',
      content: [
        text('<img src=x onerror=alert(1)> '),
        { type: 'text', text: 'link', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] },
      ],
    };
    const block = ordered(item(para('First'), bullet(item(hostile))), item(para('Second')));
    const { imported, reopened } = await roundTrip(block);

    expect(imported.html).not.toContain('<img');
    expect(imported.html).not.toContain('javascript:');
    expect(outline(reopened.getJSON() as TipTapNode)).toEqual([
      '1:First',
      '2:<img src=x onerror=alert(1)> link',
      '1:Second',
    ]);
  });
});
