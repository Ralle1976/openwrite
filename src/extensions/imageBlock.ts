import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { sanitizeHtmlUrl } from '../core/htmlSanitizer';
import { clampImageWidthPercent, readAltText } from '../core/imageAttrs';
import { getBlockedImagePlaceholder } from '../core/importGuards';
import { ImageBlockView } from '../components/ImageBlockView';

export interface ImageBlockAttributes {
  src: string;
  alt?: string;
  width?: number;
  caption?: string;
  align?: ImageAlignment;
}

/** Where a picture sits on the page. */
export type ImageAlignment = 'left' | 'center' | 'right' | 'inline';

export const IMAGE_ALIGNMENTS: ImageAlignment[] = ['left', 'center', 'right', 'inline'];

function readAlignment(value: unknown): ImageAlignment {
  if (value === 'left' || value === 'right' || value === 'inline') return value;
  return 'center';
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    imageBlock: {
      setImageBlock: (attrs: ImageBlockAttributes) => ReturnType;
    };
  }
}

export const ImageBlock = Node.create({
  name: 'image',
  group: 'block',
  draggable: true,
  atom: true,

  addAttributes() {
    return {
      src: {
        default: '',
        parseHTML: (element) => {
          const img = element.tagName.toUpperCase() === 'IMG' ? element : element.querySelector('img');
          return sanitizeHtmlUrl(img?.getAttribute('src') ?? '', true);
        },
      },
      alt: {
        default: '',
        // The default parser would turn "2024", "true" and "false" into a number or boolean.
        parseHTML: (element) => element.getAttribute('alt'),
      },
      width: {
        default: 75,
        // renderHTML writes the width on the <img> only, so a <figure> reads it from there.
        parseHTML: (element) =>
          clampImageWidthPercent(
            element.getAttribute('data-width') ?? element.querySelector('img')?.getAttribute('data-width'),
          ),
      },
      caption: {
        default: '',
      },
      align: {
        default: 'center' as ImageAlignment,
        parseHTML: (element) =>
          readAlignment(
            element.getAttribute('data-align') ??
              element.querySelector('img')?.getAttribute('data-align') ??
              element.style.textAlign,
          ),
      },
    };
  },

  parseHTML() {
    // Only collapse a <figure> into a single ImageBlock when it contains strictly
    // one direct image (or OpenWrite placeholder) and at most one <figcaption>;
    // galleries, text, tables, or nested figures fall through to preserve all children.
    const readSingleFigureImage = (dom: HTMLElement) => {
      let img: HTMLImageElement | null = null;
      let placeholder: HTMLElement | null = null;
      let captionEl: HTMLElement | null = null;

      for (const child of Array.from(dom.childNodes)) {
        if (child.nodeType === 8) continue;
        if (child.nodeType === 3) {
          if (child.textContent?.trim()) return false as const;
          continue;
        }
        if (child.nodeType !== 1) return false as const;

        const el = child as HTMLElement;
        const tag = el.tagName.toUpperCase();
        if (tag === 'IMG') {
          if (img || placeholder || el.classList.contains('ow-signature-img')) return false as const;
          img = el as HTMLImageElement;
        } else if (tag === 'FIGCAPTION') {
          if (captionEl || el.querySelector('img, figure, table')) return false as const;
          captionEl = el;
        } else if (
          dom.hasAttribute('data-ow-image') &&
          el.classList.contains('ow-image-placeholder') &&
          !img &&
          !placeholder &&
          !el.querySelector('img, figure, table')
        ) {
          placeholder = el;
        } else {
          return false as const;
        }
      }

      if (img) {
        return {
          src: sanitizeHtmlUrl(img.getAttribute('src') ?? '', true),
          alt: img.getAttribute('alt') ?? '',
          width: clampImageWidthPercent(img.getAttribute('data-width')),
          caption: captionEl?.textContent ?? '',
          align: readAlignment(img.getAttribute('data-align') ?? dom.getAttribute('data-align')),
        };
      }
      if (placeholder) {
        return {
          src: '',
          alt: placeholder.querySelector('.ow-image-placeholder-alt')?.textContent ?? '',
          width: 75,
          caption: captionEl?.textContent ?? '',
          align: readAlignment(dom.getAttribute('data-align')),
        };
      }
      return false as const;
    };

    return [
      {
        tag: 'figure[data-ow-image]',
        getAttrs: (dom) => (typeof dom === 'string' ? false : readSingleFigureImage(dom)),
      },
      {
        tag: 'figure',
        getAttrs: (dom) => (typeof dom === 'string' ? false : readSingleFigureImage(dom)),
      },
      {
        tag: 'img',
        getAttrs: (dom) => {
          if (typeof dom === 'string' || dom.classList.contains('ow-signature-img')) return false;
          return {
            src: sanitizeHtmlUrl(dom.getAttribute('src') ?? '', true),
            alt: dom.getAttribute('alt') ?? '',
            width: clampImageWidthPercent(dom.getAttribute('data-width')),
            caption: '',
            align: readAlignment(dom.getAttribute('data-align')),
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const src =
      typeof HTMLAttributes.src === 'string' ? sanitizeHtmlUrl(HTMLAttributes.src, true) : '';
    const alt = readAltText(HTMLAttributes.alt);
    const width = clampImageWidthPercent(HTMLAttributes.width);
    const caption = typeof HTMLAttributes.caption === 'string' ? HTMLAttributes.caption : '';
    const align = readAlignment(HTMLAttributes.align);

    const figureAttrs = {
      'data-ow-image': '',
      'data-align': align,
      class: 'ow-image-figure',
    };

    if (!src) {
      const placeholder = alt
        ? [
            'div',
            { class: 'ow-image-placeholder', role: 'status' },
            ['span', {}, getBlockedImagePlaceholder()],
            ['span', { class: 'ow-image-placeholder-alt' }, alt],
          ]
        : [
            'div',
            { class: 'ow-image-placeholder', role: 'status' },
            ['span', {}, getBlockedImagePlaceholder()],
          ];
      return caption
        ? ['figure', figureAttrs, placeholder, ['figcaption', { class: 'ow-image-caption' }, caption]]
        : ['figure', figureAttrs, placeholder];
    }

    const imgAttrs = mergeAttributes({
      src,
      alt,
      'data-width': String(width),
      'data-align': align,
      style: `width: ${width}%; max-width: 100%; height: auto;`,
      class: 'ow-image-img',
    });

    if (caption) {
      return [
        'figure',
        figureAttrs,
        ['img', imgAttrs],
        ['figcaption', { class: 'ow-image-caption' }, caption],
      ];
    }

    return ['figure', figureAttrs, ['img', imgAttrs]];
  },

  addCommands() {
    return {
      setImageBlock:
        (attrs: ImageBlockAttributes) =>
        ({ commands }) => {
          const safeSrc = typeof attrs.src === 'string' ? sanitizeHtmlUrl(attrs.src, true) : '';
          if (!safeSrc) return false;
          return commands.insertContent({
            type: this.name,
            attrs: {
              src: safeSrc,
              alt: typeof attrs.alt === 'string' ? attrs.alt : '',
              width: clampImageWidthPercent(attrs.width),
              caption: typeof attrs.caption === 'string' ? attrs.caption : '',
              align: attrs.align ?? 'center',
            },
          });
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageBlockView);
  },
});
