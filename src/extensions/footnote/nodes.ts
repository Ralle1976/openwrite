/**
 * The nodes of the footnote system.
 *
 * The reference is an inline atom in the body text; the note itself lives in
 * a trailing `footnotesList` block. Both sides of a note live in the document
 * JSON, so autosave, the sidecar and tracked changes inside notes come for
 * free.
 */
import { Node, mergeAttributes } from '@tiptap/core';
import {
  asFootnoteKind,
  isSafeFootnoteId,
  type FootnoteKind,
} from '../../core/footnotes';

export interface InsertFootnoteOptions {
  kind?: FootnoteKind;
  text?: string;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    footnote: {
      /** Insert a footnote reference and its note in one undo step. */
      insertFootnote: (options?: InsertFootnoteOptions) => ReturnType;
      /** Replace the text body of an existing footnote or endnote node in one undo step. */
      updateFootnoteText: (id: string, text: string) => ReturnType;
      /** Remove a footnote reference (and its paired note via invariant) by ID. */
      removeFootnoteById: (id: string) => ReturnType;
    };
  }
}

/** The inline atom that points at a note. */
export const FootnoteReference = Node.create({
  name: 'footnoteReference',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      footnoteId: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-footnote-id') ?? '',
        renderHTML: (attributes) => ({ 'data-footnote-id': attributes.footnoteId }),
      },
      kind: {
        default: 'footnote',
        parseHTML: (element) => asFootnoteKind(element.getAttribute('data-footnote-kind')),
        renderHTML: (attributes) => ({ 'data-footnote-kind': asFootnoteKind(attributes.kind) }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'sup.ow-footnote-ref',
        getAttrs: (element) => {
          const id = (element as Element).getAttribute('data-footnote-id');
          return isSafeFootnoteId(id) ? null : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['sup', mergeAttributes(HTMLAttributes, { class: 'ow-footnote-ref' })];
  },
});

/** One note: its content blocks, carrying the id its references point at. */
export const Footnote = Node.create({
  name: 'footnote',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-footnote-id') ?? null,
        renderHTML: (attributes) => ({ 'data-footnote-id': attributes.id }),
      },
      kind: {
        default: 'footnote',
        parseHTML: (element) => asFootnoteKind(element.getAttribute('data-footnote-kind')),
        renderHTML: (attributes) => ({ 'data-footnote-kind': asFootnoteKind(attributes.kind) }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div.ow-footnote',
        getAttrs: (element) => {
          const id = (element as Element).getAttribute('data-footnote-id');
          return isSafeFootnoteId(id) ? null : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: 'ow-footnote' }), 0];
  },
});

/** The trailing block that holds every note of the document. */
export const FootnotesList = Node.create({
  name: 'footnotesList',
  group: 'block',
  content: 'footnote+',
  defining: true,

  parseHTML() {
    return [
      {
        tag: 'div.ow-footnotes',
        getAttrs: (element) =>
          (element as Element).getAttribute('data-ow-footnotes') ? null : false,
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { class: 'ow-footnotes', 'data-ow-footnotes': 'true' }),
      0,
    ];
  },
});
