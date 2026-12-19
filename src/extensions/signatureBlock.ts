import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import {
  DEFAULT_SIGNATURE_INK_COLOR,
  DEFAULT_SIGNATURE_WIDTH_PCT,
  formatSignatureBadge,
  normalizeSignatureAttributes,
  parseSignatureBlockHtml,
} from '../core/signatureBlock';
import { SignatureBlockView } from '../components/SignatureBlockView';
import type { SignatureBlockAttributes } from '../types/document';

export interface SignatureEditingTarget {
  pos: number;
  attrs: SignatureBlockAttributes;
}

export interface SignatureBlockOptions {
  onEditSignature?: (target: SignatureEditingTarget) => void;
}

export interface SignatureBlockStorage {
  editingTarget: SignatureEditingTarget | null;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    signatureBlock: {
      setSignatureBlock: (attrs: Partial<SignatureBlockAttributes>) => ReturnType;
      updateSignatureBlock: (attrs: Partial<SignatureBlockAttributes>, pos?: number) => ReturnType;
    };
  }
}

export const SignatureBlock = Node.create<SignatureBlockOptions, SignatureBlockStorage>({
  name: 'signatureBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return {
      onEditSignature: undefined,
    };
  },

  addStorage() {
    return {
      editingTarget: null,
    };
  },

  addAttributes() {
    return {
      src: { default: '' },
      signerName: { default: '' },
      signerRole: { default: '' },
      signedDate: { default: '' },
      signedPlace: { default: '' },
      status: { default: 'signed' },
      captureMode: { default: 'draw' },
      width: { default: DEFAULT_SIGNATURE_WIDTH_PCT },
      inkColor: { default: DEFAULT_SIGNATURE_INK_COLOR },
      fontStyle: { default: 'script' },
      svgPath: { default: '' },
      verificationDigestPreview: { default: '' },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-ow-signature="true"]',
        getAttrs: (dom) => {
          if (typeof dom === 'string') return false;
          const parsed = parseSignatureBlockHtml(dom);
          return parsed ? { ...parsed } : false;
        },
      },
      {
        tag: 'div[data-ow-signature]',
        getAttrs: (dom) => {
          if (typeof dom === 'string') return false;
          const parsed = parseSignatureBlockHtml(dom);
          return parsed ? { ...parsed } : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const attrs = normalizeSignatureAttributes(HTMLAttributes);
    const badge = formatSignatureBadge(attrs.status);
    const alt = attrs.signerName ? `Signature: ${attrs.signerName}` : 'Signature';

    const rootAttrs = mergeAttributes({
      'data-ow-signature': 'true',
      'data-signer-name': attrs.signerName,
      'data-signer-role': attrs.signerRole,
      'data-signed-date': attrs.signedDate,
      'data-signed-place': attrs.signedPlace,
      'data-status': attrs.status,
      'data-capture-mode': attrs.captureMode,
      'data-width': String(attrs.width),
      ...(attrs.inkColor ? { 'data-ink-color': attrs.inkColor } : {}),
      ...(attrs.fontStyle ? { 'data-font-style': attrs.fontStyle } : {}),
      ...(attrs.svgPath ? { 'data-svg-path': attrs.svgPath } : {}),
      ...(attrs.verificationDigestPreview
        ? { 'data-digest': attrs.verificationDigestPreview }
        : {}),
      class: `ow-signature-block ow-signature-status-${attrs.status}`,
      style: `width: ${attrs.width}%; max-width: 100%;`,
    });

    const visual = attrs.src
      ? ['div', { class: 'ow-signature-visual' }, ['img', { src: attrs.src, alt, class: 'ow-signature-img' }]]
      : ['div', { class: 'ow-signature-visual ow-signature-empty' }];

    const metaChildren: unknown[] = [
      ['span', { class: 'ow-signature-badge', 'data-signature-badge': attrs.status }, badge.text],
    ];
    if (attrs.signerName) metaChildren.push(['span', { class: 'ow-signature-signer' }, attrs.signerName]);
    if (attrs.signerRole) metaChildren.push(['span', { class: 'ow-signature-role' }, attrs.signerRole]);
    if (attrs.signedPlace) metaChildren.push(['span', { class: 'ow-signature-place' }, attrs.signedPlace]);
    if (attrs.signedDate) metaChildren.push(['span', { class: 'ow-signature-date' }, attrs.signedDate]);

    return ['div', rootAttrs, ['div', { class: 'ow-signature-card' }, visual, ['div', { class: 'ow-signature-meta' }, ...metaChildren]]];
  },

  addCommands() {
    return {
      setSignatureBlock:
        (rawAttrs) =>
        ({ commands }) => {
          const attrs = normalizeSignatureAttributes(rawAttrs);
          return commands.insertContent({ type: this.name, attrs });
        },

      updateSignatureBlock:
        (rawAttrs, pos) =>
        ({ state, dispatch }) => {
          let targetPos: number | null = typeof pos === 'number' ? pos : null;
          if (targetPos === null) {
            const { from } = state.selection;
            const atFrom = state.doc.nodeAt(from);
            if (atFrom?.type.name === this.name) {
              targetPos = from;
            } else {
              state.doc.descendants((node, p) => {
                if (targetPos !== null) return false;
                if (node.type.name === this.name && from >= p && from <= p + node.nodeSize) {
                  targetPos = p;
                  return false;
                }
                return true;
              });
            }
          }
          if (targetPos === null) return false;
          const existing = state.doc.nodeAt(targetPos);
          if (!existing || existing.type.name !== this.name) return false;
          const nextAttrs = normalizeSignatureAttributes({ ...existing.attrs, ...rawAttrs });
          if (dispatch) {
            dispatch(state.tr.setNodeMarkup(targetPos, undefined, nextAttrs));
          }
          return true;
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(SignatureBlockView);
  },
});
