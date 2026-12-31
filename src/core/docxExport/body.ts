/**
 * The body conversion of the .docx export.
 *
 * Turns the TipTap nodes of a document into the paragraphs and tables of the
 * Word body and collects the paragraph marks whose revisions are stamped
 * after the packaging.
 */
import {
  BorderStyle,
  ExternalHyperlink,
  Paragraph,
  Table,
  TextRun,
} from 'docx';
import type { DocumentSource, TipTapNode } from '../../types/document';
import { extractPlainText } from '../metrics';
import { docHasBibliographyNode, formatBibliographyEntry, normalizeSourceUrl } from '../sources';
import { extractTocHeadings } from '../toc';
import { convertImageNode } from '../docxImages';
import { convertSignatureDocxBlocks } from './signatureBlocks';
import {
  readParagraphMark,
  type ParagraphMarkChange,
} from '../paragraphMarks';
import {
  buildTextRuns,
  convertListToParagraphs,
  docxAlignment,
  docxLineSpacingAttr,
  docxParagraphIndentAttr,
  docxParagraphSpacingAttr,
  mapHeadingLevel,
  pageBreakParagraph,
  type DocxNoteContext,
} from '../docxContent';
import type { DocxCommentContext } from '../docxComments';
import { convertTable } from '../docxTables';
import { paragraphMarkBookmark } from './paragraphMarkStamp';

function docxBibliographyParagraphs(sources: readonly DocumentSource[], headingText = 'Bibliography'): Paragraph[] {
  const out: Paragraph[] = [
    new Paragraph({
      heading: mapHeadingLevel(2),
      children: [new TextRun({ text: headingText, bold: true })],
      spacing: { before: 160, after: 100 },
    }),
  ];
  for (const src of sources) {
    const label = formatBibliographyEntry({ ...src, url: '' });
    // The URL is validated here and not only where a source is saved: a caller
    // may hand over a source no form has seen.
    const safeUrl = normalizeSourceUrl(src.url);
    const runs: Array<TextRun | ExternalHyperlink> = [new TextRun({ text: label })];
    if (safeUrl) {
      runs.push(new TextRun({ text: ' ' }));
      runs.push(
        new ExternalHyperlink({
          link: safeUrl,
          children: [new TextRun({ text: safeUrl, style: 'Hyperlink' })],
        }),
      );
    }
    out.push(
      new Paragraph({
        children: runs,
        indent: { left: 280, hanging: 280 },
        spacing: { after: 60 },
      }),
    );
  }
  return out;
}

/** Convert the top-level nodes of the document into Word body content. */
export function convertDocxBody(
  doc: TipTapNode,
  noteContext: DocxNoteContext | undefined,
  commentContext: DocxCommentContext | undefined,
  textWidthTwips: number,
  sources: readonly DocumentSource[],
): { children: Array<Paragraph | Table>; markRevisions: ParagraphMarkChange[] } {
  const children: Array<Paragraph | Table> = [];
  // The breaks that are tracked changes; their revisions go into the Word
  // file through the XML pass after the packaging.
  const markRevisions: ParagraphMarkChange[] = [];

  // Every ordered list of the document gets its own numbering instance, so the
  // second list starts at 1 again instead of continuing the count of the first.
  let orderedListInstance = 0;

  for (const node of doc.content ?? []) {
    switch (node.type) {
      case 'heading': {
        const level = Number(node.attrs?.level ?? 1);
        const mark = readParagraphMark(node);
        const runs = mark
          ? [paragraphMarkBookmark(markRevisions.length), ...buildTextRuns(node.content, noteContext, commentContext)]
          : buildTextRuns(node.content, noteContext, commentContext);
        const indent = docxParagraphIndentAttr(node);
        children.push(
          new Paragraph({
            heading: mapHeadingLevel(level),
            children: runs,
            alignment: docxAlignment(node),
            spacing: { before: 240, after: 120, ...docxLineSpacingAttr(node), ...docxParagraphSpacingAttr(node) },
            ...(indent ? { indent } : {}),
          }),
        );
        if (mark) markRevisions.push(mark);
        break;
      }
      case 'paragraph': {
        const mark = readParagraphMark(node);
        const runs = mark
          ? [paragraphMarkBookmark(markRevisions.length), ...buildTextRuns(node.content, noteContext, commentContext)]
          : buildTextRuns(node.content, noteContext, commentContext);
        const roleStyle =
          node.attrs?.styleRole === 'title'
            ? 'Title'
            : node.attrs?.styleRole === 'subtitle'
              ? 'Subtitle'
              : undefined;
        const indent = docxParagraphIndentAttr(node);
        children.push(
          new Paragraph({
            ...(roleStyle ? { style: roleStyle } : {}),
            children: runs,
            alignment: docxAlignment(node),
            spacing: { after: 140, ...docxLineSpacingAttr(node), ...docxParagraphSpacingAttr(node) },
            ...(indent ? { indent } : {}),
          }),
        );
        if (mark) markRevisions.push(mark);
        break;
      }
      case 'blockquote': {
        for (const inner of node.content ?? []) {
          if (inner.type === 'pageBreak') {
            children.push(pageBreakParagraph());
            continue;
          }
          children.push(
            new Paragraph({
              style: 'Quote',
              children: buildTextRuns(inner.content, noteContext, commentContext),
              alignment: docxAlignment(inner),
              indent: { left: 480 },
              border: {
                left: { style: BorderStyle.SINGLE, size: 12, color: '1F5E4B', space: 12 },
              },
              spacing: { after: 120, ...docxLineSpacingAttr(inner) },
            }),
          );
        }
        break;
      }
      case 'codeBlock': {
        const lines = extractPlainText(node).split('\n');
        for (const line of lines) {
          children.push(
            new Paragraph({
              style: 'Code',
              children: [new TextRun({ text: line, font: 'Consolas', size: 20 })],
              shading: { fill: 'F3F1EC' },
              spacing: { after: 40 },
            }),
          );
        }
        break;
      }
      case 'bulletList': {
        children.push(
          ...convertListToParagraphs(node, false, false, 0, 0, noteContext, commentContext),
        );
        break;
      }
      case 'orderedList': {
        children.push(
          ...convertListToParagraphs(node, true, false, 0, orderedListInstance, noteContext, commentContext),
        );
        orderedListInstance += 1;
        break;
      }
      case 'taskList': {
        children.push(
          ...convertListToParagraphs(node, false, true, 0, 0, noteContext, commentContext),
        );
        break;
      }
      case 'footnotesList': {
        // The notes ride through the footnotes record and the endnote pass,
        // not through the body children.
        break;
      }
      case 'horizontalRule': {
        children.push(
          new Paragraph({
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'E4E0D8' } },
            spacing: { before: 120, after: 120 },
          }),
        );
        break;
      }
      case 'pageBreak': {
        children.push(pageBreakParagraph());
        break;
      }
      case 'tableOfContents': {
        const maxLevel = Math.min(3, Math.max(1, Number(node.attrs?.maxLevel ?? 3) || 3));
        const tocHeading = String(node.attrs?.title ?? '').trim() || 'Table of Contents';
        children.push(
          new Paragraph({
            heading: mapHeadingLevel(2),
            children: [new TextRun({ text: tocHeading, bold: true })],
            spacing: { before: 120, after: 120 },
          }),
        );
        for (const entry of extractTocHeadings(doc, maxLevel)) {
          children.push(
            new Paragraph({
              children: [new TextRun({ text: entry.text, bold: entry.level === 1 })],
              indent: { left: (entry.level - 1) * 320 },
              spacing: { after: 60 },
            }),
          );
        }
        break;
      }
      case 'bibliography': {
        const bibHeading = String(node.attrs?.title ?? '').trim() || 'Bibliography';
        children.push(...docxBibliographyParagraphs(sources, bibHeading));
        break;
      }
      case 'table': {
        children.push(convertTable(node, textWidthTwips, noteContext, commentContext));
        break;
      }
      case 'image': {
        children.push(...convertImageNode(node, textWidthTwips));
        break;
      }
      case 'signatureBlock': {
        children.push(...convertSignatureDocxBlocks(node, textWidthTwips));
        break;
      }
      default: {
        const text = extractPlainText(node).trim();
        if (text) {
          children.push(new Paragraph({ children: [new TextRun(text)] }));
        }
        break;
      }
    }
  }
  const docSources = sources;
  if (docSources.length > 0 && !docHasBibliographyNode(doc)) {
    children.push(...docxBibliographyParagraphs(docSources));
  }
  return { children, markRevisions };
}
