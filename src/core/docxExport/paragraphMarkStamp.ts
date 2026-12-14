/**
 * The paragraph mark revisions of the .docx export.
 *
 * The document library has no element for the revision of a paragraph mark
 * (`w:ins`/`w:del` inside `w:pPr/w:rPr`), so the export carries invisible
 * bookmarks in the marked paragraphs and the XML pass after the packaging
 * turns them into the revisions the paragraph marks need.
 */
import { Bookmark } from 'docx';
import JSZip from 'jszip';
import { changeIdToNumber } from '../trackChanges';
import type { ParagraphMarkChange } from '../paragraphMarks';

const MARK_BOOKMARK_PREFIX = 'owpm-';

/** The invisible bookmark that marks a paragraph for the XML pass. */
export function paragraphMarkBookmark(index: number): Bookmark {
  return new Bookmark({ id: `${MARK_BOOKMARK_PREFIX}${index}`, children: [] });
}

/** Escape a value for an XML attribute of the Word file. */
function xmlAttributeValue(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Write the revisions of the paragraph marks into the packaged document.
 *
 * For every bookmark of a marked paragraph the pass finds the paragraph, puts
 * `w:ins` or `w:del` with the change into the run properties of its mark and
 * takes the bookmark back out.
 */
export async function stampParagraphMarkRevisions(bytes: Uint8Array, marks: ParagraphMarkChange[]): Promise<Uint8Array> {
  if (marks.length === 0) return bytes;
  const zip = await JSZip.loadAsync(bytes);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return bytes;
  let documentXml = await documentFile.async('string');

  for (let index = 0; index < marks.length; index += 1) {
    const mark = marks[index]!;
    const name = `${MARK_BOOKMARK_PREFIX}${index}`;
    const start = documentXml.indexOf(`w:name="${name}"`);
    if (start === -1) continue;

    const paragraphOpen = documentXml.lastIndexOf('<w:p>', start);
    const paragraphOpenAlt = documentXml.lastIndexOf('<w:p ', start);
    const opening = Math.max(paragraphOpen, paragraphOpenAlt);
    if (opening === -1) continue;

    // The run properties of the mark are the last element of the paragraph
    // properties; the paragraph is written without them when none are set.
    const propertiesEnd = documentXml.indexOf('</w:pPr>', opening);
    const changeXml =
      `<w:${mark.kind === 'insertion' ? 'ins' : 'del'} w:id="${changeIdToNumber(mark.changeId)}"` +
      ` w:author="${xmlAttributeValue(mark.author)}" w:date="${xmlAttributeValue(mark.date)}"/>`;
    const properties = `<w:rPr>${changeXml}</w:rPr>`;
    if (propertiesEnd !== -1 && propertiesEnd < start) {
      documentXml =
        documentXml.slice(0, propertiesEnd) + properties + documentXml.slice(propertiesEnd);
    } else {
      // The paragraph is written without properties; the new properties block
      // goes directly behind the closing bracket of the paragraph tag.
      const tagEnd = documentXml.indexOf('>', opening);
      if (tagEnd === -1) continue;
      documentXml =
        documentXml.slice(0, tagEnd + 1) + `<w:pPr>${properties}</w:pPr>` + documentXml.slice(tagEnd + 1);
    }

    // The bookmark and the empty run it wrapped have done their job; a later
    // marker of the same paragraph starts behind this one.
    documentXml = documentXml.replace(
      new RegExp(`<w:bookmarkStart [^>]*w:name="${name}"[^>]*/>[\\s\\S]*?<w:bookmarkEnd[^>]*/>`),
      '',
    );
  }

  zip.file('word/document.xml', documentXml);
  const out = await zip.generateAsync({ type: 'uint8array' });
  return out;
}
