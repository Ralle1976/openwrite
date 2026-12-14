/**
 * TipTap node builders shared by the built-in document templates.
 *
 * The builders keep the template content declarative: a template reads as the
 * document it produces, not as the object graph underneath it.
 */
import type { TipTapMark, TipTapNode } from '../../types/document';

export function p(...content: TipTapNode[]): TipTapNode {
  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
}

export function pStyled(
  attrs: Record<string, unknown>,
  ...content: TipTapNode[]
): TipTapNode {
  return content.length > 0
    ? { type: 'paragraph', attrs, content }
    : { type: 'paragraph', attrs };
}

export function t(text: string, marks?: TipTapMark[]): TipTapNode {
  return marks ? { type: 'text', text, marks } : { type: 'text', text };
}

export function styledText(
  text: string,
  style: {
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    color?: string;
    fontSize?: number;
    fontFamily?: string;
    backgroundColor?: string;
  },
): TipTapNode {
  const marks: TipTapMark[] = [];
  if (style.bold) marks.push({ type: 'bold' });
  if (style.italic) marks.push({ type: 'italic' });
  if (style.underline) marks.push({ type: 'underline' });
  const textStyleAttrs: Record<string, unknown> = {};
  if (style.color) textStyleAttrs.color = style.color;
  if (style.fontSize) textStyleAttrs.fontSize = style.fontSize;
  if (style.fontFamily) textStyleAttrs.fontFamily = style.fontFamily;
  if (style.backgroundColor) textStyleAttrs.backgroundColor = style.backgroundColor;
  if (Object.keys(textStyleAttrs).length > 0) {
    marks.push({ type: 'textStyle', attrs: textStyleAttrs });
  }
  return marks.length > 0 ? { type: 'text', text, marks } : { type: 'text', text };
}

export function ins(text: string, changeId: string, author: string, date: string): TipTapNode {
  return {
    type: 'text',
    text,
    marks: [{ type: 'insertion', attrs: { changeId, author, date } }],
  };
}

export function del(text: string, changeId: string, author: string, date: string): TipTapNode {
  return {
    type: 'text',
    text,
    marks: [{ type: 'deletion', attrs: { changeId, author, date } }],
  };
}

export function commentSpan(text: string, commentId: string): TipTapNode {
  return {
    type: 'text',
    text,
    marks: [{ type: 'comment', attrs: { commentId } }],
  };
}

export function h(level: 1 | 2 | 3, text: string): TipTapNode {
  return { type: 'heading', attrs: { level }, content: [t(text)] };
}

export function li(content: TipTapNode[]): TipTapNode {
  return { type: 'listItem', content };
}

export function task(checked: boolean, text: string): TipTapNode {
  return { type: 'taskItem', attrs: { checked }, content: [p(t(text))] };
}

export function th(text: string, attrs?: Record<string, unknown>): TipTapNode {
  return { type: 'tableHeader', ...(attrs ? { attrs } : {}), content: [p(t(text))] };
}

export function td(text: string, attrs?: Record<string, unknown>): TipTapNode {
  return { type: 'tableCell', ...(attrs ? { attrs } : {}), content: [p(t(text))] };
}

export function richCell(
  blocks: TipTapNode[],
  attrs?: Record<string, unknown>,
  header = false,
): TipTapNode {
  return {
    type: header ? 'tableHeader' : 'tableCell',
    ...(attrs ? { attrs } : {}),
    content: blocks,
  };
}

export const pb = (): TipTapNode => ({ type: 'pageBreak' });
export const hr = (): TipTapNode => ({ type: 'horizontalRule' });
export const toc = (): TipTapNode => ({ type: 'tableOfContents', attrs: { maxLevel: 3 } });
