import { Node, mergeAttributes } from '@tiptap/core';
import { formatInlineCitationText } from '../core/sources';

export interface InsertCitationAttributes {
  sourceId: string;
  citationKey: string;
  label?: string;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    citation: {
      /** Insert an inline citation badge linked to a Bibliography source. */
      insertCitation: (attrs: InsertCitationAttributes) => ReturnType;
    };
  }
}

/** Inline atom node referencing a source entry by ID and citation key. */
export const Citation = Node.create({
  name: 'citation',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      sourceId: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-source-id') ?? '',
      },
      citationKey: {
        default: 'ref',
        parseHTML: (element) => element.getAttribute('data-citation-key') ?? 'ref',
      },
      label: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-citation-label') ?? '',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-ow-citation]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const sourceId = String(node.attrs.sourceId ?? '');
    const citationKey = String(node.attrs.citationKey ?? 'ref');
    const label = String(node.attrs.label ?? '');
    const text = formatInlineCitationText(citationKey || label || 'ref');
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-ow-citation': 'true',
        ...(sourceId ? { 'data-source-id': sourceId } : {}),
        'data-citation-key': citationKey,
        ...(label ? { 'data-citation-label': label } : {}),
        class: 'ow-citation-chip',
      }),
      text,
    ];
  },

  addCommands() {
    return {
      insertCitation:
        (attrs: InsertCitationAttributes) =>
        ({ commands }) =>
          commands.insertContent([
            {
              type: this.name,
              attrs: {
                sourceId: attrs.sourceId,
                citationKey: attrs.citationKey,
                label: attrs.label ?? '',
              },
            },
            { type: 'text', text: ' ' },
          ]),
    };
  },
});
