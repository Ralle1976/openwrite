import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { BibliographyBlockView } from '../components/BibliographyBlockView';
import type { DocumentSource } from '../types/document';

export interface BibliographyOptions {
  getSources: () => DocumentSource[];
  onOpenSourcesPanel?: () => void;
}

export interface BibliographyAttributes {
  title?: string;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    bibliography: {
      /** Insert a live Bibliography / Sources block at the current document position. */
      insertBibliography: (attrs?: BibliographyAttributes) => ReturnType;
    };
  }
}

/** Block node rendering all registered DocumentSources inside the document canvas. */
export const Bibliography = Node.create<BibliographyOptions>({
  name: 'bibliography',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return {
      getSources: () => [],
      onOpenSourcesPanel: undefined,
    };
  },

  addAttributes() {
    return {
      title: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-bibliography-title') ?? '',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-ow-bibliography]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const title = String(HTMLAttributes.title ?? '');
    return [
      'div',
      mergeAttributes({
        'data-ow-bibliography': '',
        ...(title ? { 'data-bibliography-title': title } : {}),
        class: 'ow-bibliography-block',
      }),
    ];
  },

  addCommands() {
    return {
      insertBibliography:
        (attrs?: BibliographyAttributes) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              title: attrs?.title ?? '',
            },
          }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(BibliographyBlockView);
  },
});
