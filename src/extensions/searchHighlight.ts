import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { clampMatchIndex, findMatchesInDoc, type FindMode } from '../core/findReplace';

export interface SearchHighlightState {
  query: string;
  matchCase: boolean;
  /** The mode the find bar searches with, so the marks match its list. */
  mode: FindMode;
  activeIndex: number;
}

export const searchHighlightPluginKey = new PluginKey<SearchHighlightState>('searchHighlight');

const EMPTY_SEARCH_STATE: SearchHighlightState = {
  query: '',
  matchCase: false,
  mode: 'plain',
  activeIndex: 0,
};

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    searchHighlight: {
      setSearchHighlight: (options: Partial<SearchHighlightState>) => ReturnType;
      clearSearchHighlight: () => ReturnType;
    };
  }
}

export const SearchHighlight = Extension.create({
  name: 'searchHighlight',

  addCommands() {
    return {
      setSearchHighlight:
        (options: Partial<SearchHighlightState>) =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            dispatch(
              tr.setMeta(searchHighlightPluginKey, {
                query: options.query ?? '',
                matchCase: Boolean(options.matchCase),
                mode: options.mode ?? 'plain',
                activeIndex: options.activeIndex ?? 0,
              }),
            );
          }
          return true;
        },
      clearSearchHighlight:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            dispatch(tr.setMeta(searchHighlightPluginKey, EMPTY_SEARCH_STATE));
          }
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<SearchHighlightState>({
        key: searchHighlightPluginKey,
        state: {
          init: () => EMPTY_SEARCH_STATE,
          apply: (tr, prev) => {
            const meta = tr.getMeta(searchHighlightPluginKey) as Partial<SearchHighlightState> | undefined;
            if (meta) {
              return {
                query: meta.query ?? '',
                matchCase: Boolean(meta.matchCase),
                mode: meta.mode ?? 'plain',
                activeIndex: meta.activeIndex ?? 0,
              };
            }
            return prev;
          },
        },
        props: {
          decorations(state) {
            const pluginState = searchHighlightPluginKey.getState(state);
            if (!pluginState || !pluginState.query) {
              return DecorationSet.empty;
            }
            const matches = findMatchesInDoc(
              state.doc,
              pluginState.query,
              pluginState.matchCase,
              pluginState.mode,
            );
            if (matches.length === 0) {
              return DecorationSet.empty;
            }
            const activeIdx = clampMatchIndex(pluginState.activeIndex, matches.length);
            const decorations = matches.map((match, idx) =>
              Decoration.inline(match.from, match.to, {
                class: idx === activeIdx ? 'ow-search-match is-active' : 'ow-search-match',
              }),
            );
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});
