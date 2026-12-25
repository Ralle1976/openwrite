/**
 * TipTap JSON → OOXML (.docx).
 *
 * This module assembles the document, the section properties and the bands of
 * the pages. The body conversion lives in `docxExport/body.ts`, the paragraph
 * mark revisions in `docxExport/paragraphMarkStamp.ts`.
 */
import { Document, Packer, PageOrientation } from 'docx';
import type { DocumentComment, DocumentSource, PageSetup, TipTapNode } from '../types/document';
import { BASE_PAGE_DIMENSIONS, bandsCarryAuthor, normalizePageSetup } from './pageSetup';
import { buildBandParts } from './docxHeaderFooter';
import { mmToTwips } from './docxContent';
import { wordNumberingConfigs } from './docxNumbering';
import { buildDocxNotesExport, stampDocxNotes } from './docxNotes';
import { buildDocxCommentsExport, stampDocxCommentResolutions } from './docxComments';
import { stampParagraphMarkRevisions } from './docxExport/paragraphMarkStamp';
import { convertDocxBody } from './docxExport/body';
import { applyDocxColumns, applyDocxPageBorder } from './docxPageLayout';

/** What an export takes besides the document. */
export interface DocxExportOptions {
  /** The author of the change-tracking session, which the `{author}` token of a band shows. */
  author?: string;
  /** Document bibliography sources for rendering Bibliography blocks or trailing references. */
  sources?: DocumentSource[];
}

/**
 * The heading styles of the file, as the editor shows them: the text colour of
 * the sheet and bold, one size per level. Without them the library writes its
 * own blue, unbold defaults and the file looks nothing like the screen.
 */
const HEADING_SIZES = [46, 33, 27, 24, 23, 22];

const headingStyles = HEADING_SIZES.map((size, index) => ({
  id: `Heading${index + 1}`,
  name: `Heading ${index + 1}`,
  basedOn: 'Normal',
  next: 'Normal',
  quickFormat: true,
  run: { size, bold: true, color: '1C1917' },
  paragraph: {
    spacing: { before: index === 0 ? 240 : 200, after: 120 },
    outlineLevel: index,
  },
}));

/** Export a TipTap JSON document to OOXML (.docx) bytes. */
export async function exportDocxBytes(
  title: string,
  doc: TipTapNode,
  comments?: DocumentComment[],
  pageSetup?: PageSetup,
  options: DocxExportOptions = {},
): Promise<Uint8Array> {
  // The notes of the document: real footnotes through the library, endnotes
  // through the pass after the packaging. The body runs name their references
  // through the context the export carries.
  const notesExport = buildDocxNotesExport(doc);
  // The comments of the document: the body runs anchor their ranges, the
  // resolved state rides into the part of the threading through the pass.
  const commentsExport = buildDocxCommentsExport(comments ?? [], doc);


  const normalizedSetup = pageSetup ? normalizePageSetup(pageSetup) : null;
  const paper = BASE_PAGE_DIMENSIONS[normalizedSetup?.pageSize ?? 'A4'];
  const baseWidthTwips = mmToTwips(paper.widthMm);
  const baseHeightTwips = mmToTwips(paper.heightMm);
  const isLandscape = normalizedSetup?.orientation === 'landscape';

  // The text width between the margins is where the right half of a running
  // head ends — the tab stop that carries it there — and the width a table
  // may use for its columns.
  const textWidthTwips = normalizedSetup
    ? (isLandscape ? baseHeightTwips : baseWidthTwips) -
      mmToTwips(normalizedSetup.marginsMm.left) -
      mmToTwips(normalizedSetup.marginsMm.right)
    : 0;

  const { children, markRevisions } = convertDocxBody(
    doc,
    notesExport?.context,
    commentsExport?.context,
    textWidthTwips,
    options.sources ?? [],
  );

  // The author field of a band shows the author the document names, so the
  // session's author is named only when a band carries the token.
  const namedAuthor = bandsCarryAuthor(normalizedSetup ?? undefined) ? (options.author ?? '') : null;
  const bands = normalizedSetup
    ? buildBandParts(
        normalizedSetup,
        {
          title: title || 'Untitled Document',
          page: 1,
          total: 1,
          pageSize: normalizedSetup.pageSize,
          orientation: normalizedSetup.orientation,
          author: namedAuthor ?? undefined,
        },
        textWidthTwips,
      )
    : null;

  const sectionProperties = normalizedSetup
    ? (() => {
        const props: Record<string, unknown> = {
          page: {
            size: {
              width: isLandscape ? baseHeightTwips : baseWidthTwips,
              height: isLandscape ? baseWidthTwips : baseHeightTwips,
              orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
              top: mmToTwips(normalizedSetup.marginsMm.top),
              right: mmToTwips(normalizedSetup.marginsMm.right),
              bottom: mmToTwips(normalizedSetup.marginsMm.bottom),
              left: mmToTwips(normalizedSetup.marginsMm.left),
            },
          },
          ...(bands?.titlePage ? { titlePage: true } : {}),
        };
        if (normalizedSetup.columns && normalizedSetup.columns.count > 1) {
          applyDocxColumns(props, normalizedSetup.columns);
        }
        if (normalizedSetup.pageBorder) {
          applyDocxPageBorder(props, normalizedSetup.pageBorder);
        }
        return props;
      })()
    : undefined;

  const docxDoc = new Document({
    title: title || 'Untitled Document',
    creator: namedAuthor === null ? 'OpenWrite' : namedAuthor,
    styles: {
      paragraphStyles: [
        ...headingStyles,
        {
          id: 'Title',
          name: 'Title',
          basedOn: 'Normal',
          quickFormat: true,
          run: { font: 'Georgia', size: 48, bold: true },
          paragraph: { spacing: { before: 120, after: 160 } },
        },
        {
          id: 'Subtitle',
          name: 'Subtitle',
          basedOn: 'Normal',
          quickFormat: true,
          run: { size: 26, color: '525866', italics: true },
          paragraph: { spacing: { after: 200 } },
        },
        {
          id: 'Quote',
          name: 'Quote',
          basedOn: 'Normal',
          quickFormat: true,
          run: { color: '525866', italics: true },
          paragraph: {
            indent: { left: 480 },
            spacing: { after: 120 },
          },
        },
        {
          id: 'Code',
          name: 'Code',
          basedOn: 'Normal',
          run: { font: 'Consolas', size: 20 },
          paragraph: { spacing: { after: 40 } },
        },
      ],
    },
    // Word shows the bands of the even pages only while their switch is on.
    evenAndOddHeaderAndFooters: Boolean(normalizedSetup?.evenPage),
    numbering: {
      config: wordNumberingConfigs(),
    },
    // The library writes the notes into their part of the package; the body
    // references them through the runs the context named.
    ...(notesExport && Object.keys(notesExport.footnotes).length > 0
      ? { footnotes: notesExport.footnotes }
      : {}),
    // The comments ride in their own part; the body anchors them through the
    // ranges the runs carry.
    ...(commentsExport ? { comments: { children: commentsExport.options } } : {}),
    sections: [
      {
        ...(sectionProperties
          ? {
              properties: sectionProperties,
              ...(bands && Object.keys(bands.headers).length > 0 ? { headers: bands.headers } : {}),
              ...(bands && Object.keys(bands.footers).length > 0 ? { footers: bands.footers } : {}),
            }
          : {}),
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(docxDoc);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const stamped = await stampParagraphMarkRevisions(bytes, markRevisions);
  const stampedNotes = await stampDocxNotes(stamped, notesExport);
  return stampDocxCommentResolutions(stampedNotes, commentsExport);
}
