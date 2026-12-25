import mammoth from 'mammoth';
import { prepareDocxChanges } from './docxChanges';
import { applyDocxPageBreaks } from './docxPageBreaks';
import { readDocxPageSetup } from './docxPageSetup';
import { foldParagraphStyles, readDocxStyles, type DocxStyleTable } from './docxStyles';
import { readDocxTypography } from './docxTypography';
import { applyDocxOutlineHeadings } from './docxOutlineHeadings';
import { applyDocxTableStyles, readDocxTableStyles } from './docxTableStyles';
import { applyDocxTypography } from './typographyOverlay';
import { sanitizeImportedHtml } from './htmlSanitizer';
import { applyDocxFootnoteMarkers, applyDocxNotes } from './docxNotesImport';
import { applyDocxCommentMarkers, applyDocxComments } from './docxCommentsImport';
import { restoreDocxSignatureHtml } from './signatureRoundTrip';
import { loadDocumentArchive } from './zipGuards';
import type { PageSetupLoss } from './importPageSetup';
import type { PageSetup, DocumentComment } from '../types/document';

/**
 * Import an OOXML (.docx) ArrayBuffer into sanitized TipTap-ready HTML.
 *
 * mammoth provides the structure, the typography overlay adds the character
 * and paragraph formatting that mammoth drops, and the named styles of the
 * file put their typography under it and give a heading of a localized file
 * its structure; a paragraph that carries its outline level directly becomes
 * the heading its level names. When the overlay cannot line the two up, the mammoth output
 * is used unchanged. The page setup of the file — the paper, the margins and
 * the running bands — comes from the package itself, because mammoth does
 * not read it.
 */
export async function importDocxBuffer(arrayBuffer: ArrayBuffer): Promise<{
  html: string;
  warnings: string[];
  title?: string;
  pageSetup?: PageSetup;
  losses: PageSetupLoss[];
  comments: DocumentComment[];
}> {
  // The one reading that may fail the import: every reader below unpacks the
  // parts it needs whole, so the parts are measured here, before any of them.
  await loadDocumentArchive(arrayBuffer);

  const isNode = typeof Buffer !== 'undefined' && !(arrayBuffer instanceof Uint8Array);
  const input = isNode ? { buffer: Buffer.from(arrayBuffer) } : { arrayBuffer };

  // The tracked changes are prepared before the file is read: mammoth drops
  // the deleted text, so the file gets a character style for every change.
  let source: { buffer: Buffer } | { arrayBuffer: ArrayBuffer } = input;
  let changeStyleMap: string[] = [];
  try {
    const prepared = await prepareDocxChanges(arrayBuffer);
    if (prepared) {
      // The browser has no `Buffer` — the archive goes in as an array buffer.
      source = isNode
        ? { buffer: Buffer.from(prepared.buffer) }
        : { arrayBuffer: prepared.buffer };
      changeStyleMap = prepared.styleMap;
    }
  } catch {
    // A file whose changes cannot be read still imports as structure.
  }

  // The footnote references become text markers before the file is read: the
  // converter drops the empty runs the references live in, but it keeps text.
  try {
    const marked = await applyDocxFootnoteMarkers(arrayBuffer);
    if (marked) {
      source = isNode ? { buffer: Buffer.from(marked) } : { arrayBuffer: marked };
    }
  } catch {
    // A file whose notes cannot be marked still imports as structure.
  }

  // The comment ranges become text markers on top of the marks the notes
  // already carry: both ride through the converter as text.
  try {
    const current = 'buffer' in source ? source.buffer : source.arrayBuffer;
    const marked = await applyDocxCommentMarkers(current as ArrayBuffer);
    if (marked) {
      source = isNode ? { buffer: Buffer.from(marked) } : { arrayBuffer: marked };
    }
  } catch {
    // A file whose comments cannot be marked still imports as structure.
  }

  // The named styles carry the typography mammoth drops, and a heading of a
  // localized file gets its structure from its outline level. A file whose
  // styles cannot be read still imports as structure.
  let styles: DocxStyleTable | null = null;
  try {
    styles = await readDocxStyles(arrayBuffer);
  } catch {
    // A document whose styles cannot be read still imports as structure.
  }

  const result = await mammoth.convertToHtml(source, {
    // The marks of the paragraph breaks ride on empty paragraphs too — the
    // reader must not drop them.
    ignoreEmptyParagraphs: false,
    styleMap: [
      "p[style-name='Quote'] => blockquote:fresh",
      "p[style-name='Block Text'] => blockquote:fresh",
      "p[style-name='Code'] => pre:separator('\\n')",
      "p[style-name='Code Block'] => pre:separator('\\n')",
      'u => u',
      'strike => s',
      ...changeStyleMap,
      ...(styles?.mammothEntries ?? []),
    ],
  });

  let html = result.value;
  try {
    const typography = await readDocxTypography(arrayBuffer);
    html = applyDocxOutlineHeadings(html, typography);
    html = applyDocxTypography(html, foldParagraphStyles(typography, styles));
    html = applyDocxPageBreaks(html, typography);
  } catch {
    // A document whose typography cannot be read still imports as structure.
  }

  try {
    const tables = await readDocxTableStyles(arrayBuffer);
    html = applyDocxTableStyles(html, tables);
  } catch {
    // A document whose tables cannot be read still imports as structure.
  }

  // The markers of the pre-pass become the references of the editor and the
  // notes of the file join as the trailing section.
  const noteWarnings: string[] = [];
  try {
    const notes = await applyDocxNotes(html, arrayBuffer);
    html = notes.html;
    noteWarnings.push(...notes.warnings);
  } catch {
    // A file whose notes cannot be read loses its markers, not its text.
    html = html.replace(/\[\[OW-(?:FN|EN):-?\d+\]\]/g, '');
  }

  // The comments join with their marks in the body; a file whose comment
  // part cannot be read loses its markers, not its text.
  let comments: DocumentComment[] = [];
  try {
    const applied = await applyDocxComments(html, arrayBuffer);
    html = applied.html;
    comments = applied.comments;
  } catch {
    html = html.replace(/\[\[OW-C[SE]:[^\]]+\]\]/g, '');
  }

  // The page setup is read from the package; a file that carries none leaves
  // the page setup of the editor as it is.
  let pageSetup: PageSetup | undefined;
  let title: string | undefined;
  let losses: PageSetupLoss[] = [];
  try {
    const setup = await readDocxPageSetup(arrayBuffer);
    pageSetup = setup.pageSetup;
    title = setup.title;
    losses = setup.losses;
  } catch {
    // A document whose page setup cannot be read still imports as structure.
  }

  html = restoreDocxSignatureHtml(html);

  return {
    html: sanitizeImportedHtml(html),
    warnings: [...result.messages.map((m) => m.message), ...noteWarnings],
    title,
    pageSetup,
    losses,
    comments,
  };
}
