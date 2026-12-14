/**
 * The inline runs of the .odt exporter.
 *
 * A run keeps its character style, a line break stays a line break, a link
 * keeps its address and a tracked change is written as a changed region —
 * everything else is written as plain text.
 */
import type { TipTapNode } from '../types/document';
import { asFootnoteKind, type FootnoteKind } from './footnotes';
import { sanitizeHtmlUrl } from './htmlCodec';
import type { ChangeRegistry } from './odtChanges';
import type { OdtCommentRenderer } from './odtComments';
import { encodeOdfText, escapeXml } from './odtXml';
import type { InlineStyleRegistry } from './odtStyles';
import { formatInlineCitationText } from './sources';
import { readChangeMark } from './trackChanges';

/**
 * The XML of one note, built when a reference in the body names it: the
 * first reference numbers the note, a later one reuses its number.
 */
export type OdtNoteRenderer = (footnoteId: string, kind: FootnoteKind) => string;

export function serializeInlineOdt(
  nodes: TipTapNode[] | undefined,
  registry: InlineStyleRegistry,
  changes: ChangeRegistry,
  notes?: OdtNoteRenderer,
  comments?: OdtCommentRenderer,
): string {
  if (!nodes || nodes.length === 0) return '';
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        // A comment opens with the first text it marks and ends with the
        // last one, whatever other marks the same text carries.
        const comment = comments?.(node);
        const before = comment?.before ?? '';
        const after = comment?.after ?? '';

        const textXml = encodeOdfText(node.text ?? '');
        const styleName = registry.getStyleName(node.marks);
        const styledXml = styleName
          ? `<text:span text:style-name="${styleName}">${textXml}</text:span>`
          : textXml;
        const linkMark = node.marks?.find((m) => m.type === 'link');
        const safeHref = linkMark ? sanitizeHtmlUrl(String(linkMark.attrs?.href ?? '')) : '';
        const linked = safeHref
          ? `<text:a xlink:type="simple" xlink:href="${escapeXml(safeHref)}" text:style-name="Internet_20_link">${styledXml}</text:a>`
          : styledXml;

        // A tracked change is a region of the document: the text stays, the
        // region says what happened to it.
        const change = readChangeMark(node.marks);
        if (!change) return before + linked + after;
        const region = changes.getRegion(
          change.changeId,
          change.kind,
          change.author,
          change.date,
        );
        return (
          before +
          `<text:change-start text:change-id="${region.id}"/>` +
          `${linked}` +
          `<text:change-end text:change-id="${region.id}"/>` +
          after
        );
      }
      if (node.type === 'citation') {
        const key = String(node.attrs?.citationKey ?? node.attrs?.label ?? 'ref');
        const styleName = registry.getStyleName([
          { type: 'bold' },
          { type: 'textStyle', attrs: { color: '#1F5E4B' } },
        ]);
        const encoded = encodeOdfText(formatInlineCitationText(key));
        return styleName ? `<text:span text:style-name="${styleName}">${encoded}</text:span>` : encoded;
      }
      if (node.type === 'hardBreak') {
        return '<text:line-break/>';
      }
      if (node.type === 'footnoteReference') {
        return notes
          ? notes(String(node.attrs?.footnoteId ?? ''), asFootnoteKind(node.attrs?.kind))
          : '';
      }
      if (Array.isArray(node.content)) {
        return serializeInlineOdt(node.content, registry, changes, notes, comments);
      }
      return '';
    })
    .join('');
}
