import type { DocumentSource, TipTapNode } from '../../types/document';
import { clampImageWidthPercent } from '../imageAttrs';
import { pictureAlignment, pictureRatio } from '../imageGeometry';
import { extractPlainText } from '../metrics';
import { docHasBibliographyNode } from '../sources';
import { extractTocHeadings } from '../toc';
import { PAGE_BREAK_STYLE } from '../odtDocumentStyles';
import type { ChangeRegistry } from '../odtChanges';
import { serializeInlineOdt, type OdtNoteRenderer } from '../odtInline';
import type { OdtCommentRenderer } from '../odtComments';
import { serializeTableOdt } from '../odtTables';
import { encodeOdfText, escapeXml } from '../odtXml';
import { openBoundaryPair } from '../odtTrackedChanges';
import { serializeSignatureOdt } from '../signatureRoundTrip';
import {
  createCellStyleRegistry,
  createColumnStyleRegistry,
  type InlineStyleRegistry,
  type ParagraphStyleRegistry,
} from '../odtStyles';
import {
  serializeBibliographyOdt,
  decodeDataUriImage,
  serializeListOdt,
  type EmbeddedPicture,
} from './serializeHelpers';

type CellStyleRegistry = ReturnType<typeof createCellStyleRegistry>;
type ColumnStyleRegistry = ReturnType<typeof createColumnStyleRegistry>;

interface BodySerializationContext {
  doc: TipTapNode;
  registry: InlineStyleRegistry;
  paragraphRegistry: ParagraphStyleRegistry;
  cellRegistry: CellStyleRegistry;
  columnRegistry: ColumnStyleRegistry;
  changes: ChangeRegistry;
  noteXml: OdtNoteRenderer;
  commentXml?: OdtCommentRenderer;
  contentWidthMm: number;
  sources: readonly DocumentSource[];
}

/** Serialize the body blocks of the document into ODF XML chunks. */
export function serializeBodyBlocks(ctx: BodySerializationContext): {
  bodyChunks: string[];
  pictures: EmbeddedPicture[];
} {
  const {
    doc,
    registry,
    paragraphRegistry,
    cellRegistry,
    columnRegistry,
    changes,
    noteXml,
    commentXml,
    contentWidthMm,
    sources,
  } = ctx;
  const bodyChunks: string[] = [];
  const pictures: EmbeddedPicture[] = [];
  let tableCount = 0;
  // The closing marker of a marked break waits for the block behind the
  // marked paragraph and is prepended to its first paragraph-like block.
  let pendingBoundaryEnd: string | null = null;

  for (let index = 0; index < (doc.content ?? []).length; index += 1) {
    const node = doc.content?.[index];
    if (!node) continue;
    switch (node.type) {
      case 'heading': {
        const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
        const styleName = paragraphRegistry.getStyleName(`Heading_20_${level}`, node.attrs);
        const boundary = pendingBoundaryEnd ?? '';
        pendingBoundaryEnd = null;
        // A heading carries the break behind it as its own tracked change —
        // the same pair of markers a marked paragraph writes, with the
        // closing marker opening the next paragraph-like block.
        const markBoundary = openBoundaryPair(node, doc.content?.[index + 1], changes);
        pendingBoundaryEnd = markBoundary.pendingEnd;
        bodyChunks.push(
          `<text:h text:style-name="${styleName}" text:outline-level="${level}">${boundary}${serializeInlineOdt(node.content, registry, changes, noteXml, commentXml)}${markBoundary.start}</text:h>`,
        );
        break;
      }
      case 'paragraph': {
        const boundary = openBoundaryPair(node, doc.content?.[index + 1], changes);
        const serialized =
          (pendingBoundaryEnd ?? '') +
          serializeInlineOdt(node.content, registry, changes, noteXml, commentXml) +
          boundary.start;
        pendingBoundaryEnd = boundary.pendingEnd;
        const baseStyle =
          node.attrs?.styleRole === 'title'
            ? 'Title'
            : node.attrs?.styleRole === 'subtitle'
              ? 'Subtitle'
              : 'Text_20_body';
        bodyChunks.push(
          `<text:p text:style-name="${paragraphRegistry.getStyleName(baseStyle, node.attrs)}">${serialized}</text:p>`,
        );
        break;
      }
      case 'blockquote': {
        for (const inner of node.content ?? []) {
          if (inner.type === 'pageBreak') {
            bodyChunks.push(`<text:p text:style-name="${PAGE_BREAK_STYLE}"/>`);
            continue;
          }
          bodyChunks.push(
            `<text:p text:style-name="${paragraphRegistry.getStyleName("P_quote", inner.attrs)}">${serializeInlineOdt(inner.content, registry, changes, noteXml, commentXml)}</text:p>`,
          );
        }
        break;
      }
      case 'codeBlock': {
        const lines = extractPlainText(node).split('\n');
        for (const line of lines) {
          bodyChunks.push(`<text:p text:style-name="P_code">${encodeOdfText(line)}</text:p>`);
        }
        break;
      }
      case 'bulletList': {
        bodyChunks.push(serializeListOdt(node, 'bullet', registry, paragraphRegistry, changes, noteXml, commentXml));
        break;
      }
      case 'orderedList': {
        bodyChunks.push(serializeListOdt(node, 'ordered', registry, paragraphRegistry, changes, noteXml, commentXml));
        break;
      }
      case 'taskList': {
        bodyChunks.push(serializeListOdt(node, 'task', registry, paragraphRegistry, changes, noteXml, commentXml));
        break;
      }
      case 'footnotesList': {
        // The notes ride inside their references in the body; the list itself
        // has no body of its own to write.
        break;
      }
      case 'horizontalRule': {
        bodyChunks.push('<text:p text:style-name="P_hr"/>');
        break;
      }
      case 'pageBreak': {
        bodyChunks.push(`<text:p text:style-name="${PAGE_BREAK_STYLE}"/>`);
        break;
      }
      case 'tableOfContents': {
        const maxLevel = Math.min(3, Math.max(1, Number(node.attrs?.maxLevel ?? 3) || 3));
        const tocHeading = String(node.attrs?.title ?? '').trim() || 'Table of Contents';
        bodyChunks.push(
          `<text:h text:style-name="${paragraphRegistry.getStyleName('Heading_20_2', undefined)}" text:outline-level="2">${encodeOdfText(tocHeading)}</text:h>`,
        );
        for (const entry of extractTocHeadings(doc, maxLevel)) {
          const indent = '  '.repeat(entry.level - 1);
          bodyChunks.push(
            `<text:p text:style-name="Text_20_body">${encodeOdfText(`${indent}${entry.text}`)}</text:p>`,
          );
        }
        break;
      }
      case 'bibliography': {
        const bibHeading = String(node.attrs?.title ?? '').trim() || 'Bibliography';
        bodyChunks.push(...serializeBibliographyOdt(sources, bibHeading, paragraphRegistry));
        break;
      }
      case 'table': {
        tableCount += 1;
        bodyChunks.push(
          serializeTableOdt(
            node,
            tableCount,
            registry,
            paragraphRegistry,
            cellRegistry,
            columnRegistry,
            changes,
            contentWidthMm,
            noteXml,
            commentXml,
            pictures,
          ),
        );
        break;
      }
      case 'image': {
        const src = String(node.attrs?.src ?? '');
        const alt = String(node.attrs?.alt ?? '');
        const caption = String(node.attrs?.caption ?? '').trim();
        const widthPct = clampImageWidthPercent(node.attrs?.width);
        const align = pictureAlignment(node.attrs?.align);
        const paragraphAlign = align === 'inline' ? 'left' : align;
        // The paragraph carries the alignment; the picture sits as a
        // character in the line.
        const imageStyle = paragraphRegistry.getStyleName('Text_20_body', { textAlign: paragraphAlign });
        const decoded = decodeDataUriImage(src);
        if (decoded) {
          const picIndex = pictures.length + 1;
          const href = `Pictures/image-${picIndex}.${decoded.ext}`;
          pictures.push({ href, mime: decoded.mime, data: decoded.data });
          const imgWidthMm = ((contentWidthMm * widthPct) / 100).toFixed(2);
          const imgHeightMm = (
            (contentWidthMm * widthPct) / 100 *
            pictureRatio(decoded.data, decoded.ext)
          ).toFixed(2);
          bodyChunks.push(
            `<text:p text:style-name="${imageStyle}"><draw:frame draw:style-name="FrameImage" draw:name="${escapeXml(alt || `Image${picIndex}`)}" text:anchor-type="as-char" svg:width="${imgWidthMm}mm" svg:height="${imgHeightMm}mm"><draw:image xlink:href="${href}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame></text:p>`,
          );
        } else if (src) {
          bodyChunks.push(
            `<text:p text:style-name="${imageStyle}"><text:span text:style-name="T_i">${escapeXml(`[Image: ${alt || src}]`)}</text:span></text:p>`,
          );
        }
        if (caption) {
          bodyChunks.push(
            `<text:p text:style-name="${paragraphRegistry.getStyleName('P_caption', { textAlign: align })}">${escapeXml(caption)}</text:p>`,
          );
        }
        break;
      }
      case 'signatureBlock': {
        bodyChunks.push(...serializeSignatureOdt(node, paragraphRegistry, contentWidthMm, pictures));
        break;
      }
      default: {
        const text = extractPlainText(node).trim();
        if (text) {
          bodyChunks.push(`<text:p text:style-name="Text_20_body">${escapeXml(text)}</text:p>`);
        }
        break;
      }
    }
  }

  if (sources.length > 0 && !docHasBibliographyNode(doc)) {
    bodyChunks.push(...serializeBibliographyOdt(sources, 'Bibliography', paragraphRegistry));
  }

  return { bodyChunks, pictures };
}
