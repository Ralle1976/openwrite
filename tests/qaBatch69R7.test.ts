// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';

import { jsonToMarkdown, markdownToHtml } from '../src/core/markdown';
import { extractPlainText } from '../src/core/metrics';
import type { TipTapNode } from '../src/types/document';

const ITEMS = new Set(['listItem', 'taskItem']);
const LISTS = new Set(['bulletList', 'orderedList', 'taskList']);

/** Every list item as `${depth}:${text}`, depth `1` being the outermost list. */
function outline(node: TipTapNode, depth = 0): string[] {
  if (ITEMS.has(node.type)) {
    const [label, ...rest] = node.content ?? [];
    const check = node.type === 'taskItem' ? (node.attrs?.checked ? '[x] ' : '[ ] ') : '';
    return [`${depth}:${check}${extractPlainText(label)}`, ...rest.flatMap((child) => outline(child, depth))];
  }
  return (node.content ?? []).flatMap((child) =>
    outline(child, LISTS.has(node.type) ? depth + 1 : depth),
  );
}

/**
 * A list `levels` deep, indented two spaces per level: the first item of every
 * level holds the level below it, and every level ends with a sibling `b`.
 */
function nestedList(levels: number, marker: (depth: number, sibling: boolean) => string): string {
  const lines: string[] = [];
  for (let depth = 1; depth <= levels; depth += 1) {
    lines.push(`${'  '.repeat(depth - 1)}${marker(depth, false)}L${depth}`);
  }
  for (let depth = levels; depth >= 1; depth -= 1) {
    lines.push(`${'  '.repeat(depth - 1)}${marker(depth, true)}L${depth}b`);
  }
  return lines.join('\n');
}

const bullet = () => '- ';
/** A task list whose sibling on every level has the other checked state. */
const task = (depth: number, sibling: boolean) =>
  (depth % 2 === 1) === sibling ? '- [x] ' : '- [ ] ';
const quote = (md: string) => md.split('\n').map((line) => `> ${line}`).join('\n');

const THREE_LEVELS = ['1:L1', '2:L2', '3:L3', '3:L3b', '2:L2b', '1:L1b'];

describe('#69 R7', () => {
  const editors: Editor[] = [];

  const open = (markdown: string) => {
    const editor = new Editor({
      extensions: [StarterKit, TaskList, TaskItem.configure({ nested: true })],
      content: markdownToHtml(markdown),
    });
    editors.push(editor);
    return editor;
  };

  afterEach(() => {
    for (const editor of editors) editor.destroy();
    editors.length = 0;
  });

  describe.each([
    {
      where: 'a bullet list three levels deep',
      md: nestedList(3, bullet),
      want: THREE_LEVELS,
    },
    {
      where: 'a bullet list four levels deep',
      md: nestedList(4, bullet),
      want: ['1:L1', '2:L2', '3:L3', '4:L4', '4:L4b', '3:L3b', '2:L2b', '1:L1b'],
    },
    {
      where: 'a bullet list five levels deep',
      md: nestedList(5, bullet),
      want: [
        '1:L1', '2:L2', '3:L3', '4:L4', '5:L5',
        '5:L5b', '4:L4b', '3:L3b', '2:L2b', '1:L1b',
      ],
    },
    {
      where: 'a task list three levels deep',
      md: nestedList(3, task),
      want: ['1:[ ] L1', '2:[x] L2', '3:[ ] L3', '3:[x] L3b', '2:[ ] L2b', '1:[x] L1b'],
    },
    {
      where: 'a bullet list three levels deep inside a blockquote',
      md: quote(nestedList(3, bullet)),
      want: THREE_LEVELS,
    },
  ])('Markdown round trip of $where with siblings', ({ md, want }) => {
    /** The Markdown of the source document, once its structure is known to be the one under test. */
    const exportedOnce = () => {
      const source = open(md);
      expect(outline(source.getJSON() as TipTapNode)).toEqual(want);
      return jsonToMarkdown(source.getJSON() as TipTapNode).trim();
    };

    it('indents every level by two spaces', () => {
      expect(exportedOnce()).toBe(md);
    });

    it('reads the items back at their depth and with their checked state', () => {
      const reimported = open(exportedOnce());
      expect(outline(reimported.getJSON() as TipTapNode)).toEqual(want);
    });
  });
});
