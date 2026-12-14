import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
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
      },
      alt: {
        default: '',
      },
      width: {
        default: 75,
        parseHTML: (element) => {
          const attr = element.getAttribute('data-width');
          if (attr) return Math.min(100, Math.max(15, Number(attr) || 75));
          return 75;
        },
      },
      caption: {
        default: '',
      },
      align: {
        default: 'center' as ImageAlignment,
        parseHTML: (element) =>
          readAlignment(element.getAttribute('data-align') ?? element.style.textAlign),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'figure[data-ow-image]',
        getAttrs: (dom) => {
          if (typeof dom === 'string') return false;
          const img = dom.querySelector('img');
          if (!img) return false;
          const captionEl = dom.querySelector('figcaption');
          return {
            src: img.getAttribute('src') ?? '',
            alt: img.getAttribute('alt') ?? '',
            width: Number(img.getAttribute('data-width') ?? 75) || 75,
            caption: captionEl?.textContent ?? '',
            align: readAlignment(img.getAttribute('data-align')),
          };
        },
      },
      {
        tag: 'img[src]',
        getAttrs: (dom) => {
          if (typeof dom === 'string') return false;
          return {
            src: dom.getAttribute('src') ?? '',
            alt: dom.getAttribute('alt') ?? '',
            width: Number(dom.getAttribute('data-width') ?? 75) || 75,
            caption: '',
            align: readAlignment(dom.getAttribute('data-align')),
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const src = String(HTMLAttributes.src ?? '');
    const alt = String(HTMLAttributes.alt ?? '');
    const width = Math.min(100, Math.max(15, Number(HTMLAttributes.width ?? 75)));
    const caption = String(HTMLAttributes.caption ?? '');
    const align = readAlignment(HTMLAttributes.align);

    const imgAttrs = mergeAttributes({
      src,
      alt,
      'data-width': String(width),
      'data-align': align,
      style: `width: ${width}%; max-width: 100%; height: auto;`,
      class: 'ow-image-img',
    });

    const figureAttrs = {
      'data-ow-image': '',
      'data-align': align,
      class: 'ow-image-figure',
    };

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
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              src: attrs.src,
              alt: attrs.alt ?? '',
              width: attrs.width ?? 75,
              caption: attrs.caption ?? '',
              align: attrs.align ?? 'center',
            },
          }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageBlockView);
  },
});
