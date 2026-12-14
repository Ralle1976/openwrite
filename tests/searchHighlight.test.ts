import { describe, expect, it } from 'vitest';
import { Schema } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import type { Decoration, DecorationSet } from '@tiptap/pm/view';
import { SearchHighlight, searchHighlightPluginKey } from '../src/extensions/searchHighlight';

const testSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      group: 'block',
      content: 'inline*',
      toDOM: () => ['p', 0],
    },
    text: { group: 'inline' },
  },
  marks: {},
});

function createSearchState(paragraphs: string[]) {
  const doc = testSchema.node(
    'doc',
    null,
    paragraphs.map((text) =>
      testSchema.node('paragraph', null, text ? [testSchema.text(text)] : []),
    ),
  );
  const plugins = SearchHighlight.config.addProseMirrorPlugins!.call({
    name: 'searchHighlight',
    options: {},
    storage: {},
    editor: {} as never,
    type: null as never,
    parent: undefined,
  });
  return EditorState.create({ doc, plugins });
}

function getDecorations(state: EditorState): Decoration[] {
  const plugin = searchHighlightPluginKey.get(state);
  const decosFn = plugin?.props.decorations;
  if (!decosFn) return [];
  const set = decosFn.call(plugin, state) as DecorationSet | undefined;
  return set ? set.find() : [];
}

describe('SearchHighlight ProseMirror extension (v0.6)', () => {
  it('highlights all matches and marks the active match distinctly without mutating doc HTML', () => {
    let state = createSearchState([
      'OpenWrite opens local docs.',
      'Another open note.',
    ]);

    state = state.apply(
      state.tr.setMeta(searchHighlightPluginKey, {
        query: 'open',
        matchCase: false,
        activeIndex: 1,
      }),
    );

    const decos = getDecorations(state);
    expect(decos).toHaveLength(3);
    const classes = decos.map(
      (d) => (d as unknown as { type?: { attrs?: { class?: string } } }).type?.attrs?.class,
    );
    expect(classes).toEqual([
      'ow-search-match',
      'ow-search-match is-active',
      'ow-search-match',
    ]);

    // Verify document state has zero highlight markup or mark pollution
    expect(state.doc.textContent).toBe('OpenWrite opens local docs.Another open note.');
    expect(JSON.stringify(state.doc.toJSON())).not.toContain('ow-search-match');
  });

  it('respects matchCase and clears all decorations cleanly', () => {
    let state = createSearchState(['OpenWrite open']);

    state = state.apply(
      state.tr.setMeta(searchHighlightPluginKey, {
        query: 'Open',
        matchCase: true,
        activeIndex: 0,
      }),
    );
    expect(getDecorations(state)).toHaveLength(1);

    state = state.apply(
      state.tr.setMeta(searchHighlightPluginKey, {
        query: '',
        matchCase: false,
        activeIndex: 0,
      }),
    );
    expect(getDecorations(state)).toHaveLength(0);
  });
});
