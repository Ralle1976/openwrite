import type { FootnoteKind } from '../footnotes';
import { escapeHtml, sanitizeHtmlUrl } from '../htmlCodec';
import { styleTypographyCss } from '../odtStyleMap';
import { clampTextRepeat, extractXmlText, findChild, type XmlNode } from '../odtXml';
import { isSafeCommentId } from '../importGuards';
import { resolveOdtFrameImage } from '../odtImages';
import type { OdtStyleInfo } from '../odtStyleMap';
import type { OdtBodyRegion } from '../odtTrackedChanges';

export interface OdtInlineState {
  /** The tracked-change markers still waiting for their end marker. */
  openChanges: Array<{ parts: string[]; index: number; id: string }>;
  /** The notes the body references, in the order the references show. */
  collectedNotes: { id: string; kind: FootnoteKind; blocks: string[] }[];
  /** The comments the body annotates, in the order their annotations show. */
  collectedAnnotations: { id: string; author: string; date: string; text: string }[];
}

/**
 * The inline renderer of the ODT body: it escapes text, wraps spans of the
 * style map, pairs the tracked-change markers, and collects the notes and
 * comments the body references.
 */
export function createOdtInlineRenderer(
  styleMap: Map<string, OdtStyleInfo>,
  resolveImageDataUri: (href: string) => Promise<string>,
  changeRegions: Map<string, OdtBodyRegion>,
) {
  const state: OdtInlineState = {
    openChanges: [],
    collectedNotes: [],
    collectedAnnotations: [],
  };
  const annotationIds = new Map<string, string>();
  let annotationCount = 0;
  let footnoteCount = 0;
  let endnoteCount = 0;

  const renderInline = async (children: Array<XmlNode | string>): Promise<string> => {
    const parts: string[] = [];
    for (const child of children) {
      if (typeof child === 'string') {
        parts.push(escapeHtml(child));
        continue;
      }
      switch (child.tag) {
        case 'text:s': {
          parts.push(' '.repeat(clampTextRepeat(child.attrs['text:c'])));
          break;
        }
        case 'text:tab': {
          parts.push('    ');
          break;
        }
        case 'text:line-break': {
          parts.push('<br>');
          break;
        }
        case 'text:change-start': {
          state.openChanges.push({
            parts,
            index: parts.length,
            id: child.attrs['text:change-id'] ?? '',
          });
          break;
        }
        case 'text:change-end': {
          const open = state.openChanges.pop();
          if (!open || open.parts !== parts) break;
          const region = changeRegions.get(open.id);
          const inner = parts.slice(open.index).join('');
          parts.length = open.index;
          const tag = region?.kind === 'deletion' ? 'del' : 'ins';
          const attributes = region
            ? ` data-change-id="${escapeHtml(open.id)}"` +
              ` data-author="${escapeHtml(region.author)}"` +
              ` data-date="${escapeHtml(region.date)}"`
            : '';
          parts.push(`<${tag}${attributes}>${inner}</${tag}>`);
          break;
        }
        case 'text:span': {
          let inner = await renderInline(child.children);
          const style = styleMap.get(child.attrs['text:style-name'] ?? '');
          if (style) {
            if (style.code) inner = `<code>${inner}</code>`;
            if (style.bold) inner = `<strong>${inner}</strong>`;
            if (style.italic) inner = `<em>${inner}</em>`;
            if (style.underline) inner = `<u>${inner}</u>`;
            if (style.strike) inner = `<s>${inner}</s>`;
            const typography = styleTypographyCss(style);
            if (typography) inner = `<span style="${typography}">${inner}</span>`;
          }
          parts.push(inner);
          break;
        }
        case 'text:a': {
          const href = sanitizeHtmlUrl(child.attrs['xlink:href'] ?? '');
          const inner = await renderInline(child.children);
          parts.push(href ? `<a href="${escapeHtml(href)}">${inner}</a>` : inner);
          break;
        }
        case 'draw:frame': {
          const resolved = await resolveOdtFrameImage(child, resolveImageDataUri);
          if (resolved?.dataUri) {
            parts.push(`<img src="${resolved.dataUri}" alt="${escapeHtml(resolved.alt)}">`);
          } else if (!resolved) {
            // A frame without a direct `draw:image` (for example a captioned
            // `draw:text-box` wrapping an inner frame and caption text) still
            // carries inline/frame children of its own.
            parts.push(await renderInline(child.children));
          }
          break;
        }
        case 'text:note': {
          // A note rides in its reference in OpenDocument: the reference
          // becomes one of the editor's references and the body of the note
          // joins the trailing section the editor keeps.
          const kind = child.attrs['text:note-class'] === 'endnote' ? 'endnote' : 'footnote';
          const noteBody = findChild(child, 'text:note-body');
          const blocks: string[] = [];
          for (const block of noteBody?.children ?? []) {
            if (typeof block === 'string') continue;
            if (block.tag !== 'text:p' && block.tag !== 'text:h') continue;
            blocks.push(`<p>${await renderInline(block.children)}</p>`);
          }
          const number = kind === 'endnote' ? ++endnoteCount : ++footnoteCount;
          const id = `${kind === 'endnote' ? 'en' : 'fn'}-${number}`;
          state.collectedNotes.push({ id, kind, blocks });
          parts.push(`<sup class="ow-footnote-ref" data-footnote-id="${id}" data-footnote-kind="${kind}"></sup>`);
          break;
        }
        case 'office:annotation': {
          // A comment opens here: its body rides inside the element and
          // must not appear in the document body; its name pairs the
          // opening element with its end. A name the editor cannot carry
          // gets a synthesized one so open and end still pair.
          const name = String(child.attrs['office:name'] ?? '');
          let id = annotationIds.get(name);
          if (!id) {
            id = isSafeCommentId(name) ? name : `owc-${++annotationCount}`;
            annotationIds.set(name, id);
            const creator = findChild(child, 'dc:creator');
            const dateEl = findChild(child, 'dc:date');
            const paragraphs: string[] = [];
            for (const block of child.children) {
              if (typeof block === 'string') continue;
              if (block.tag !== 'text:p') continue;
              paragraphs.push(await renderInline(block.children));
            }
            state.collectedAnnotations.push({
              id,
              author: creator ? extractXmlText(creator).trim() : '',
              date: dateEl ? extractXmlText(dateEl).trim() : '',
              text: paragraphs.join(' '),
            });
          }
          parts.push(`[[OW-ACS:${id}]]`);
          break;
        }
        case 'office:annotation-end': {
          const endId = annotationIds.get(String(child.attrs['office:name'] ?? ''));
          if (endId) parts.push(`[[OW-ACE:${endId}]]`);
          break;
        }
        default: {
          parts.push(await renderInline(child.children));
          break;
        }
      }
    }
    return parts.join('');
  };

  return { renderInline, state };
}
