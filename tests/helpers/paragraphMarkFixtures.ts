import type { TipTapNode } from '../../src/types/document';

/** The author and date every fixture change carries. */
export const AUTHOR = 'Ada';
export const DATE = '2026-12-07T10:00:00.000Z';

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** A paragraph whose break to the next one is a recorded change. */
export function markedParagraph(
  text: string,
  kind: 'insertion' | 'deletion',
  changeId: string,
  author = AUTHOR,
): TipTapNode {
  return {
    type: 'paragraph',
    attrs: {
      markChangeKind: kind,
      markChangeId: changeId,
      markChangeAuthor: author,
      markChangeDate: DATE,
    },
    content: [{ type: 'text', text }],
  };
}

export function plainParagraph(text: string): TipTapNode {
  return { type: 'paragraph', content: [{ type: 'text', text }] };
}

/** A heading whose break to the next block is a recorded change. */
export function markedHeading(
  text: string,
  kind: 'insertion' | 'deletion',
  changeId: string,
  author = AUTHOR,
): TipTapNode {
  return {
    type: 'heading',
    attrs: {
      level: 1,
      markChangeKind: kind,
      markChangeId: changeId,
      markChangeAuthor: author,
      markChangeDate: DATE,
    },
    content: [{ type: 'text', text }],
  };
}
