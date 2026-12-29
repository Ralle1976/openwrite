import { marked } from 'marked';
import type { DocumentComment, DocumentSource, TipTapMark, TipTapNode } from '../types/document';
import { sanitizeHtmlUrl, sanitizeImportedHtml } from './htmlCodec';
import { formatBlockedImagePlaceholderText } from './importGuards';
import { readAltText } from './imageAttrs';
import { extractPlainText, isTrackedDeletion } from './metrics';
import { docHasBibliographyNode, formatBibliographyEntry, formatInlineCitationText } from './sources';
import { extractTocHeadings } from './toc';
import { serializeSignatureMarkdown } from './signatureRoundTrip';
import { escapeMarkdownText, frontMatterOf, readFrontMatter } from './markdownEscape';
import { serializeMarkdownTable } from './markdownTable';

export { normalizeTaskListsForTipTap } from './taskLists';

/** Wrap a URL so parentheses and spaces cannot terminate the Markdown link target early. */
function formatMarkdownUrl(url: string): string {
  return /[()\s]/.test(url) ? `<${url.replace(/[<>]/g, encodeURIComponent)}>` : url;
}

/** Wrap inline code with a CommonMark backtick fence longer than any inner run. */
function formatInlineCode(code: string): string {
  let maxRun = 0;
  for (const match of code.matchAll(/`+/g)) {
    if (match[0].length > maxRun) maxRun = match[0].length;
  }
  const fence = '`'.repeat(maxRun + 1);
  const needsPad =
    code.startsWith('`') ||
    code.endsWith('`') ||
    (code.length > 1 && code.startsWith(' ') && code.endsWith(' ') && /\S/.test(code));
  return needsPad ? `${fence} ${code} ${fence}` : `${fence}${code}${fence}`;
}

function applyInlineMarks(text: string, marks?: TipTapMark[]): string {
  if (!marks || marks.length === 0) return text;
  let result = text;
  for (const mark of marks) {
    switch (mark.type) {
      case 'code':
        result = formatInlineCode(result);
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
        if (href) result = `[${result}](${formatMarkdownUrl(href)})`;
        break;
      }
      default:
        break;
    }
  }
  return result;
}

/** How the inline nodes of one block are written. */
interface InlineOptions {
  /** Whether the first node opens a line. */
  lineStart?: boolean;
  /** What a hard break is written as; a table cell cannot carry a newline. */
  hardBreak?: string;
}

function serializeInline(nodes?: TipTapNode[], options: InlineOptions = {}): string {
  if (!nodes) return '';
  const breakText = options.hardBreak ?? '  \n';
  let lineStart = options.lineStart ?? true;

  return nodes
    .map((node) => {
      if (node.type === 'text') {
        // A tracked deletion is not part of the document the file describes:
        // Markdown has no place to carry the change itself.
        if (isTrackedDeletion(node)) return '';
        const raw = node.text ?? '';
        // A code span carries its text literally; every other text is escaped.
        const text = node.marks?.some((mark) => mark.type === 'code')
          ? raw
          : escapeMarkdownText(raw, lineStart);
        lineStart = raw.endsWith('\n');
        return applyInlineMarks(text, node.marks);
      }
      if (node.type === 'citation') {
        const key = String(node.attrs?.citationKey ?? node.attrs?.label ?? 'ref');
        return formatInlineCitationText(key);
      }
      if (node.type === 'hardBreak') {
        if (isTrackedDeletion(node)) return '';
        lineStart = true;
        return breakText;
      }
      return serializeInline(node.content, options);
    })
    .join('');
}

function serializeImage(node: TipTapNode): string {
  const attrs = node.attrs ?? {};
  const src = typeof attrs.src === 'string' ? sanitizeHtmlUrl(attrs.src, true) : '';
  const alt = escapeMarkdownText(readAltText(attrs.alt), false);
  const caption = typeof attrs.caption === 'string' ? attrs.caption.trim() : '';
  if (src) {
    const target = formatMarkdownUrl(src);
    return caption ? `![${alt}](${target})\n*${caption}*` : `![${alt}](${target})`;
  }
  // A blocked image stays visible as text, with the alt text and caption it carried.
  return escapeMarkdownText(formatBlockedImagePlaceholderText(attrs), true);
}

/** Blocks a quote or a list item writes with their own lines instead of as plain text. */
const LINE_BLOCKS = new Set(['image', 'blockquote', 'bulletList', 'orderedList', 'taskList', 'codeBlock', 'table']);

/**
 * The document a block is written from: a table of contents reads its headings,
 * a bibliography its sources.
 */
interface BlockScope {
  doc: TipTapNode;
  sources: readonly DocumentSource[];
}

function serializeList(
  node: TipTapNode,
  ordered: boolean,
  task: boolean,
  scope: BlockScope,
): string {
  const items = node.content ?? [];
  return items
    .map((item, idx) => {
      const checked = Boolean(item.attrs?.checked);
      const startNum = ordered ? Number(node.attrs?.start ?? 1) : 1;
      const marker = ordered ? `${startNum + idx}. ` : '- ';
      const prefix = task ? `${marker}[${checked ? 'x' : ' '}] ` : marker;
      // What lies inside an item lines up under its marker, where CommonMark looks for it: a
      // line that starts left of it is read as a sibling of the list. The checkbox is text to
      // CommonMark, so it does not widen the marker.
      const content = ' '.repeat(marker.length);

      const lines: string[] = [];
      let lastWasList = false;
      (item.content ?? []).forEach((child, childIdx) => {
        // A block after a nested list inside the same item needs a separating
        // blank line, otherwise CommonMark reads it as a lazy continuation of
        // the nested list instead of a sibling block of the outer item.
        if (lastWasList && child.type !== 'paragraph' && !LINE_BLOCKS.has(child.type)) {
          lines.push('');
        }
        if (child.type === 'paragraph') {
          if (lastWasList) lines.push('');
          const line = serializeInline(child.content);
          lines.push(`${childIdx === 0 ? prefix : content}${line}`);
          lastWasList = false;
        } else if (LINE_BLOCKS.has(child.type)) {
          // The fallback below reads text only; an image keeps its caption in attrs.
          const [first, ...rest] = (serializeBlock(child, scope) ?? '').split('\n');
          lines.push(`${childIdx === 0 ? prefix : content}${first}`);
          lines.push(...rest.map((line) => content + line));
          lastWasList = true;
        } else {
          lines.push(`${content}${extractPlainText(child, { finalText: true })}`);
          lastWasList = false;
        }
      });
      return lines.join('\n');
    })
    .join('\n');
}

function serializeTable(node: TipTapNode): string {
  return serializeMarkdownTable(node, {
    renderInline: (nodes) => serializeInline(nodes, { lineStart: false, hardBreak: '<br>' }),
    formatUrl: formatMarkdownUrl,
    formatCode: formatInlineCode,
  });
}

/** The Markdown of one block, or null for a block the file cannot carry. */
function serializeBlock(node: TipTapNode, scope: BlockScope): string | null {
  switch (node.type) {
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      // The heading marker already opens the line, so the text behind it
      // cannot start a block of its own.
      return `${'#'.repeat(level)} ${serializeInline(node.content, { lineStart: false })}`;
    }
    case 'paragraph':
      return serializeInline(node.content);
    case 'blockquote':
      return (node.content ?? [])
        .map((child) =>
          LINE_BLOCKS.has(child.type)
            ? (serializeBlock(child, scope) ?? '')
            : serializeInline(child.content),
        )
        .join('\n')
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
    case 'codeBlock': {
      const lang = String(node.attrs?.language ?? '').replace(/`/g, '');
      const code = extractPlainText(node, { finalText: true });
      let maxRun = 0;
      for (const match of code.matchAll(/`+/g)) {
        if (match[0].length > maxRun) maxRun = match[0].length;
      }
      const fence = '`'.repeat(Math.max(3, maxRun + 1));
      return `${fence}${lang}\n${code}\n${fence}`;
    }
    case 'bulletList':
      return serializeList(node, false, false, scope);
    case 'orderedList':
      return serializeList(node, true, false, scope);
    case 'taskList':
      return serializeList(node, false, true, scope);
    case 'horizontalRule':
      return '---';
    case 'pageBreak':
      // Markdown has no page concept; the break is dropped on purpose.
      return null;
    case 'tableOfContents': {
      const headingTitle = String(node.attrs?.title ?? '').trim() || 'Table of Contents';
      const maxLevel = Math.min(3, Math.max(1, Number(node.attrs?.maxLevel ?? 3) || 3));
      const entries = extractTocHeadings(scope.doc, maxLevel);
      const lines = entries.map(
        (entry) => `${'  '.repeat(entry.level - 1)}- [${escapeMarkdownText(entry.text, false)}](#${entry.slug})`,
      );
      return [`## ${headingTitle}`, ...lines].join('\n');
    }
    case 'bibliography': {
      const bibTitle = String(node.attrs?.title ?? '').trim() || 'Bibliography';
      const lines = scope.sources.map((src) => `- ${formatBibliographyEntry(src)}`);
      return [`## ${bibTitle}`, ...lines].join('\n');
    }
    case 'table':
      return serializeTable(node);
    case 'image':
      return serializeImage(node);
    case 'signatureBlock':
      return serializeSignatureMarkdown(node.attrs);
    default: {
      const fallback = extractPlainText(node, { finalText: true }).trim();
      return fallback || null;
    }
  }
}

/**
 * Serialize a TipTap JSON document into clean CommonMark/GFM Markdown.
 *
 * The title rides in the front matter the importer reads back, so a round
 * trip keeps the name of the document.
 */
export function jsonToMarkdown(
  doc: TipTapNode,
  comments?: DocumentComment[],
  sources: readonly DocumentSource[] = [],
  title?: string,
): string {
  const scope = { doc, sources };
  const out: string[] = [];

  for (const node of doc.content ?? []) {
    const block = serializeBlock(node, scope);
    if (block !== null) out.push(block);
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

  const body = out.join('\n\n').trim() + '\n';
  const frontMatter = frontMatterOf(title);
  return frontMatter ? `${frontMatter}\n\n${body}` : body;
}

function renderMarkdownBodyHtml(body: string): string {
  const parsed = marked.parse(body, { gfm: true, breaks: false });
  const rawHtml = typeof parsed === 'string' ? parsed : '';
  return sanitizeImportedHtml(rawHtml);
}

/**
 * Parse Markdown into clean HTML suitable for TipTap setContent().
 * Raw HTML in the Markdown source is sanitized, so a hostile document cannot
 * smuggle scripts, event handlers, or unsafe URLs into the editor.
 */
export function markdownToHtml(markdown: string): string {
  const { body } = readFrontMatter(markdown);
  return renderMarkdownBodyHtml(body);
}

/** Import a Markdown file/string into TipTap-ready HTML and an inferred document title. */
export function importMarkdownDocument(
  markdown: string,
  filename?: string,
): { html: string; title: string } {
  const { body, frontmatterTitle } = readFrontMatter(markdown);
  const html = renderMarkdownBodyHtml(body);
  const fileTitle = filename ? filename.replace(/\.(md|markdown|txt)$/i, '').trim() : '';
  const h1Match = body.match(/^#\s+(.+)$/m);
  const h1Title = h1Match ? h1Match[1].trim() : '';
  return {
    html: html || '<p></p>',
    title: frontmatterTitle || fileTitle || h1Title || 'Untitled Document',
  };
}
