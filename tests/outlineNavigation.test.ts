import { describe, expect, it } from 'vitest';
import {
  findActiveHeadingIndexFromDoc,
  findHeadingPositionInDoc,
  type OutlineTraversableDoc,
} from '../src/core/metrics';

function makeOutlineDoc(): OutlineTraversableDoc {
  const nodes = [
    { type: { name: 'heading' }, attrs: { level: 1 }, pos: 0 },
    { type: { name: 'paragraph' }, attrs: {}, pos: 15 },
    { type: { name: 'heading' }, attrs: { level: 4 }, pos: 40 },
    { type: { name: 'heading' }, attrs: { level: 2 }, pos: 60 },
    { type: { name: 'heading' }, attrs: { level: 3 }, pos: 90 },
  ];

  return {
    descendants(cb) {
      for (const n of nodes) {
        const res = cb({ type: n.type, attrs: n.attrs }, n.pos);
        if (res === false) {
          // leaf simulation
        }
      }
    },
  };
}

describe('Outline live TOC navigation', () => {
  it('tracks the active H1-H3 heading index from cursor position', () => {
    const doc = makeOutlineDoc();

    expect(findActiveHeadingIndexFromDoc(doc, 0)).toBe(0);
    expect(findActiveHeadingIndexFromDoc(doc, 25)).toBe(0);
    expect(findActiveHeadingIndexFromDoc(doc, 45)).toBe(0);
    expect(findActiveHeadingIndexFromDoc(doc, 60)).toBe(1);
    expect(findActiveHeadingIndexFromDoc(doc, 110)).toBe(2);
  });

  it('resolves exact ProseMirror positions for H1-H3 headings while skipping H4', () => {
    const doc = makeOutlineDoc();

    expect(findHeadingPositionInDoc(doc, 0)).toBe(1);
    expect(findHeadingPositionInDoc(doc, 1)).toBe(61);
    expect(findHeadingPositionInDoc(doc, 2)).toBe(91);
    expect(findHeadingPositionInDoc(doc, 3)).toBeNull();
  });
});
