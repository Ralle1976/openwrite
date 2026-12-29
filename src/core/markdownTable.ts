import type { TipTapNode } from '../types/document';
import { sanitizeHtmlUrl } from './htmlCodec';
import { formatBlockedImagePlaceholderText } from './importGuards';
import { escapeMarkdownText } from './markdownEscape';
import { extractPlainText } from './metrics';

export interface TableCellSerializers {
  renderInline: (nodes?: TipTapNode[]) => string;
  formatUrl: (url: string) => string;
  formatCode: (code: string) => string;
}

function serializeCellList(
  node: TipTapNode,
  kind: 'bullet' | 'ordered' | 'task',
  serializers: TableCellSerializers,
): string {
  const items = node.content ?? [];
  return items
    .map((item, idx) => {
      const checked = Boolean(item.attrs?.checked);
      const prefix =
        kind === 'task'
          ? `[${checked ? 'x' : ' '}] `
          : kind === 'ordered'
            ? `${idx + 1}. `
            : '- ';
      const inner = (item.content ?? [])
        .map((child) => serializeTableCellBlock(child, serializers))
        .filter(Boolean)
        .join('<br>');
      return `${prefix}${inner}`.trim();
    })
    .filter(Boolean)
    .join('<br>');
}

function serializeTableCellBlock(
  block: TipTapNode,
  serializers: TableCellSerializers,
): string {
  switch (block.type) {
    case 'pageBreak':
      return '';
    case 'image': {
      const src = sanitizeHtmlUrl(String(block.attrs?.src ?? ''), true);
      const alt = escapeMarkdownText(
        String(block.attrs?.alt ?? '').replace(/\s+/g, ' ').trim(),
        false,
      );
      const caption = String(block.attrs?.caption ?? '').replace(/\s+/g, ' ').trim();
      if (src) {
        const img = `![${alt}](${serializers.formatUrl(src)})`;
        return caption ? `${img} *${escapeMarkdownText(caption, false)}*` : img;
      }
      return escapeMarkdownText(formatBlockedImagePlaceholderText(block.attrs), true);
    }
    case 'table': {
      const rows = block.content ?? [];
      return rows
        .map((row) =>
          (row.content ?? [])
            .map((cell) =>
              (cell.content ?? [])
                .map((child) => serializeTableCellBlock(child, serializers))
                .filter(Boolean)
                .join(' ')
                .trim(),
            )
            .filter(Boolean)
            .join(' '),
        )
        .filter(Boolean)
        .join('<br>');
    }
    case 'bulletList':
      return serializeCellList(block, 'bullet', serializers);
    case 'orderedList':
      return serializeCellList(block, 'ordered', serializers);
    case 'taskList':
      return serializeCellList(block, 'task', serializers);
    case 'blockquote':
      return (block.content ?? [])
        .map((child) => serializeTableCellBlock(child, serializers))
        .filter(Boolean)
        .join(' ');
    case 'codeBlock': {
      const code = extractPlainText(block, { finalText: true }).replace(/\r?\n/g, ' ');
      return code ? serializers.formatCode(code) : '';
    }
    case 'horizontalRule':
      return '---';
    default:
      return serializers.renderInline(block.content);
  }
}

/** Serialize a TipTap table into a single-line-per-row GFM pipe table, preserving cell images, lists, and nested tables. */
export function serializeMarkdownTable(
  node: TipTapNode,
  serializers: TableCellSerializers,
): string {
  const rows = node.content ?? [];
  if (rows.length === 0) return '';

  const matrix = rows.map((row) =>
    (row.content ?? []).map((cell) =>
      (cell.content ?? [])
        .map((p) => serializeTableCellBlock(p, serializers))
        .filter((part) => part.length > 0)
        .join(' ')
        .replace(/\r?\n/g, '<br>')
        .replace(/\|/g, '\\|')
        .trim(),
    ),
  );

  const colCount = Math.max(...matrix.map((r) => r.length), 1);
  const padRow = (r: string[]) => {
    const padded = [...r];
    while (padded.length < colCount) padded.push('');
    return `| ${padded.join(' | ')} |`;
  };

  const header = padRow(matrix[0] ?? []);
  const separator = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
  const body = matrix.slice(1).map(padRow);

  return [header, separator, ...body].join('\n');
}
