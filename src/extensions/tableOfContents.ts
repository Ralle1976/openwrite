import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { TocBlockView } from '../components/TocBlockView';
import { DEFAULT_PAGE_SETUP } from '../core/pageSetup';
import type { PageSetup } from '../types/document';

export interface TableOfContentsOptions {
  getPageSetup: () => PageSetup;
}

export interface TableOfContentsAttributes {
  maxLevel?: number;
  title?: string;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    tableOfContents: {
      insertTableOfContents: (attrs?: TableOfContentsAttributes) => ReturnType;
    };
  }
}

/**
 * Automatic Table of Contents block generated from document H1-H3 headings.
 * Renders live clickable jump entries with calculated page numbers in Write,
 * Paged Preview, and PDF export.
 */
export const TableOfContents = Node.create<TableOfContentsOptions>({
  name: 'tableOfContents',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return {
      getPageSetup: () => DEFAULT_PAGE_SETUP,
    };
  },

  addAttributes() {
    return {
      maxLevel: {
        default: 3,
        parseHTML: (element) => {
          const raw = Number(element.getAttribute('data-max-level') ?? 3);
          return Number.isFinite(raw) ? Math.min(3, Math.max(1, raw)) : 3;
        },
      },
      title: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-toc-title') ?? '',
      },
    };
  },

  parseHTML() {
    return [
      { tag: 'nav[data-ow-toc]' },
      { tag: 'div[data-ow-toc]' },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const maxLevel = Math.min(3, Math.max(1, Number(HTMLAttributes.maxLevel ?? 3) || 3));
    const title = String(HTMLAttributes.title ?? '');
    return [
      'div',
      mergeAttributes({
        'data-ow-toc': '',
        'data-max-level': String(maxLevel),
        ...(title ? { 'data-toc-title': title } : {}),
        class: 'ow-toc-block',
      }),
    ];
  },

  addCommands() {
    return {
      insertTableOfContents:
        (attrs?: TableOfContentsAttributes) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              maxLevel: attrs?.maxLevel ?? 3,
              title: attrs?.title ?? '',
            },
          }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(TocBlockView);
  },
});
