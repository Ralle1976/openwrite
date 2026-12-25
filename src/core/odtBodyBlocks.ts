/**
 * The lists and tables of an OpenDocument body, rendered as HTML blocks.
 *
 * They read the style maps that the import collected and render through the
 * same inline renderer as the body loop, so a list item or a table cell
 * carries the same markup as a paragraph beside them.
 */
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
        const innerParts: string[] = [];
        for (const child of cell.children) {
          if (typeof child === 'string') continue;
          if (child.tag === 'text:p' || child.tag === 'text:h') {
            const cellStyle = ctx.styleMap.get(child.attrs['text:style-name'] ?? '');
            const startsOnNewPage = Boolean(cellStyle?.pageBreakBefore);
            const inner = await ctx.renderInline(child.children);
            if (startsOnNewPage && !inner.trim()) {
              innerParts.push(PAGE_BREAK_HTML);
              continue;
            }
            if (startsOnNewPage) innerParts.push(PAGE_BREAK_HTML);
            innerParts.push(`<p${ctx.paragraphStyleAttr(child)}>${inner}</p>`);
          } else if (child.tag === 'text:list') {
            innerParts.push(await renderOdtList(child, ctx));
          } else if (child.tag === 'table:table') {
            innerParts.push(await renderOdtTable(child, ctx));
          } else if (child.tag === 'draw:frame') {
            // A picture anchored to the cell itself, outside every paragraph.
            const picture = await ctx.renderInline([child]);
            if (picture) innerParts.push(`<p>${picture}</p>`);
          }
        }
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
