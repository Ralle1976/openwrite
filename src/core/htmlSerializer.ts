/**
 * Serialises a TipTap document into HTML blocks.
 *
 * The typography of the document is written as inline styles, so the HTML
 * export carries the same formatting the editor shows.
 */
import type { TipTapMark, TipTapNode } from '../types/document';
import { escapeHtml } from './htmlText';
import { sanitizeHtmlUrl } from './htmlSanitizer';
import { clampImageWidthPercent } from './imageAttrs';
import { pictureAlignment } from './imageGeometry';
import { formatBlockedImagePlaceholderText } from './importGuards';
import { extractPlainText } from './metrics';
import { PAGE_BREAK_HTML } from './pageBreakMarker';
import { columnWidthsFor, tableColumnWidthsMm } from './tableGrid';
import { cellStyleAttributes, parseSpanAttribute } from './tableCellStyle';
import { hasHeaderRow } from './tableHeader';
import {
  paragraphLayoutToCss,
  readTextStyle,
  textStyleToCss,
  type TextAlignment,
} from './typography';
import { readChangeMark, type ChangeMark } from './trackChanges';
import { buildSignatureBlockHtml } from './signatureRoundTrip';
import {
  asFootnoteKind,
  FOOTNOTE_CLASS,
  FOOTNOTE_ID_ATTRIBUTE,
  FOOTNOTE_KIND_ATTRIBUTE,
  FOOTNOTE_REF_CLASS,
  FOOTNOTES_ATTRIBUTE,
  FOOTNOTES_CLASS,
  isSafeFootnoteId,
} from './footnotes';

/** Inline style attribute with the alignment and line spacing of a block, empty when it has neither. */
function blockStyleAttr(node: TipTapNode | undefined): string {
  const css = paragraphLayoutToCss({
    textAlign: node?.attrs?.textAlign as TextAlignment | undefined,
    lineHeight: node?.attrs?.lineHeight as number | undefined,
  });
  return css ? ` style="${css}"` : '';
}

function slugifyHeading(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section'
  );
}

/** The `colspan` / `rowspan` attributes of a table cell, empty when it spans one. */
export function cellSpanAttributes(cell: TipTapNode): string {
  const colspan = parseSpanAttribute(String(cell.attrs?.colspan ?? ''), 1);
  const rowspan = parseSpanAttribute(String(cell.attrs?.rowspan ?? ''), 1);
  let out = '';
  if (colspan > 1) out += ` colspan="${colspan}"`;
  if (rowspan > 1) out += ` rowspan="${rowspan}"`;
  return out;
}

/** The shading and the border of a table cell, as HTML attributes. */
export function cellStyleAttr(attrs: Record<string, unknown> | undefined): string {
  const styleAttrs = cellStyleAttributes(attrs ?? {});
  return Object.entries(styleAttrs)
    .map(([name, value]) => ` ${name}="${String(value).replace(/"/g, '&quot;')}"`)
    .join('');
}

/** The data attributes of a tracked change, empty when the change has none. */
function changeAttributes(change: ChangeMark): string {
  const parts = [
    ['data-change-id', change.changeId],
    ['data-author', change.author],
    ['data-date', change.date],
  ].filter(([, value]) => value !== '');
  if (parts.length === 0) return '';
  const written = parts
    .map(([name, value]) => `${name}="${escapeHtml(value)}"`)
    .join(' ');
  return ` ${written}`;
}

/** The data attributes of a paragraph whose mark carries a tracked change. */
function paragraphMarkDataAttr(node: TipTapNode): string {
  const kind = node.attrs?.markChangeKind;
  if (kind !== 'insertion' && kind !== 'deletion') return '';
  const parts: string[] = [`data-mark-kind="${kind}"`];
  const pairs: [string, unknown][] = [
    ['data-mark-change-id', node.attrs?.markChangeId],
    ['data-mark-author', node.attrs?.markChangeAuthor],
    ['data-mark-date', node.attrs?.markChangeDate],
  ];
  for (const [name, value] of pairs) {
    if (value) parts.push(`${name}="${escapeHtml(String(value))}"`);
  }
  return ` ${parts.join(' ')}`;
}

function wrapInlineMarks(escapedText: string, marks?: TipTapMark[]): string {
  if (!marks || marks.length === 0) return escapedText;
  let result = escapedText;
  for (const mark of marks) {
    switch (mark.type) {
      case 'insertion':
      case 'deletion': {
        const change = readChangeMark([mark]);
        const tag = mark.type === 'insertion' ? 'ins' : 'del';
        const attributes = change ? changeAttributes(change) : '';
        result = `<${tag}${attributes}>${result}</${tag}>`;
        break;
      }
      case 'code':
        result = `<code>${result}</code>`;
        break;
      case 'bold':
        result = `<strong>${result}</strong>`;
        break;
      case 'italic':
        result = `<em>${result}</em>`;
        break;
      case 'underline':
        result = `<u>${result}</u>`;
        break;
      case 'strike':
        result = `<s>${result}</s>`;
        break;
      case 'textStyle': {
        const css = textStyleToCss(readTextStyle([mark]));
        if (css) result = `<span style="${css}">${result}</span>`;
        break;
      }
      case 'link': {
        const safeHref = sanitizeHtmlUrl(String(mark.attrs?.href ?? ''));
        if (safeHref) {
          result = `<a href="${escapeHtml(safeHref)}" rel="noopener noreferrer">${result}</a>`;
        }
        break;
      }
      default:
        break;
    }
  }
  return result;
}

function serializeInlineHtml(nodes?: TipTapNode[], footnoteNumbers?: Map<string, number>): string {
  if (!nodes || nodes.length === 0) return '';
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return wrapInlineMarks(escapeHtml(node.text ?? ''), node.marks);
      }
      if (node.type === 'citation') {
        const sourceId = escapeHtml(String(node.attrs?.sourceId ?? ''));
        const citationKey = escapeHtml(String(node.attrs?.citationKey ?? node.attrs?.label ?? 'ref'));
        const label = escapeHtml(String(node.attrs?.label ?? ''));
        return `<span data-ow-citation="true"${sourceId ? ` data-source-id="${sourceId}"` : ''} data-citation-key="${citationKey}"${label ? ` data-citation-label="${label}"` : ''} class="ow-citation-chip">[${citationKey || 'ref'}]</span>`;
      }
      if (node.type === 'footnoteReference') {
        const id = String(node.attrs?.footnoteId ?? '');
        if (!isSafeFootnoteId(id)) return '';
        const kind = asFootnoteKind(node.attrs?.kind);
        const num = footnoteNumbers?.get(id);
        const label = num !== undefined ? `<a href="#ow-fn-${escapeHtml(id)}">${num}</a>` : '';
        return `<sup class="${FOOTNOTE_REF_CLASS}" ${FOOTNOTE_ID_ATTRIBUTE}="${escapeHtml(id)}" ${FOOTNOTE_KIND_ATTRIBUTE}="${kind}">${label}</sup>`;
      }
      if (node.type === 'hardBreak') {
        return '<br>';
      }
      return serializeInlineHtml(node.content, footnoteNumbers);
    })
    .join('');
}

function paragraphStyleRoleAttr(node: TipTapNode): string {
  const role = node.attrs?.styleRole;
  return role === 'title' || role === 'subtitle' ? ` data-style="${role}"` : '';
}

export function serializeBlockHtml(node: TipTapNode): string {
  return serializeBlockHtmlWithNotes(node);
}

export function serializeBlockHtmlWithNotes(node: TipTapNode, footnoteNumbers?: Map<string, number>): string {
  switch (node.type) {
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      const text = extractPlainText(node);
      const id = slugifyHeading(text);
      return `<h${level} id="${escapeHtml(id)}"${blockStyleAttr(node)}${paragraphMarkDataAttr(node)}>${serializeInlineHtml(node.content, footnoteNumbers)}</h${level}>`;
    }
    case 'paragraph': {
      const inner = serializeInlineHtml(node.content, footnoteNumbers);
      return `<p${blockStyleAttr(node)}${paragraphStyleRoleAttr(node)}${paragraphMarkDataAttr(node)}>${inner || '<br>'}</p>`;
    }
    case 'blockquote': {
      const inner = (node.content ?? []).map((child) => serializeBlockHtmlWithNotes(child, footnoteNumbers)).join('\n');
      return `<blockquote>\n${inner}\n</blockquote>`;
    }
    case 'codeBlock': {
      const lang = String(node.attrs?.language ?? '').trim();
      const classAttr = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      const code = escapeHtml(extractPlainText(node));
      return `<pre><code${classAttr}>${code}</code></pre>`;
    }
    case 'bulletList': {
      const items = (node.content ?? []).map((item) => serializeListItemHtml(item, footnoteNumbers)).join('\n');
      return `<ul>\n${items}\n</ul>`;
    }
    case 'orderedList': {
      const items = (node.content ?? []).map((item) => serializeListItemHtml(item, footnoteNumbers)).join('\n');
      return `<ol>\n${items}\n</ol>`;
    }
    case 'taskList': {
      const items = (node.content ?? [])
        .map((item) => {
          const checked = Boolean(item.attrs?.checked);
          const inner = (item.content ?? [])
            .map((child) =>
              child.type === 'paragraph'
                ? serializeInlineHtml(child.content, footnoteNumbers)
                : serializeBlockHtmlWithNotes(child, footnoteNumbers),
            )
            .join('');
          return `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}"${blockStyleAttr(item.content?.[0])}><input type="checkbox" disabled${checked ? ' checked' : ''}> <span>${inner}</span></li>`;
        })
        .join('\n');
      return `<ul data-type="taskList">\n${items}\n</ul>`;
    }
    case 'horizontalRule':
      return '<hr>';
    case 'pageBreak':
      return PAGE_BREAK_HTML;
    case 'table': {
      const rows = node.content ?? [];
      if (rows.length === 0) return '';
      const renderRow = (row: TipTapNode) => {
        const cells = (row.content ?? [])
          .map((cell) => {
            const tag = cell.type === 'tableHeader' ? 'th' : 'td';
            const inner = (cell.content ?? []).map((child) => serializeBlockHtmlWithNotes(child, footnoteNumbers)).join('');
            return `<${tag}${cellSpanAttributes(cell)}${cellStyleAttr(cell.attrs)}>${inner}</${tag}>`;
          })
          .join('');
        return `<tr>${cells}</tr>`;
      };
      const colGroup = colGroupHtml(node);
      // Only the row the writer marked as the header row opens a `<thead>`: a
      // browser repeats it on every printed page the table runs on to.
      if (hasHeaderRow(rows)) {
        const bodyRows = rows.slice(1).map(renderRow).join('\n');
        return `<table>${colGroup}<thead>${renderRow(rows[0])}</thead>\n<tbody>\n${bodyRows}\n</tbody>\n</table>`;
      }
      const bodyRows = rows.map(renderRow).join('\n');
      return `<table>${colGroup}<tbody>\n${bodyRows}\n</tbody>\n</table>`;
    }
    case 'image': {
      const safeSrc =
        typeof node.attrs?.src === 'string' ? sanitizeHtmlUrl(node.attrs.src, true) : '';
      if (!safeSrc) {
        return `<p>${escapeHtml(formatBlockedImagePlaceholderText(node.attrs))}</p>`;
      }
      const alt = escapeHtml(String(node.attrs?.alt ?? ''));
      const caption = String(node.attrs?.caption ?? '').trim();
      const width = clampImageWidthPercent(node.attrs?.width);
      const align = pictureAlignment(node.attrs?.align);
      // The picture stands where the writer put it; the caption follows it.
      const isInline = align === 'inline';
      const cssAlign = isInline ? 'left' : align;
      const margin = align === 'center' ? '0 auto' : align === 'right' ? '0 0 0 auto' : '0';
      const display = isInline ? 'inline-block' : 'block';
      const figureStyle = isInline
        ? 'display:inline-block;text-align:left;margin:0 8px 4px 0;vertical-align:middle;'
        : `text-align:${cssAlign};margin:0;`;
      const figCap = caption ? `\n  <figcaption>${escapeHtml(caption)}</figcaption>` : '';
      return `<figure style="${figureStyle}" data-ow-image="" data-align="${align}">\n  <img src="${escapeHtml(safeSrc)}" alt="${alt}" data-width="${width}" data-align="${align}" style="width:${width}%;max-width:100%;height:auto;display:${display};margin:${margin};">${figCap}\n</figure>`;
    }
    case 'tableOfContents': {
      const maxLevel = Math.min(3, Math.max(1, Number(node.attrs?.maxLevel ?? 3) || 3));
      const tocTitle = String(node.attrs?.title ?? '').trim() || 'Table of Contents';
      return `<div data-ow-toc="" data-max-level="${maxLevel}" class="ow-toc-block"><p class="ow-toc-heading">${escapeHtml(tocTitle)}</p></div>`;
    }
    case 'bibliography': {
      const bibTitle = String(node.attrs?.title ?? '').trim() || 'Bibliography';
      return `<div data-ow-bibliography="" data-bibliography-title="${escapeHtml(bibTitle)}" class="ow-bibliography-block"><p class="ow-bibliography-heading">${escapeHtml(bibTitle)}</p></div>`;
    }
    case 'signatureBlock':
      return buildSignatureBlockHtml(node.attrs);
    case 'footnotesList': {
      const items = (node.content ?? [])
        .filter((child) => child.type === 'footnote' && isSafeFootnoteId(child.attrs?.id))
        .map((child) => {
          const id = String(child.attrs!.id);
          const kind = asFootnoteKind(child.attrs?.kind);
          const num = footnoteNumbers?.get(id);
          const inner = (child.content ?? []).map((b) => serializeBlockHtmlWithNotes(b, footnoteNumbers)).join('\n');
          const prefix = num !== undefined ? `<sup class="ow-footnote-num">${num}</sup> ` : '';
          const bodyHtml = inner.startsWith('<p') ? inner.replace(/^<p([^>]*)>/, `<p$1>${prefix}`) : `${prefix}${inner}`;
          return `<div id="ow-fn-${escapeHtml(id)}" class="${FOOTNOTE_CLASS}" ${FOOTNOTE_ID_ATTRIBUTE}="${escapeHtml(id)}" ${FOOTNOTE_KIND_ATTRIBUTE}="${kind}">\n${bodyHtml}\n</div>`;
        })
        .join('\n');
      if (!items) return '';
      return `<section class="${FOOTNOTES_CLASS}" ${FOOTNOTES_ATTRIBUTE}="true">\n<h2>Footnotes</h2>\n${items}\n</section>`;
    }
    default: {
      const text = extractPlainText(node).trim();
      return text ? `<p>${escapeHtml(text)}</p>` : '';
    }
  }
}

function serializeListItemHtml(item: TipTapNode, footnoteNumbers?: Map<string, number>): string {
  const children = item.content ?? [];
  if (children.length === 1 && children[0].type === 'paragraph') {
    return `<li${blockStyleAttr(children[0])}>${serializeInlineHtml(children[0].content, footnoteNumbers)}</li>`;
  }
  const inner = children.map((child) => serializeBlockHtmlWithNotes(child, footnoteNumbers)).join('');
  return `<li>${inner}</li>`;
}

/**
 * The `<colgroup>` of a table, so a resized table keeps its proportions.
 *
 * The widths are shares of the table, the way a browser reads a `<col>`. A
 * table with absolute column widths in millimetres writes those instead, and
 * the browser makes the table as wide as their sum.
 */
function colGroupHtml(node: TipTapNode): string {
  const mmWidths = tableColumnWidthsMm(node);
  if (mmWidths) {
    const cols = mmWidths.map((mm) => `<col style="width:${mm}mm">`).join('');
    return `\n<colgroup>${cols}</colgroup>`;
  }
  const widths = columnWidthsFor(node, 100);
  if (!widths) return '';
  const cols = widths
    .map((width) => `<col style="width:${width.toFixed(2)}%">`)
    .join('');
  return `\n<colgroup>${cols}</colgroup>`;
}
