import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { EditorState } from '@tiptap/pm/state';
import { createProofingPlugin, proofingPluginKey } from '../src/extensions/proofing';
import { createTrackChangesPlugin, trackChangesPluginKey } from '../src/extensions/trackChangesPlugin';

/**
 * The session hydration rebuilds the editor state, and ProseMirror runs `init`
 * on every plugin. A plugin that keeps the session state only in the editor
 * state therefore loses it there: the ignored words of the proofing come back
 * as findings, and the recording of the changes stops while the toolbar still
 * says it runs.
 */
describe('the session state survives the rebuild of the editor state', () => {
  it('keeps the ignored words of the proofing', () => {
    const schema = getSchema([StarterKit]);
    const plugin = createProofingPlugin();
    let state = EditorState.create({ schema, doc: schema.topNodeType.createAndFill()!, plugins: [plugin] });

    state = state.apply(state.tr.setMeta(proofingPluginKey, { ignored: ['the'] }));
    expect(proofingPluginKey.getState(state)?.ignored).toEqual(['the']);

    const rebuilt = EditorState.create({
      schema,
      doc: state.doc,
      plugins: state.plugins,
    });

    expect(proofingPluginKey.getState(rebuilt)?.ignored).toEqual(['the']);
  });

  it('keeps the recording of the changes and its author', () => {
    const schema = getSchema([StarterKit]);
    const editor = { state: null } as never;
    const plugin = createTrackChangesPlugin(editor);
    let state = EditorState.create({ schema, doc: schema.topNodeType.createAndFill()!, plugins: [plugin] });

    state = state.apply(state.tr.setMeta(trackChangesPluginKey, { tracking: true, author: 'Ada' }));
    expect(trackChangesPluginKey.getState(state)).toMatchObject({ tracking: true, author: 'Ada' });

    const rebuilt = EditorState.create({
      schema,
      doc: state.doc,
      plugins: state.plugins,
    });

    expect(trackChangesPluginKey.getState(rebuilt)).toMatchObject({ tracking: true, author: 'Ada' });
  });

  it('does not share the state between two plugins', () => {
    const schema = getSchema([StarterKit]);
    const first = createProofingPlugin();
    const second = createProofingPlugin();

    let firstState = EditorState.create({ schema, doc: schema.topNodeType.createAndFill()!, plugins: [first] });
    firstState = firstState.apply(firstState.tr.setMeta(proofingPluginKey, { ignored: ['the'] }));

    const secondState = EditorState.create({ schema, doc: schema.topNodeType.createAndFill()!, plugins: [second] });

    expect(proofingPluginKey.getState(secondState)?.ignored).toEqual([]);
  });
});
