import type { JSONContent } from '@tiptap/core';

/**
 * A document as the editor holds it: `type[text](children)`, the text being
 * that of the node's leading paragraph; a tick marks a task item that is
 * checked. Made for reading a whole structure at a glance in an expectation.
 */
export function shape(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  const children = node.content ?? [];
  const lead = children[0];
  const text =
    lead?.type === 'paragraph' && (lead.content ?? []).every((child) => child.type === 'text')
      ? `[${(lead.content ?? []).map((child) => child.text).join('')}]`
      : '';
  const checked = node.type === 'taskItem' && node.attrs?.checked === true ? '✓' : '';
  const rest = (text ? children.slice(1) : children).map(shape).join(', ');
  return `${node.type}${checked}${text}${rest ? `(${rest})` : ''}`;
}
