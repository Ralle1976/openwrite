import { describe, expect, it, vi } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { history, undo, undoDepth } from '@tiptap/pm/history';
import { EditorState, Plugin, PluginKey, Selection, type Transaction } from '@tiptap/pm/state';
import {
  applySessionDocument,
  parseSessionDocument,
  restoreSessionDocument,
  type HydrationTarget,
} from '../src/core/sessionHydration';

const START_DOC = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Demo content' }] }],
};

const STORED_DOC = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Stored heading' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Stored body' }] },
  ],
};
const STORED_TEXT = 'Stored headingStored body';

// As written by a newer build: the editor schema of this build has no `footnote`.
const UNREADABLE_DOC = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Stored body' }] },
    { type: 'footnote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'note' }] }] },
  ],
};

const NESTED_DOC = {
  type: 'doc',
  content: [{ type: 'doc', content: [{ type: 'paragraph' }] }],
};

/** An editor-like target driven by the real ProseMirror history plugin. */
function createEditor() {
  const schema = getSchema([StarterKit]);
  let state = EditorState.create({
    schema,
    doc: schema.nodeFromJSON(START_DOC),
    plugins: [history()],
  });
  const dispatch = (tr: Transaction) => {
    state = state.apply(tr);
  };
  const target: HydrationTarget = {
    schema,
    get state() {
      return state;
    },
    view: {
      updateState(next) {
        state = next;
      },
    },
  };
  return {
    schema,
    target,
    dispatch,
    type: (text: string) => dispatch(state.tr.insertText(text, state.doc.content.size)),
    text: () => state.doc.textContent,
    undo: () => undo(state, dispatch),
  };
}

describe('parseSessionDocument', () => {
  const schema = createEditor().schema;

  it('accepts a stored document the editor can render', () => {
    const node = parseSessionDocument(schema, STORED_DOC);
    expect(node?.textContent).toBe(STORED_TEXT);
  });

  it('rejects a node type the schema does not know', () => {
    expect(parseSessionDocument(schema, UNREADABLE_DOC)).toBeNull();
    // Without the unknown node the same document is readable, so the unknown
    // node alone is what rejects it.
    expect(parseSessionDocument(schema, { type: 'doc', content: UNREADABLE_DOC.content.slice(0, 1) }))
      .not.toBeNull();
  });

  it('rejects a document nested as a block', () => {
    expect(parseSessionDocument(schema, NESTED_DOC)).toBeNull();
  });

  it('rejects content that violates the content expression', () => {
    expect(
      parseSessionDocument(schema, {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'heading', attrs: { level: 1 } }] }],
      }),
    ).toBeNull();
  });

  it('rejects values that are not a renderable root document', () => {
    expect(parseSessionDocument(schema, STORED_DOC.content[1])).toBeNull();
    // A doc without any block violates its own `block+` content expression.
    expect(parseSessionDocument(schema, { type: 'doc' })).toBeNull();
    expect(parseSessionDocument(schema, null)).toBeNull();
    expect(parseSessionDocument(schema, 'doc')).toBeNull();
    expect(parseSessionDocument(schema, { attrs: {} })).toBeNull();
  });
});

describe('applySessionDocument', () => {
  it('shows the stored document and starts with an empty undo history', () => {
    const editor = createEditor();

    expect(applySessionDocument(editor.target, STORED_DOC)).toBe('applied');
    expect(editor.text()).toBe(STORED_TEXT);
    expect(undoDepth(editor.target.state)).toBe(0);
    expect(editor.undo()).toBe(false);
    expect(editor.text()).toBe(STORED_TEXT);
  });

  it('control: the same replacement as a transaction is undoable', () => {
    // This is the regression the module exists for. TipTap's `setContent`
    // replaces the document by transaction, so the first Ctrl+Z of a session
    // reverts the hydration and brings back the document the editor was
    // created with.
    const editor = createEditor();
    const { doc } = editor.target.state;
    const replaced = editor.target.state.tr.replaceWith(
      0,
      doc.content.size,
      editor.schema.nodeFromJSON(STORED_DOC),
    );
    editor.dispatch(replaced);

    expect(undoDepth(editor.target.state)).toBe(1);
    expect(editor.undo()).toBe(true);
    expect(editor.text()).toBe('Demo content');
  });

  it('control: the same replacement as a transaction moves the caret to the end', () => {
    // ProseMirror maps the selection through the replace step, so the session
    // used to open with the caret in the last block of the document while the
    // viewport showed its beginning.
    const editor = createEditor();
    const { doc } = editor.target.state;
    expect(editor.target.state.selection.from).toBe(1);

    editor.dispatch(editor.target.state.tr.replaceWith(0, doc.content.size, editor.schema.nodeFromJSON(STORED_DOC)));

    const { selection } = editor.target.state;
    expect(selection.from).toBe(editor.target.state.doc.content.size - 1);
    expect(selection.$from.parent.textContent).toBe('Stored body');
  });

  it('starts the session with the caret at the beginning of the stored document', () => {
    const editor = createEditor();
    // A selection made before the session loaded, as a click into the
    // read-only editor would leave it.
    editor.dispatch(editor.target.state.tr.setSelection(Selection.atEnd(editor.target.state.doc)));

    applySessionDocument(editor.target, STORED_DOC);

    const { selection } = editor.target.state;
    expect(selection.empty).toBe(true);
    expect(selection.from).toBe(1);
    expect(selection.$from.parent.textContent).toBe('Stored heading');
  });

  it('undoes an edit made after hydration exactly one step', () => {
    const editor = createEditor();
    applySessionDocument(editor.target, STORED_DOC);
    editor.type('!');

    expect(editor.text()).toBe(`${STORED_TEXT}!`);
    expect(editor.undo()).toBe(true);
    expect(editor.text()).toBe(STORED_TEXT);
    // Nothing lies behind the persisted document, so a second undo is a no-op.
    expect(editor.undo()).toBe(false);
    expect(editor.text()).toBe(STORED_TEXT);
  });

  it('drops a transaction that happened before hydration', () => {
    // `addToHistory: false` on the hydration would not be enough here: the
    // earlier transaction would stay in the history and its inverse would be
    // applied to the stored document on the first undo.
    const editor = createEditor();
    editor.type('fix-up dispatched before the session loaded');

    applySessionDocument(editor.target, STORED_DOC);

    expect(undoDepth(editor.target.state)).toBe(0);
    expect(editor.undo()).toBe(false);
    expect(editor.text()).toBe(STORED_TEXT);
  });

  it('falls back to a blank page when the stored document is unreadable', () => {
    const editor = createEditor();
    editor.type('fix-up dispatched before the session loaded');

    expect(applySessionDocument(editor.target, UNREADABLE_DOC)).toBe('unreadable');

    const { doc } = editor.target.state;
    expect(doc.childCount).toBe(1);
    expect(doc.firstChild?.type.name).toBe('paragraph');
    expect(editor.text()).toBe('');
    expect(undoDepth(editor.target.state)).toBe(0);
    expect(editor.undo()).toBe(false);
  });

  it('starts the state of the plugins empty, so the app writes its state into them again', () => {
    // The session rebuilds the state of the editor, so the undo history begins
    // with the stored document — and the state of every plugin starts empty
    // with it. The app keeps its own state in the plugins (the language of the
    // proofing, the words the writer ignored, the recording of the changes),
    // so it writes that state into them again when the session is loaded.
    const counterKey = new PluginKey<{ count: number }>('counter');
    const counter = new Plugin({
      key: counterKey,
      state: {
        init: () => ({ count: 0 }),
        apply: (tr, prev) => (tr.getMeta(counterKey) ? { count: prev.count + 1 } : prev),
      },
    });

    const schema = getSchema([StarterKit]);
    let state = EditorState.create({
      schema,
      doc: schema.nodeFromJSON(START_DOC),
      plugins: [counter],
    });
    const dispatch = (tr: Transaction) => {
      state = state.apply(tr);
    };
    const target: HydrationTarget = {
      schema,
      get state() {
        return state;
      },
      view: {
        updateState(next) {
          state = next;
        },
      },
    };

    dispatch(state.tr.setMeta(counterKey, true));
    expect(counterKey.getState(target.state)?.count).toBe(1);

    expect(applySessionDocument(target, STORED_DOC)).toBe('applied');
    expect(counterKey.getState(target.state)?.count).toBe(0);
  });

  it('keeps the schema and the plugin instances', () => {
    const editor = createEditor();
    const { plugins } = editor.target.state;

    applySessionDocument(editor.target, STORED_DOC);

    expect(editor.target.state.schema).toBe(editor.schema);
    expect(editor.target.state.plugins).toHaveLength(plugins.length);
    editor.target.state.plugins.forEach((plugin, index) => {
      expect(plugin).toBe(plugins[index]);
    });
  });
});

describe('restoreSessionDocument', () => {
  const keepsCopy = () => vi.fn(() => Promise.resolve(true));

  it('continues the session without keeping a copy when the document is readable', async () => {
    const editor = createEditor();
    const keepCopy = keepsCopy();

    expect(await restoreSessionDocument(editor.target, STORED_DOC, keepCopy)).toBe('applied');
    expect(editor.text()).toBe(STORED_TEXT);
    expect(keepCopy).not.toHaveBeenCalled();
  });

  it('reports the unreadable document as kept once the copy is stored', async () => {
    const editor = createEditor();
    const keepCopy = keepsCopy();

    expect(await restoreSessionDocument(editor.target, UNREADABLE_DOC, keepCopy)).toBe('unreadable');
    expect(keepCopy).toHaveBeenCalledWith(UNREADABLE_DOC);
    expect(editor.text()).toBe('');
  });

  it('keeps the session locked when no copy can be stored', async () => {
    const editor = createEditor();
    const keepCopy = vi.fn(() => Promise.resolve(false));

    expect(await restoreSessionDocument(editor.target, 'not a document', keepCopy)).toBe('unreadable-locked');
    expect(editor.text()).toBe('');
  });

  it('waits for the copy before it decides', async () => {
    const editor = createEditor();
    let finishCopy = () => {};
    const keepCopy = vi.fn(
      () => new Promise<boolean>((resolve) => { finishCopy = () => resolve(true); }),
    );

    const restoring = restoreSessionDocument(editor.target, UNREADABLE_DOC, keepCopy);
    let settled = false;
    void restoring.then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);

    finishCopy();
    expect(await restoring).toBe('unreadable');
  });
});
