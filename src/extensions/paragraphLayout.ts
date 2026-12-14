import Heading from '@tiptap/extension-heading';
import Paragraph from '@tiptap/extension-paragraph';
import {
  normalizeLineHeight,
  normalizeTextAlign,
  parseStyleAttribute,
} from '../core/typography';

/**
 * Paragraph layout attributes: text alignment and line spacing.
 *
 * StarterKit ships a bare paragraph and heading, so both are extended with
 * the two layout attributes. They serialise into the same inline `style`
 * attribute the HTML export uses, which keeps one representation across the
 * editor, the HTML round trip and the page preview.
 */
const layoutAttributes = {
  textAlign: {
    default: null,
    parseHTML: (element: HTMLElement) =>
      normalizeTextAlign(parseStyleAttribute(element.getAttribute('style')).layout.textAlign),
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.textAlign ? { style: `text-align: ${attributes.textAlign}` } : {},
  },
  lineHeight: {
    default: null,
    parseHTML: (element: HTMLElement) =>
      normalizeLineHeight(parseStyleAttribute(element.getAttribute('style')).layout.lineHeight),
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.lineHeight ? { style: `line-height: ${attributes.lineHeight}` } : {},
  },
};

/**
 * The tracked change of the paragraph mark (`data-mark-kind` and companions).
 *
 * A break recorded by the change tracking lives on the paragraph, not on
 * text, so it travels as data attributes through the HTML round trip the
 * same way the change marks of the text do.
 */
const markChangeAttributes = {
  markChangeKind: {
    default: null,
    parseHTML: (element: HTMLElement) => {
      const kind = element.getAttribute('data-mark-kind');
      // A kind that is neither of the two is no change at all; keeping it
      // would carry a mark through every export that no review can resolve.
      return kind === 'insertion' || kind === 'deletion' ? kind : null;
    },
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.markChangeKind ? { 'data-mark-kind': String(attributes.markChangeKind) } : {},
  },
  markChangeId: {
    default: null,
    parseHTML: (element: HTMLElement) =>
      element.getAttribute('data-mark-kind') ? element.getAttribute('data-mark-change-id') : null,
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.markChangeKind ? { 'data-mark-change-id': String(attributes.markChangeId ?? '') } : {},
  },
  markChangeAuthor: {
    default: null,
    parseHTML: (element: HTMLElement) =>
      element.getAttribute('data-mark-kind') ? element.getAttribute('data-mark-author') : null,
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.markChangeKind ? { 'data-mark-author': String(attributes.markChangeAuthor ?? '') } : {},
  },
  markChangeDate: {
    default: null,
    parseHTML: (element: HTMLElement) =>
      element.getAttribute('data-mark-kind') ? element.getAttribute('data-mark-date') : null,
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.markChangeKind ? { 'data-mark-date': String(attributes.markChangeDate ?? '') } : {},
  },
};

export type ParagraphStyleRole = 'title' | 'subtitle';

const styleRoleAttributes = {
  styleRole: {
    default: null as ParagraphStyleRole | null,
    parseHTML: (element: HTMLElement) => {
      const value = element.getAttribute('data-style');
      return value === 'title' || value === 'subtitle' ? value : null;
    },
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.styleRole === 'title' || attributes.styleRole === 'subtitle'
        ? { 'data-style': attributes.styleRole }
        : {},
  },
};

export const ParagraphWithLayout = Paragraph.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...layoutAttributes,
      ...styleRoleAttributes,
      ...markChangeAttributes,
    };
  },
});

export const HeadingWithLayout = Heading.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...layoutAttributes,
      // A tracked paragraph mark rides on a heading the same way it rides on
      // a paragraph: the import of a reviewed file keeps both, the style and
      // the pending break.
      ...markChangeAttributes,
    };
  },
});
