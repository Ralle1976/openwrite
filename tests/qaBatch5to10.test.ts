// @vitest-environment happy-dom
/**
 * QA batch #5-#10: what the import does with a file it cannot read (#5), a
 * table cell that holds more than text (#7), a document that starts with a
 * thematic break (#8), a validator that throws (#9) and a nested task list
 * (#10). The archive limits of the same batch have their own file, and the
 * flow through the shell has its own.
 */
import { generateJSON, type JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { IMPORT_ACCEPT, isImportableFileName, readImportedFile } from '../src/core/documentImport';
import { importMarkdownDocument } from '../src/core/markdown';
import { importOdtBuffer } from '../src/core/odtCodec';
import { appExtensions } from './helpers/appEditor';
import { shape } from './helpers/documentShape';
import { innerTable, odtWithCells, picture } from './helpers/odtCells';

const importedHtml = async (content: string, name: string): Promise<string> => {
  const outcome = await readImportedFile(new File([content], name), () => true);
  expect(outcome.ok).toBe(true);
  return outcome.ok ? (outcome.file.content as { html: string }).html : '';
};

describe('QA Batch #5-#10 regressions', () => {
  it('#5: a file type OpenWrite cannot read is rejected instead of becoming the document', async () => {
    const bytes = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0xff]);
    const names = ['legacy-report.doc', 'sheet.xls', 'paper.pdf', 'bundle.zip', 'photo.png', 'README'];
    for (const name of names) {
      expect(await readImportedFile(new File([bytes], name), () => true)).toEqual({
        ok: false,
        error: 'Unsupported file type',
      });
    }
  });

  it('#5: the Markdown family still reads, whatever the case of its extension', async () => {
    for (const name of ['notes.md', 'notes.MARKDOWN', 'notes.txt']) {
      const outcome = await readImportedFile(new File(['# Heading'], name), () => true);
      expect(outcome).toEqual({
        ok: true,
        file: { content: { kind: 'html', html: '<h1>Heading</h1>' }, title: 'notes', comments: [], losses: [] },
      });
    }
  });

  it('#5: the pickers and the drop zone name the types the importer reads', () => {
    expect(IMPORT_ACCEPT).toBe('.docx,.odt,.md,.markdown,.txt,.html,.htm,.json,.owrite');
    for (const name of ['a.docx', 'b.ODT', 'c.md', 'd.markdown', 'e.txt', 'f.html', 'g.htm', 'h.json', 'i.owrite']) {
      expect(isImportableFileName(name)).toBe(true);
    }
    for (const name of ['draft.doc', 'sheet.xls', 'paper.pdf', 'photo.png', 'README']) {
      expect(isImportableFileName(name)).toBe(false);
    }
  });

  it('#7: a nested table inside a table cell is kept', async () => {
    const { html } = await importOdtBuffer(await odtWithCells(`<text:p>Outer cell</text:p>${innerTable}`), 'cells.odt');
    expect(shape(generateJSON(html, appExtensions()))).toBe(
      'doc(table(tableRow(tableCell[Outer cell](table(tableRow(tableCell[Inner cell]))))))',
    );
  });

  it('#7: a picture inside a table cell is kept, in a paragraph or anchored to the cell', async () => {
    const { html } = await importOdtBuffer(
      await odtWithCells(`<text:p>Logo cell${picture('as-char')}</text:p>`, picture('paragraph')),
      'cells.odt',
    );
    const cells = (generateJSON(html, appExtensions()).content?.[0]?.content?.[0]?.content ??
      []) as JSONContent[];
    const types = cells.map((cell) => cell.content?.map((node) => node.type));
    expect(types[0]).toEqual(['paragraph', 'image']);
    expect(types[1]).toContain('image');
    for (const cell of cells) {
      expect(JSON.stringify(cell)).toContain('data:image/png;base64,');
    }
  });

  it('#8: a document that starts with a thematic break keeps the text between the rules', async () => {
    // The rule behind the text makes the text a heading — the way Markdown reads it.
    const literal = await importMarkdownDocument('---\nIntro paragraph\n---\nNext paragraph', 'rules.md');
    expect(literal.html).toBe('<hr>\n<h2>Intro paragraph</h2>\n<p>Next paragraph</p>');
    expect(literal.title).toBe('rules');

    const spaced = await importMarkdownDocument('---\nIntro paragraph\n\n---\nNext paragraph', 'rules.md');
    expect(spaced.html).toBe('<hr>\n<p>Intro paragraph</p>\n<hr>\n<p>Next paragraph</p>');
  });

  it('#8: front matter still hands over its title', async () => {
    const { html, title } = await importMarkdownDocument(
      '---\ntitle: Release Checklist\nauthor: Engineering\n---\nBody',
      'checklist.md',
    );
    expect(title).toBe('Release Checklist');
    expect(html).not.toContain('Engineering');
    expect(html).toContain('<p>Body</p>');
  });

  it('#8: front matter that opens with a comment, quotes its key or lists values is still front matter', async () => {
    const { html, title } = await importMarkdownDocument(
      '---\n# the front matter of the release\n"title": Quoted\ntags:\n  - release\n  - draft\n---\nBody',
      'front.md',
    );
    expect(title).toBe('Quoted');
    expect(html).not.toContain('draft');
    expect(html).not.toContain('front matter');
    expect(html).toContain('<p>Body</p>');
  });

  it('#8: a block between two rules that holds no key stays in the document', async () => {
    const blank = await importMarkdownDocument('---\n\n---\nBody', 'blank.md');
    expect(blank.html).toBe('<hr>\n<hr>\n<p>Body</p>');

    // A rule, a heading and a rule: the way Markdown reads it.
    const comment = await importMarkdownDocument('---\n# Title\n---\nBody', 'comment.md');
    expect(comment.html).toBe('<hr>\n<h1>Title</h1>\n<hr>\n<p>Body</p>');
  });

  it('#9: a validator that throws ends as an error outcome', async () => {
    const file = new File(
      [JSON.stringify({ doc: { type: 'doc', content: [] }, title: 'x' })],
      'doc.openwrite.json',
    );
    await expect(
      readImportedFile(file, () => {
        throw new Error('validator exploded');
      }),
    ).resolves.toEqual({ ok: false, error: 'Import failed' });
  });

  it('#10: a nested task list becomes a task item under its parent, and nothing else', async () => {
    const { html } = await importMarkdownDocument('- [ ] Parent\n  - [ ] Child', 'tasks.md');
    expect(shape(generateJSON(html, appExtensions()))).toBe(
      'doc(taskList(taskItem[Parent](taskList(taskItem[Child]))))',
    );
  });

  it('#10: plain and task items nest by their own kind', async () => {
    const cases: [string, string][] = [
      ['- [x] Done\n  - note', 'doc(taskList(taskItem✓[Done](bulletList(listItem[note]))))'],
      ['- Projects\n  - [ ] task', 'doc(bulletList(listItem[Projects](taskList(taskItem[task]))))'],
      [
        '- [ ] A\n  - [ ] B\n    - [ ] C',
        'doc(taskList(taskItem[A](taskList(taskItem[B](taskList(taskItem[C]))))))',
      ],
      // A blank line alone keeps the items in one list; a text between them splits them.
      ['- [ ] first\n\n- [ ] second', 'doc(taskList(taskItem[first], taskItem[second]))'],
      [
        '- [ ] first\n\nText between\n\n- [ ] second',
        'doc(taskList(taskItem[first]), paragraph(Text between), taskList(taskItem[second]))',
      ],
    ];
    for (const [markdown, expected] of cases) {
      const { html } = await importMarkdownDocument(markdown, 'tasks.md');
      expect(shape(generateJSON(html, appExtensions()))).toBe(expected);
    }
  });

  it('#10: a list that already is a task list stays as it is', async () => {
    const typed = '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>Done</p></li></ul>';
    expect(await importedHtml(typed, 'typed.html')).toBe(typed);
    const boxed = await importedHtml('<ul><li><p><input type="checkbox" checked> x</p></li></ul>', 'boxed.html');
    expect(shape(generateJSON(boxed, appExtensions()))).toBe('doc(taskList(taskItem✓[x]))');
  });
});
