import { marked } from 'marked';
import type { DocumentComment, DocumentSource, TipTapMark, TipTapNode } from '../types/document';
import { sanitizeHtmlUrl, sanitizeImportedHtml } from './htmlCodec';
import { extractPlainText, isTrackedDeletion } from './metrics';
import { docHasBibliographyNode, formatBibliographyEntry, formatInlineCitationText } from './sources';
import { extractTocHeadings } from './toc';
import { serializeSignatureMarkdown } from './signatureRoundTrip';

export { normalizeTaskListsForTipTap } from './taskLists';

/** Escape the characters that would otherwise break out of a Markdown link label. */
function escapeMarkdownLabel(value: string): string {
  return value.replace(/([\\[\]])/g, '\\$1');
}

/** Wrap a URL so parentheses and spaces cannot terminate the Markdown link target early. */
function formatMarkdownUrl(url: string): string {
  return /[()\s]/.test(url) ? `<${url.replace(/[<>]/g, encodeURIComponent)}>` : url;
}

function applyInlineMarks(text: string, marks?: TipTapMark[]): string {
  if (!marks || marks.length === 0) return text;
  let result = text;
  for (const mark of marks) {
    switch (mark.type) {
      case 'code':
        result = `\`${result}\``;
        break;
      case 'bold':
        result = `**${result}**`;
        break;
      case 'italic':
        result = `*${result}*`;
        break;
      case 'strike':
        result = `~~${result}~~`;
        break;
      case 'underline':
        result = `<u>${result}</u>`;
        break;
      case 'link': {
        const href = sanitizeHtmlUrl(String(mark.attrs?.href ?? ''));
        if (href) result = `[${escapeMarkdownLabel(result)}](${formatMarkdownUrl(href)})`;
        break;
      }
      default:
        break;
    }
  }
  return result;
}

function serializeInline(nodes?: TipTapNode[]): string {
  if (!nodes) return '';
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        // A tracked deletion is not part of the document the file describes:
        // Markdown has no place to carry the change itself.
        if (isTrackedDeletion(node)) return '';
        return applyInlineMarks(node.text ?? '', node.marks);
      }
      if (node.type === 'citation') {
        const key = String(node.attrs?.citationKey ?? node.attrs?.label ?? 'ref');
        return formatInlineCitationText(key);
      }
      if (node.type === 'hardBreak') {
        return '  \n';
      }
      return serializeInline(node.content);
    })
    .join('');
}

function serializeList(node: TipTapNode, ordered: boolean, task: boolean, indent = ''): string {
  const items = node.content ?? [];
  return items
    .map((item, idx) => {
      const checked = Boolean(item.attrs?.checked);
      const prefix = task
        ? `${indent}- [${checked ? 'x' : ' '}] `
        : ordered
          ? `${indent}${idx + 1}. `
          : `${indent}- `;

      const children = item.content ?? [];
      const lines: string[] = [];
      children.forEach((child, childIdx) => {
        if (child.type === 'paragraph') {
          const line = serializeInline(child.content);
          lines.push(childIdx === 0 ? `${prefix}${line}` : `${indent}  ${line}`);
        } else if (child.type === 'bulletList') {
          lines.push(serializeList(child, false, false, `${indent}  `));
        } else if (child.type === 'orderedList') {
          lines.push(serializeList(child, true, false, `${indent}  `));
        } else if (child.type === 'taskList') {
          lines.push(serializeList(child, false, true, `${indent}  `));
        } else {
          lines.push(`${indent}  ${extractPlainText(child, { finalText: true })}`);
        }
      });
      return lines.join('\n');
    })
    .join('\n');
}

function serializeTable(node: TipTapNode): string {
  const rows = node.content ?? [];
  if (rows.length === 0) return '';

  const matrix = rows.map((row) =>
    (row.content ?? []).map((cell) =>
      (cell.content ?? [])
        .map((p) => serializeInline(p.content))
        .join(' ')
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

/** Serialize a TipTap JSON document into clean CommonMark/GFM Markdown. */
export function jsonToMarkdown(
  doc: TipTapNode,
  comments?: DocumentComment[],
  sources: readonly DocumentSource[] = [],
): string {
  const blocks = doc.content ?? [];
  const out: string[] = [];

  for (const node of blocks) {
    switch (node.type) {
      case 'heading': {
        const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
        out.push(`${'#'.repeat(level)} ${serializeInline(node.content)}`);
        break;
      }
      case 'paragraph': {
        out.push(serializeInline(node.content));
        break;
      }
      case 'blockquote': {
        const inner = (node.content ?? [])
          .map((child) => serializeInline(child.content))
          .join('\n')
          .split('\n')
          .map((line) => `> ${line}`)
          .join('\n');
        out.push(inner);
        break;
      }
      case 'codeBlock': {
        const lang = String(node.attrs?.language ?? '').replace(/`/g, '');
        const code = extractPlainText(node, { finalText: true });
        let maxRun = 0;
        for (const match of code.matchAll(/`+/g)) {
          if (match[0].length > maxRun) maxRun = match[0].length;
        }
        const fence = '`'.repeat(Math.max(3, maxRun + 1));
        out.push(`${fence}${lang}\n${code}\n${fence}`);
        break;
      }
      case 'bulletList': {
        out.push(serializeList(node, false, false));
        break;
      }
      case 'orderedList': {
        out.push(serializeList(node, true, false));
        break;
      }
      case 'taskList': {
        out.push(serializeList(node, false, true));
        break;
      }
      case 'horizontalRule': {
        out.push('---');
        break;
      }
      case 'pageBreak': {
        // Markdown has no page concept; the break is dropped on purpose.
        break;
      }
      case 'tableOfContents': {
        const headingTitle = String(node.attrs?.title ?? '').trim() || 'Table of Contents';
        const maxLevel = Math.min(3, Math.max(1, Number(node.attrs?.maxLevel ?? 3) || 3));
        const entries = extractTocHeadings(doc, maxLevel);
        const lines = entries.map(
          (entry) => `${'  '.repeat(entry.level - 1)}- [${escapeMarkdownLabel(entry.text)}](#${entry.slug})`,
        );
        out.push([`## ${headingTitle}`, ...lines].join('\n'));
        break;
      }
      case 'bibliography': {
        const bibTitle = String(node.attrs?.title ?? '').trim() || 'Bibliography';
        const lines = sources.map((src) => `- ${formatBibliographyEntry(src)}`);
        out.push([`## ${bibTitle}`, ...lines].join('\n'));
        break;
      }
      case 'table': {
        out.push(serializeTable(node));
        break;
      }
      case 'image': {
        const src = sanitizeHtmlUrl(String(node.attrs?.src ?? ''), true);
        const alt = escapeMarkdownLabel(String(node.attrs?.alt ?? ''));
        const caption = String(node.attrs?.caption ?? '').trim();
        if (src) {
          const target = formatMarkdownUrl(src);
          out.push(caption ? `![${alt}](${target})\n*${caption}*` : `![${alt}](${target})`);
        }
        break;
      }
      case 'signatureBlock': {
        out.push(serializeSignatureMarkdown(node.attrs));
        break;
      }
      default: {
        const fallback = extractPlainText(node, { finalText: true }).trim();
        if (fallback) out.push(fallback);
        break;
      }
    }
  }

  if (sources.length > 0 && !docHasBibliographyNode(doc)) {
    out.push('---');
    out.push('## Bibliography');
    for (const src of sources) {
      out.push(`- ${formatBibliographyEntry(src)}`);
    }
  }

  if (comments && comments.length > 0) {
    out.push('---');
    out.push('## Margin Notes');
    for (const c of comments) {
      const status = c.resolved ? 'Resolved' : 'Open';
      const quotePart = c.quote ? ` — "${c.quote}"` : '';
      out.push(`- **[${status}] ${c.author}**${quotePart}: ${c.text}`);
    }
  }

  return out.join('\n\n').trim() + '\n';
}

function stripYamlFrontmatter(markdown: string): { body: string; frontmatterTitle?: string } {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { body: markdown };
  const fm = match[1];
  const titleMatch = fm.match(/^title:\s*["']?(.+?)["']?\s*$/m);
  return {
    body: markdown.slice(match[0].length),
    frontmatterTitle: titleMatch ? titleMatch[1].trim() : undefined,
  };
}

/**
 * Parse Markdown into clean HTML suitable for TipTap setContent().
 * Raw HTML in the Markdown source is sanitized, so a hostile document cannot
 * smuggle scripts, event handlers, or unsafe URLs into the editor.
 */
export function markdownToHtml(markdown: string): string {
  const { body } = stripYamlFrontmatter(markdown);
  const parsed = marked.parse(body, { gfm: true, breaks: false });
  const rawHtml = typeof parsed === 'string' ? parsed : '';
  return sanitizeImportedHtml(rawHtml);
}

/** Import a Markdown file/string into TipTap-ready HTML and an inferred document title. */
export function importMarkdownDocument(
  markdown: string,
  filename?: string,
): { html: string; title: string } {
  const { body, frontmatterTitle } = stripYamlFrontmatter(markdown);
  const html = markdownToHtml(body);
  const fileTitle = filename ? filename.replace(/\.(md|markdown|txt)$/i, '').trim() : '';
  const h1Match = body.match(/^#\s+(.+)$/m);
  const h1Title = h1Match ? h1Match[1].trim() : '';
  return {
    html: html || '<p></p>',
    title: frontmatterTitle || fileTitle || h1Title || 'Untitled Document',
  };
}
