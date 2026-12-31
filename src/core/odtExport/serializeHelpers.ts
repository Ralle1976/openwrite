import type { DocumentSource, TipTapNode } from '../../types/document';
import { extractPlainText } from '../metrics';
import { formatBibliographyEntry, normalizeSourceUrl } from '../sources';
import { PAGE_BREAK_STYLE } from '../odtDocumentStyles';
import type { ChangeRegistry } from '../odtChanges';
import { serializeInlineOdt, type OdtNoteRenderer } from '../odtInline';
import type { OdtCommentRenderer } from '../odtComments';
import { encodeOdfText, escapeXml } from '../odtXml';
import type { InlineStyleRegistry, ParagraphStyleRegistry } from '../odtStyles';

export const ODT_MIME = 'application/vnd.oasis.opendocument.text';

/** Fixed ZIP entry timestamp (DOS epoch) so two exports of the same document are byte-identical. */
export const FIXED_ZIP_DATE = new Date(1980, 0, 1, 0, 0, 0);

export interface OdtExportOptions {
  /**
   * Explicit ISO timestamp for `meta.xml`. When omitted, no creation/modification
   * dates are written at all, which keeps repeated exports byte-identical.
   */
  timestamp?: string;
  /** The author of the change-tracking session, which the `{author}` token of a band shows. */
  author?: string;
  /** Document bibliography sources for rendering Bibliography blocks or trailing references. */
  sources?: DocumentSource[];
}

export function serializeBibliographyOdt(
  sources: readonly DocumentSource[],
  headingTitle: string,
  paragraphRegistry: ParagraphStyleRegistry,
): string[] {
  const chunks: string[] = [
    `<text:h text:style-name="${paragraphRegistry.getStyleName('Heading_20_2', undefined)}" text:outline-level="2">${encodeOdfText(headingTitle)}</text:h>`,
  ];
  for (const src of sources) {
    const label = encodeOdfText(formatBibliographyEntry({ ...src, url: '' }));
    // Validated here as well as where a source is saved: the export may be
    // handed a source that no form has checked.
    const safeUrl = normalizeSourceUrl(src.url);
    const linkXml = safeUrl
      ? ` <text:a xlink:type="simple" xlink:href="${escapeXml(safeUrl)}" text:style-name="Internet_20_link">${encodeOdfText(safeUrl)}</text:a>`
      : '';
    chunks.push(`<text:p text:style-name="Text_20_body">${label}${linkXml}</text:p>`);
  }
  return chunks;
}

export interface EmbeddedPicture {
  href: string;
  mime: string;
  data: Uint8Array;
}

export function decodeDataUriImage(src: string): { ext: string; mime: string; data: Uint8Array } | null {
  const match = /^data:image\/(png|jpeg|jpg|gif|webp|bmp);base64,([A-Za-z0-9+/=]+)$/i.exec(src.trim());
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  const b64 = match[2];
  let bytes: Uint8Array;
  if (typeof Buffer !== 'undefined') {
    bytes = new Uint8Array(Buffer.from(b64, 'base64'));
  } else {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
  }
  return { ext, mime, data: bytes };
}

export function serializeListOdt(
  node: TipTapNode,
  kind: 'bullet' | 'ordered' | 'task',
  registry: InlineStyleRegistry,
  paragraphRegistry: ParagraphStyleRegistry,
  changes: ChangeRegistry,
  notes?: OdtNoteRenderer,
  comments?: OdtCommentRenderer,
): string {
  const styleName = kind === 'ordered' ? 'L_ordered' : kind === 'task' ? 'L_task' : 'L_bullet';
  const itemsXml = (node.content ?? [])
    .map((item) => {
      const checked = Boolean(item.attrs?.checked);
      const children = item.content ?? [];
      const innerXml = children
        .map((child, idx) => {
          if (child.type === 'paragraph') {
            const prefix = kind === 'task' && idx === 0 ? `${checked ? '☑' : '☐'} ` : '';
            return `<text:p text:style-name="${paragraphRegistry.getStyleName("Text_20_body", child.attrs)}">${prefix ? escapeXml(prefix) : ''}${serializeInlineOdt(child.content, registry, changes, notes, comments)}</text:p>`;
          }
          if (child.type === 'bulletList') {
            return serializeListOdt(child, 'bullet', registry, paragraphRegistry, changes, notes, comments);
          }
          if (child.type === 'orderedList') {
            return serializeListOdt(child, 'ordered', registry, paragraphRegistry, changes, notes, comments);
          }
          if (child.type === 'taskList') {
            return serializeListOdt(child, 'task', registry, paragraphRegistry, changes, notes, comments);
          }
          if (child.type === 'pageBreak') {
            return `<text:p text:style-name="${PAGE_BREAK_STYLE}"/>`;
          }
          const fallback = extractPlainText(child).trim();
          return fallback ? `<text:p text:style-name="Text_20_body">${escapeXml(fallback)}</text:p>` : '';
        })
        .join('');
      return `<text:list-item>${innerXml || '<text:p text:style-name="Text_20_body"/>'}</text:list-item>`;
    })
    .join('');

  return `<text:list text:style-name="${styleName}">${itemsXml}</text:list>`;
}

/** `author` is the author the document names, or null when it names none. */
export function buildMetaXml(safeTitle: string, timestamp: string, author: string | null): string {
  const dateXml = timestamp
    ? `\n    <meta:creation-date>${escapeXml(timestamp)}</meta:creation-date>\n    <dc:date>${escapeXml(timestamp)}</dc:date>`
    : '';
  // The author field of a band shows the initial creator of the document.
  const authorXml = author
    ? `\n    <meta:initial-creator>${escapeXml(author)}</meta:initial-creator>`
    : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <meta:generator>OpenWrite</meta:generator>
    <dc:title>${escapeXml(safeTitle)}</dc:title>${dateXml}${authorXml}
  </office:meta>
</office:document-meta>`;
}
