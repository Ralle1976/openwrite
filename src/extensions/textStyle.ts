import { Mark, mergeAttributes } from '@tiptap/core';
import {
  isEmptyTextStyle,
  normalizeColor,
  normalizeFontFamily,
  normalizeFontSize,
  parseStyleAttribute,
} from '../core/typography';

/** Name of the mark that carries character typography. */
export const TEXT_STYLE_MARK_NAME = 'textStyle';

/**
 * Character typography: font family, font size, text colour and background
 * colour.
 *
 * The mark deliberately owns a fixed set of attributes instead of arbitrary
 * inline CSS. Imported documents therefore cannot inject styles, and every
 * exporter can map the four values onto its own format.
 */
export const TextStyle = Mark.create({
  name: TEXT_STYLE_MARK_NAME,
  priority: 100,

  addAttributes() {
    return {
      fontFamily: {
        default: null,
        parseHTML: (element) =>
          normalizeFontFamily(parseStyleAttribute(element.getAttribute('style')).textStyle.fontFamily),
        renderHTML: (attributes) =>
          attributes.fontFamily ? { style: `font-family: '${attributes.fontFamily}'` } : {},
      },
      fontSize: {
        default: null,
        parseHTML: (element) =>
          normalizeFontSize(parseStyleAttribute(element.getAttribute('style')).textStyle.fontSize),
        renderHTML: (attributes) =>
          attributes.fontSize ? { style: `font-size: ${attributes.fontSize}pt` } : {},
      },
      color: {
        default: null,
        parseHTML: (element) =>
          normalizeColor(parseStyleAttribute(element.getAttribute('style')).textStyle.color),
        renderHTML: (attributes) => (attributes.color ? { style: `color: ${attributes.color}` } : {}),
      },
      backgroundColor: {
        default: null,
        parseHTML: (element) =>
          normalizeColor(parseStyleAttribute(element.getAttribute('style')).textStyle.backgroundColor),
        renderHTML: (attributes) =>
          attributes.backgroundColor ? { style: `background-color: ${attributes.backgroundColor}` } : {},
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[style]',
        getAttrs: (element) => {
          if (typeof element === 'string') return false;
          const { textStyle } = parseStyleAttribute(element.getAttribute('style'));
          // A span without known typography is not a text style — refusing it
          // here keeps empty marks out of the document.
          return isEmptyTextStyle(textStyle) ? false : {};
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), 0];
  },
});
