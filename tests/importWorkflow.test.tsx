// @vitest-environment happy-dom
/**
 * The import flow the way a person meets it: a file arrives through the
 * picker or is dropped on the sheet, `useDocumentIO` hands it to the
 * importer, and what comes back lands in the editor, in the title and on the
 * status line — or leaves the open document as it is.
 */
import { act, type SetStateAction } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Editor } from '@tiptap/core';
import type { DragEvent } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dropFile } from '../src/components/canvasDrop';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { useDocumentIO, type DocumentIO } from '../src/hooks/useDocumentIO';
import { I18nProvider, LOCALE_STORAGE_KEY } from '../src/i18n/context';
import { createAppEditor } from './helpers/appEditor';
import { craftArchive, deflatedBytes, type ArchivePart } from './helpers/craftedArchive';
import { shape } from './helpers/documentShape';
import { innerTable, odtWithCells } from './helpers/odtCells';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MiB = 1024 * 1024;

/** The package parts a Word file needs beside its document. */
const PACKAGE_PARTS: ArchivePart[] = [
  {
    name: '[Content_Types].xml',
    data: new TextEncoder().encode(
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
  },
  {
    name: '_rels/.rels',
    data: new TextEncoder().encode(
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
  },
];

/** What the shell keeps of an import: the hook, and the state it writes. */
interface Shell {
  io: DocumentIO;
  status: string;
  title: string;
}

function ImportShell({ editor, shell }: { editor: Editor; shell: Shell }) {
  const keep = (key: 'status' | 'title') => (value: SetStateAction<string>) => {
    shell[key] = typeof value === 'function' ? value(shell[key]) : value;
  };
  shell.io = useDocumentIO({
    editor,
    title: shell.title,
    comments: [],
    pageSetup: DEFAULT_PAGE_SETUP,
    author: 'Ada',
    tracking: false,
    cleanExport: false,
    setTitle: keep('title'),
    setComments: () => {},
    setPageSetup: () => {},
    setTracking: () => {},
    setAuthor: () => {},
    setPendingDraft: () => {},
    setActiveCommentId: () => {},
    setDocSnapshot: () => {},
    setActiveModal: () => {},
    setStatusMessage: keep('status'),
  });
  return null;
}

describe('Import flow, from the file to the sheet', () => {
  let editor: Editor;
  let shell: Shell;
  let root: Root | null = null;

  const mount = (locale: string) => {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    const container = document.createElement('div');
    act(() => {
      root?.unmount();
      root = createRoot(container);
      root.render(
        <I18nProvider>
          <ImportShell editor={editor} shell={shell} />
        </I18nProvider>,
      );
    });
  };

  const importFile = async (file: File): Promise<void> => {
    await act(async () => {
      await shell.io.handleImportFile(file);
    });
  };

  beforeEach(() => {
    editor = createAppEditor('<p>Open paragraph</p>');
    shell = { io: undefined as unknown as DocumentIO, status: '', title: 'Open document' };
    mount('en');
  });

  afterEach(() => {
    act(() => root?.unmount());
    editor.destroy();
  });

  it('turns a legacy Word file away and leaves the open document as it is', async () => {
    await importFile(new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])], 'legacy-report.doc'));
    expect(shell.status).toBe('File type .doc is not supported');
    expect(editor.getText()).toBe('Open paragraph');
    expect(shell.title).toBe('Open document');
  });

  it('speaks of the turned-away file in the language of the interface', async () => {
    mount('de');
    await importFile(new File(['x'], 'paper.pdf'));
    expect(shell.status).toBe('Der Dateityp .pdf wird nicht unterstützt');
  });

  it('names a file without an extension by its name', async () => {
    await importFile(new File(['x'], 'README'));
    expect(shell.status).toBe('File type README is not supported');
    expect(editor.getText()).toBe('Open paragraph');
  });

  it('does not take a file of an unreadable type that is dropped on the sheet', () => {
    const drop = (file: File) => {
      const event = {
        defaultPrevented: false,
        preventDefault: vi.fn(),
        dataTransfer: { files: [file] },
      } as unknown as DragEvent<HTMLElement>;
      const onImportFile = vi.fn();
      dropFile(event, editor, onImportFile);
      return { event, onImportFile, file };
    };

    const turnedAway = drop(new File(['x'], 'sheet.xls'));
    expect(turnedAway.onImportFile).not.toHaveBeenCalled();
    expect(turnedAway.event.preventDefault).not.toHaveBeenCalled();

    const taken = drop(new File(['# Heading'], 'notes.md'));
    expect(taken.onImportFile).toHaveBeenCalledWith(taken.file);
    expect(taken.event.preventDefault).toHaveBeenCalledTimes(1);
  });

  it('fails the import of a Word file that lies about its parts, and leaves the document as it is', async () => {
    const archive = craftArchive([
      ...PACKAGE_PARTS,
      { name: 'word/document.xml', method: 'deflate', data: deflatedBytes(65 * MiB), claimedSize: 100 },
    ]);
    await importFile(new File([archive], 'bomb.docx'));
    expect(shell.status).toBe('Import failed');
    expect(editor.getText()).toBe('Open paragraph');
    expect(shell.title).toBe('Open document');
  }, 20_000);

  it('lands a Markdown file with nested tasks as nested task items', async () => {
    await importFile(new File(['- [ ] Parent\n  - [ ] Child'], 'tasks.md'));
    expect(shape(editor.getJSON())).toBe('doc(taskList(taskItem[Parent](taskList(taskItem[Child]))))');
    expect(shell.title).toBe('tasks');
    expect(shell.status).toBe('Imported tasks.md');
  });

  it('lands an OpenDocument file with the table that is nested in a cell', async () => {
    await importFile(new File([await odtWithCells(`<text:p>Outer cell</text:p>${innerTable}`)], 'cells.odt'));
    expect(shape(editor.getJSON())).toBe(
      'doc(table(tableRow(tableCell[Outer cell](table(tableRow(tableCell[Inner cell]))))))',
    );
    expect(shell.status).toBe('Imported cells.odt');
  });

  it('lands a Markdown file that starts with a rule with the text between the rules', async () => {
    await importFile(new File(['---\nIntro paragraph\n\n---\nNext paragraph'], 'rules.md'));
    expect(shape(editor.getJSON())).toBe(
      'doc(horizontalRule, paragraph(Intro paragraph), horizontalRule, paragraph(Next paragraph))',
    );
  });

  it('turns a sidecar away that is not an OpenWrite document', async () => {
    const broken = JSON.stringify({ doc: { type: 'doc', content: [{ type: 'noSuchNode' }] } });
    await importFile(new File([broken], 'broken.openwrite.json'));
    expect(shell.status).toBe('Invalid OpenWrite JSON');
    expect(editor.getText()).toBe('Open paragraph');
  });

  it('replaces document and title with a sidecar the editor can read', async () => {
    const sidecar = JSON.stringify({
      doc: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'From the sidecar' }] }],
      },
      title: 'Sidecar title',
      comments: [],
    });
    await importFile(new File([sidecar], 'notes.openwrite.json'));
    expect(editor.getText()).toBe('From the sidecar');
    expect(shell.title).toBe('Sidecar title');
    expect(shell.status).toBe('Imported notes.openwrite.json');
  });
});
