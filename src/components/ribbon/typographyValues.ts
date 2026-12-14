/**
 * Typography values of the block at the selection: the option lists the
 * ribbon shows (extended by the current value so it never disappears) and
 * the default look of the block under the caret.
 */

export function withCurrentValue<T extends string | number>(options: readonly T[], current: T | null): T[] {
  return current !== null && !options.includes(current) ? [...options, current] : [...options];
}

export const byNumber = (a: number, b: number) => a - b;

export function resolvedBlockTypography(block: { type: { name: string }; attrs: Record<string, unknown> }): {
  fontFamily: string;
  fontSizePt: number;
  lineHeight: number;
} {
  if (block.type.name === 'codeBlock') {
    return { fontFamily: 'Consolas', fontSizePt: 10.5, lineHeight: 1.5 };
  }
  if (block.type.name === 'heading') {
    const level = Number(block.attrs.level ?? 1);
    if (level === 1) return { fontFamily: 'Georgia', fontSizePt: 23, lineHeight: 1.22 };
    if (level === 2) return { fontFamily: 'Georgia', fontSizePt: 16.5, lineHeight: 1.3 };
    if (level === 3) return { fontFamily: 'Georgia', fontSizePt: 13.5, lineHeight: 1.65 };
    return { fontFamily: 'Georgia', fontSizePt: 12, lineHeight: 1.4 };
  }
  if (block.type.name === 'paragraph' && block.attrs.styleRole === 'title') {
    return { fontFamily: 'Georgia', fontSizePt: 24, lineHeight: 1.15 };
  }
  if (block.type.name === 'paragraph' && block.attrs.styleRole === 'subtitle') {
    return { fontFamily: 'Segoe UI', fontSizePt: 13, lineHeight: 1.4 };
  }
  return { fontFamily: 'Segoe UI', fontSizePt: 11.5, lineHeight: 1.65 };
}
