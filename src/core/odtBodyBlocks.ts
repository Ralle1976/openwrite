/**
 * The lists and tables of an OpenDocument body, rendered as HTML blocks.
 *
 * They read the style maps that the import collected and render through the
 * same inline and picture helpers as the body loop, so a list item or a table
 * cell preserves paragraphs, lists, nested tables and images alike.
 */
import { escapeHtml } from './htmlCodec';
import {
  captionAfter,
  hasNonFrameText,
  pictureAlign,
  pictureFrame,
  pictureHtml,
  pictureWidthPercent,
  resolveOdtFrameImage,
} from './odtImages';
import { PAGE_BREAK_HTML } from './pageBreakMarker';
import { cellStyleAttributes, parseSpanAttribute } from './tableCellStyle';
import { findChild, findChildren, type XmlNode } from './odtXml';
import type { OdtCellStyle, OdtStyleInfo } from './odtStyleMap';

/** The state the list and table renderers share with the body loop. */
export interface OdtBlockContext {
  styleMap: Map<string, OdtStyleInfo>;
  listKinds: Map<string, 'bullet' | 'ordered' | 'task'>;
  cellStyles: Map<string, OdtCellStyle>;
  renderInline(children: Array<XmlNode | string>): Promise<string>;
  paragraphStyleAttr(node: XmlNode): string;
  resolveImageDataUri?: (href: string) => Promise<string>;
  contentWidthMm?: number;
}

/**
 * Render an ODF `draw:frame` as a block picture (`<figure data-ow-image>`), or
 * unwrap a `draw:text-box` frame into its inner blocks.
 */
async function renderOdtFrameBlocks(
  frame: XmlNode,
  ctx: OdtBlockContext,
  textAlign?: string | null,
  captionText = '',
): Promise<string[] | null> {
  const resolved = await resolveOdtFrameImage(frame, ctx.resolveImageDataUri);
  if (resolved?.dataUri) {
    const align = pictureAlign(textAlign);
    const widthPct = pictureWidthPercent(frame, ctx.contentWidthMm ?? 0);
    return [pictureHtml(resolved.dataUri, resolved.alt, widthPct, align, captionText)];
  }
  const textBox = findChild(frame, 'draw:text-box');
  if (textBox) {
    return renderOdtContainerBlocks(textBox.children, ctx);
  }
  if (resolved?.href) {
    return [`<p>${escapeHtml(resolved.alt || resolved.href)}</p>`];
  }
  return null;
}

/** Render the block children of a table cell, text-box frame, or nested section. */
async function renderOdtContainerBlocks(
  children: Array<XmlNode | string>,
  ctx: OdtBlockContext,
): Promise<string[]> {
  const out: string[] = [];
  let skippedCaption = -1;

  for (const [index, child] of children.entries()) {
    if (typeof child === 'string') continue;
    if (index === skippedCaption) continue;

    if (child.tag === 'text:p' || child.tag === 'text:h') {
      const cellStyle = ctx.styleMap.get(child.attrs['text:style-name'] ?? '');
      const startsOnNewPage = Boolean(cellStyle?.pageBreakBefore);

      if (child.tag === 'text:p') {
        const frame = pictureFrame(child);
        if (frame && !hasNonFrameText(child)) {
          const caption = captionAfter(children, index);
          const frameBlocks = await renderOdtFrameBlocks(
            frame,
            ctx,
            cellStyle?.textAlign,
            caption.text,
          );
          if (frameBlocks) {
            if (startsOnNewPage) out.push(PAGE_BREAK_HTML);
            out.push(...frameBlocks);
            if (caption.text) skippedCaption = caption.index;
            continue;
          }
        }
      }

      const inner = await ctx.renderInline(child.children);
      if (startsOnNewPage && !inner.trim()) {
        out.push(PAGE_BREAK_HTML);
        continue;
      }
      if (startsOnNewPage) out.push(PAGE_BREAK_HTML);
      out.push(`<p${ctx.paragraphStyleAttr(child)}>${inner}</p>`);
    } else if (child.tag === 'text:list') {
      out.push(await renderOdtList(child, ctx));
    } else if (child.tag === 'table:table') {
      out.push(await renderOdtTable(child, ctx));
    } else if (child.tag === 'draw:frame') {
      const frameBlocks = await renderOdtFrameBlocks(child, ctx);
      if (frameBlocks) out.push(...frameBlocks);
    } else if (child.tag === 'text:section') {
      out.push(...(await renderOdtContainerBlocks(child.children, ctx)));
    }
  }

  return out;
}

/** Render a `text:list` of an OpenDocument body as an HTML list block. */
export async function renderOdtList(listNode: XmlNode, ctx: OdtBlockContext): Promise<string> {
  const styleName = listNode.attrs['text:style-name'] ?? '';
  const listKind =
    ctx.listKinds.get(styleName) ?? (styleName.toLowerCase().includes('order') ? 'ordered' : 'bullet');
  const items = findChildren(listNode, 'text:list-item');
  const renderedItems: string[] = [];
  let isTaskList = listKind === 'task';

  for (const item of items) {
    const itemParts: string[] = [];
    let itemChecked: boolean | null = null;
    for (const child of item.children) {
      if (typeof child === 'string') continue;
      if (child.tag === 'text:p' || child.tag === 'text:h') {
        let inner = await ctx.renderInline(child.children);
        const paragraphStyle = ctx.styleMap.get(child.attrs['text:style-name'] ?? '');
        const startsOnNewPage = Boolean(paragraphStyle?.pageBreakBefore);
        if (itemChecked === null && (inner.startsWith('☑ ') || inner.startsWith('☐ '))) {
          isTaskList = true;
          itemChecked = inner.startsWith('☑ ');
          inner = inner.slice(2);
        }
        if (startsOnNewPage && !inner.trim()) {
          itemParts.push(PAGE_BREAK_HTML);
          continue;
        }
        if (startsOnNewPage) itemParts.push(PAGE_BREAK_HTML);
        itemParts.push(`<p${ctx.paragraphStyleAttr(child)}>${inner}</p>`);
      } else if (child.tag === 'text:list') {
        itemParts.push(await renderOdtList(child, ctx));
      } else if (child.tag === 'table:table') {
        itemParts.push(await renderOdtTable(child, ctx));
      } else if (child.tag === 'draw:frame') {
        const frameBlocks = await renderOdtFrameBlocks(child, ctx);
        if (frameBlocks) itemParts.push(...frameBlocks);
      }
    }
    if (isTaskList) {
      const checked = Boolean(itemChecked);
      renderedItems.push(
        `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}"><label><input type="checkbox"${checked ? ' checked="checked"' : ''}></label><div>${itemParts.join('') || '<p></p>'}</div></li>`,
      );
    } else {
      renderedItems.push(`<li>${itemParts.join('') || '<p></p>'}</li>`);
    }
  }

  if (isTaskList) {
    return `<ul data-type="taskList">${renderedItems.join('')}</ul>`;
  }
  const tag = listKind === 'ordered' ? 'ol' : 'ul';
  return `<${tag}>${renderedItems.join('')}</${tag}>`;
}

/** Render a `table:table` of an OpenDocument body as an HTML table block. */
export async function renderOdtTable(tableNode: XmlNode, ctx: OdtBlockContext): Promise<string> {
  const headerGroup = findChild(tableNode, 'table:table-header-rows');
  const headerRows = headerGroup ? findChildren(headerGroup, 'table:table-row') : [];
  const bodyRows = findChildren(tableNode, 'table:table-row');

  const renderRows = async (rows: XmlNode[], isHeader: boolean) => {
    const out: string[] = [];
    for (const row of rows) {
      const cells = row.children.filter(
        (child): child is XmlNode =>
          typeof child !== 'string' &&
          (child.tag === 'table:table-cell' || child.tag === 'table:covered-table-cell'),
      );
      const cellHtmls: string[] = [];
      for (const cell of cells) {
        // A cell that a vertical merge covers is written by the origin above
        // it, which carries the row span.
        if (cell.tag === 'table:covered-table-cell') continue;
        const tag = isHeader ? 'th' : 'td';
        const colspan = parseSpanAttribute(cell.attrs['table:number-columns-spanned']);
        const rowspan = parseSpanAttribute(cell.attrs['table:number-rows-spanned']);
        const colAttr = colspan > 1 ? ` colspan="${colspan}"` : '';
        const rowAttr = rowspan > 1 ? ` rowspan="${rowspan}"` : '';
        const styleAttr = cellStyleAttributes({
          ...(ctx.cellStyles.get(cell.attrs['table:style-name'] ?? '') ?? {}),
        });
        const styleText = Object.entries(styleAttr)
          .map(([name, value]) => ` ${name}="${String(value).replace(/"/g, '&quot;')}"`)
          .join('');
        const innerParts = await renderOdtContainerBlocks(cell.children, ctx);
        cellHtmls.push(`<${tag}${colAttr}${rowAttr}${styleText}>${innerParts.join('') || '<p></p>'}</${tag}>`);
      }
      out.push(`<tr>${cellHtmls.join('')}</tr>`);
    }
    return out.join('');
  };

  const headHtml = headerRows.length > 0 ? `<thead>${await renderRows(headerRows, true)}</thead>` : '';
  const bodyHtml = bodyRows.length > 0 ? `<tbody>${await renderRows(bodyRows, false)}</tbody>` : '';
  return `<table>${headHtml}${bodyHtml}</table>`;
}
