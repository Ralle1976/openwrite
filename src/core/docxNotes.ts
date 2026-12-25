/**
 * Footnotes and endnotes in the Word file.
 *
 * The import turns the footnote references of `document.xml` into text
 * markers before the converter reads the file — the converter drops the
 * empty runs the references live in — and the markers become the references
 * of the editor on the HTML the converter wrote. The notes come from
 * `footnotes.xml` and `endnotes.xml` themselves and land as the trailing
 * section the editor knows.
 *
 * The export writes real footnotes through the library (`w:footnote` with
 * its `w:footnoteReference` run); endnotes the library has no element for
 * ride as text markers and become `w:endnoteReference` runs plus an
 * `endnotes.xml` in the pass after the packaging, which also stamps the
 * decimal numbering of the footnotes into the section properties.
 */
import JSZip from 'jszip';
import { Paragraph, TextRun } from 'docx';
import {
  asFootnoteKind,
  collectFootnoteEntries,
  isSafeFootnoteId,
  type FootnoteEntry,
  type FootnoteKind,
} from './footnotes';
import { buildTextRuns, type DocxNoteContext } from './docxContent';
import { stripInvalidXmlChars } from './odtXml';
import { extractPlainText } from './metrics';
import type { TipTapNode } from '../types/document';

/** Escape text for the body of an XML element of the Word file. */
function xmlText(value: string): string {
  return stripInvalidXmlChars(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** The export side of the notes: the library footnotes and the endnote pass. */
export interface DocxNotesExport {
  /** The footnotes keyed by number, as the Document options take them. */
  footnotes: Record<number, { children: Paragraph[] }>;
  /** The endnotes for the XML pass after the packaging, in order. */
  endnotes: { number: number; blocks: TipTapNode[] }[];
  /** The context the body runs need to name their references. */
  context: DocxNoteContext;
}

/** The body of a note as Word paragraphs; blocks degrade to plain text. */
function noteParagraphs(blocks: TipTapNode[]): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  for (const block of blocks) {
    if (block.type === 'paragraph' || block.type === 'heading') {
      paragraphs.push(new Paragraph({ children: buildTextRuns(block.content) }));
    } else {
      const text = extractPlainText(block).trim();
      if (text) paragraphs.push(new Paragraph({ children: [new TextRun(text)] }));
    }
  }
  return paragraphs.length > 0 ? paragraphs : [new Paragraph({ children: [] })];
}

/** Build the export side of the notes of a document. */
export function buildDocxNotesExport(doc: TipTapNode): DocxNotesExport | null {
  const notes: FootnoteEntry[] = collectFootnoteEntries(doc);
  if (notes.length === 0) return null;
  const noteBy = new Map(notes.map((note): [string, FootnoteEntry] => [note.id, note]));

  // The references of the body, in the order they show, without duplicates;
  // a note whose reference is gone has no number to carry.
  const refs: { id: string; kind: FootnoteKind }[] = [];
  const seen = new Set<string>();
  const walk = (node: TipTapNode): void => {
    if (node.type === 'footnotesList') return;
    for (const child of node.content ?? []) {
      if (child.type === 'footnoteReference') {
        const id = String(child.attrs?.footnoteId ?? '');
        if (isSafeFootnoteId(id) && !seen.has(id)) {
          seen.add(id);
          refs.push({ id, kind: asFootnoteKind(child.attrs?.kind) });
        }
      }
      walk(child);
    }
  };
  walk(doc);

  let footnoteCount = 0;
  let endnoteCount = 0;
  const footnotes: Record<number, { children: Paragraph[] }> = {};
  const endnotes: { number: number; blocks: TipTapNode[] }[] = [];
  const footnoteNumber = new Map<string, number>();
  const endnoteNumber = new Map<string, number>();
  for (const ref of refs) {
    const note = noteBy.get(ref.id);
    if (!note) continue;
    if (ref.kind === 'endnote') {
      endnoteCount += 1;
      endnoteNumber.set(ref.id, endnoteCount);
      endnotes.push({ number: endnoteCount, blocks: note.blocks });
    } else {
      footnoteCount += 1;
      footnoteNumber.set(ref.id, footnoteCount);
      footnotes[footnoteCount] = { children: noteParagraphs(note.blocks) };
    }
  }

  return { footnotes, endnotes, context: { footnoteNumber, endnoteNumber } };
}

/** The body of a note as Word XML paragraphs; blocks degrade to plain text. */
function noteBlocksXml(blocks: TipTapNode[]): string {
  const paragraphs: string[] = [];
  for (const block of blocks) {
    const text =
      block.type === 'paragraph' || block.type === 'heading'
        ? inlineNoteText(block.content)
        : extractPlainText(block).trim();
    paragraphs.push(`<w:p><w:r><w:t xml:space="preserve">${xmlText(text)}</w:t></w:r></w:p>`);
  }
  return paragraphs.join('');
}

/** The plain text of the inline content of a note block. */
function inlineNoteText(nodes?: TipTapNode[]): string {
  if (!nodes) return '';
  let text = '';
  for (const node of nodes) {
    if (node.type === 'text') text += node.text ?? '';
    else if (node.type === 'hardBreak') text += ' ';
    else text += inlineNoteText(node.content);
  }
  return text;
}

/**
 * Turn the endnote markers into references and write the endnotes part.
 *
 * The library writes no `endnotes.xml`; the pass adds it with its separators,
 * registers it in the content types and the relationships of the document and
 * stamps the decimal numbering of the footnotes into the section properties.
 * Without endnotes the pass only numbers the footnotes.
 */
export async function stampDocxNotes(
  bytes: Uint8Array,
  exportNotes: DocxNotesExport | null,
): Promise<Uint8Array> {
  if (!exportNotes) return bytes;
  const hasEndnotes = exportNotes.endnotes.length > 0;
  const hasFootnotes = Object.keys(exportNotes.footnotes).length > 0;
  if (!hasEndnotes && !hasFootnotes) return bytes;

  const zip = await JSZip.loadAsync(bytes);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return bytes;
  let documentXml = await documentFile.async('string');

  if (hasEndnotes) {
    documentXml = documentXml.replace(
      /<w:t(?:\s[^>]*)?>\[\[OW-EN:(\d+)\]\]<\/w:t>/g,
      (_full, num: string) => `<w:endnoteReference w:id="${num}"/>`,
    );

    const entries = exportNotes.endnotes
      .map(
        (note) =>
          `<w:endnote w:id="${note.number}">${noteBlocksXml(note.blocks)}</w:endnote>`,
      )
      .join('');

    zip.file(
      'word/endnotes.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:endnotes xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"' +
        ' xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        '<w:endnote w:type="separator" w:id="-1"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:separator/></w:r></w:p></w:endnote>' +
        '<w:endnote w:type="continuationSeparator" w:id="0"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:continuationSeparator/></w:r></w:p></w:endnote>' +
        entries +
        '</w:endnotes>',
    );

    const relsFile = zip.file('word/_rels/document.xml.rels');
    if (relsFile) {
      const relsXml = await relsFile.async('string');
      if (!relsXml.includes('relationships/endnotes')) {
        zip.file(
          'word/_rels/document.xml.rels',
          relsXml.replace('</Relationships>', '<Relationship Id="rIdOwEndnotes" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/endnotes" Target="endnotes.xml"/></Relationships>'),
        );
      }
    }

    const typesFile = zip.file('[Content_Types].xml');
    if (typesFile) {
      const typesXml = await typesFile.async('string');
      if (!typesXml.includes('PartName="/word/endnotes.xml"')) {
        zip.file(
          '[Content_Types].xml',
          typesXml.replace('</Types>', '<Override PartName="/word/endnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.endnotes+xml"/></Types>'),
        );
      }
    }
  }

  // The numbering of the footnotes is the first property of the section;
  // Word reads the format the document names, not the one it guesses.
  const sectPr = documentXml.indexOf('<w:sectPr');
  if (sectPr !== -1) {
    const tagEnd = documentXml.indexOf('>', sectPr);
    if (tagEnd !== -1) {
      documentXml =
        documentXml.slice(0, tagEnd + 1) +
        '<w:footnotePr><w:numFmt w:val="decimal"/></w:footnotePr>' +
        documentXml.slice(tagEnd + 1);
    }
  }

  zip.file('word/document.xml', documentXml);
  return zip.generateAsync({ type: 'uint8array' });
}
