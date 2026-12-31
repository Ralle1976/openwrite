/**
 * Footnotes and endnotes out of the Word file (import side).
 *
 * The converter drops the empty runs the references live in, so the
 * references become text markers before the file is read and the markers
 * become the references of the editor afterwards; the notes come from
 * `footnotes.xml` and `endnotes.xml` themselves and land as the trailing
 * section the editor knows.
 */
import { decodeHtmlEntities } from './htmlSanitizer';
import { escapeHtml } from './htmlText';
import type { FootnoteKind } from './footnotes';
import { ArchiveLimitError, loadDocumentArchive } from './zipGuards';

/** The text markers the import rides on, stripped when the notes are gone. */
const IMPORT_MARKER = /\[\[OW-(?:FN|EN):-?\d+\]\]/g;

/**
 * The footnote references become text markers before the converter reads the
 * file: the converter drops the empty runs the references live in, but it
 * keeps text. Returns the marked package, or null when nothing to mark.
 */
export async function applyDocxFootnoteMarkers(
  arrayBuffer: ArrayBuffer,
): Promise<ArrayBuffer | null> {
  const zip = await loadDocumentArchive(arrayBuffer);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return null;
  const documentXml = await documentFile.async('string');
  if (
    !documentXml.includes('<w:footnoteReference') &&
    !documentXml.includes('<w:endnoteReference')
  ) {
    return null;
  }

  const markedXml = documentXml
    .replace(
      /<w:footnoteReference\b[^>]*(?:\/>|>\s*<\/w:footnoteReference>)/g,
      (tag) => {
        const id = /w:id="(-?\d+)"/.exec(tag)?.[1];
        return id ? `<w:t xml:space="preserve">[[OW-FN:${id}]]</w:t>` : tag;
      },
    )
    .replace(
      /<w:endnoteReference\b[^>]*(?:\/>|>\s*<\/w:endnoteReference>)/g,
      (tag) => {
        const id = /w:id="(-?\d+)"/.exec(tag)?.[1];
        return id ? `<w:t xml:space="preserve">[[OW-EN:${id}]]</w:t>` : tag;
      },
    );

  zip.file('word/document.xml', markedXml);
  const out = await zip.generateAsync({ type: 'uint8array' });
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}

/**
 * The markers become the references of the editor and the notes of the file
 * join as the trailing section. A note the file carries no body for stays a
 * reference without its note; the warnings name them.
 */
export interface AppliedDocxNotes {
  html: string;
  warnings: string[];
}

export async function applyDocxNotes(
  html: string,
  arrayBuffer: ArrayBuffer,
): Promise<AppliedDocxNotes> {
  if (!html.includes('[[OW-FN:') && !html.includes('[[OW-EN:')) {
    return { html, warnings: [] };
  }

  let footnoteBodies: Map<string, string[]>;
  let endnoteBodies: Map<string, string[]>;
  try {
    footnoteBodies = await readNotePart(arrayBuffer, 'word/footnotes.xml');
    endnoteBodies = await readNotePart(arrayBuffer, 'word/endnotes.xml');
  } catch (err) {
    if (err instanceof ArchiveLimitError) throw err;
    return { html: html.replace(IMPORT_MARKER, ''), warnings: [] };
  }

  // The markers become references, in the order the body shows them; a note
  // the body never references has no number and does not show.
  const ids: { id: string; kind: FootnoteKind }[] = [];
  const seen = new Set<string>();
  let out = html
    .replace(/\[\[OW-FN:(-?\d+)\]\]/g, (_full, num: string) => {
      const id = `fn-${num}`;
      if (!seen.has(id)) {
        seen.add(id);
        ids.push({ id, kind: 'footnote' });
      }
      return `<sup class="ow-footnote-ref" data-footnote-id="${id}" data-footnote-kind="footnote"></sup>`;
    })
    .replace(/\[\[OW-EN:(-?\d+)\]\]/g, (_full, num: string) => {
      const id = `en-${num}`;
      if (!seen.has(id)) {
        seen.add(id);
        ids.push({ id, kind: 'endnote' });
      }
      return `<sup class="ow-footnote-ref" data-footnote-id="${id}" data-footnote-kind="endnote"></sup>`;
    });

  // The notes land in the order the references carry them; a reference the
  // file answers with no body keeps its marker replaced but no note.
  const entries: string[] = [];
  const warnings: string[] = [];
  for (const ref of ids) {
    const bodies = ref.kind === 'footnote' ? footnoteBodies : endnoteBodies;
    const paragraphs = bodies.get(ref.id.slice(3));
    if (!paragraphs) {
      warnings.push(`Footnote ${ref.id.slice(3)} has no body in the file.`);
      continue;
    }
    entries.push(
      `<div class="ow-footnote" data-footnote-id="${ref.id}" data-footnote-kind="${ref.kind}">${paragraphs.join('')}</div>`,
    );
  }
  if (entries.length > 0) {
    out += `<div class="ow-footnotes" data-ow-footnotes="true">${entries.join('')}</div>`;
  }
  return { html: out, warnings };
}

/** The notes of one part of the package: their id and their text paragraphs. */
async function readNotePart(
  arrayBuffer: ArrayBuffer,
  part: string,
): Promise<Map<string, string[]>> {
  const zip = await loadDocumentArchive(arrayBuffer);
  const file = zip.file(part);
  if (!file) return new Map();
  const xml = await file.async('string');
  const notes = new Map<string, string[]>();
  const entryRe = /<w:(footnote|endnote)\b([^>]*)>([\s\S]*?)<\/w:\1>/g;
  for (const entry of xml.matchAll(entryRe)) {
    const id = /w:id="(-?\d+)"/.exec(entry[2])?.[1];
    if (!id || /w:type="(?:separator|continuationSeparator)"/.test(entry[2])) continue;
    notes.set(id, noteParagraphHtml(entry[3]));
  }
  return notes;
}

/** The paragraphs of one note entry as HTML blocks. */
function noteParagraphHtml(bodyXml: string): string[] {
  const blocks: string[] = [];
  for (const p of bodyXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? []) {
    const text = [...p.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
      .map((m) => m[1])
      .join('');
    // The text is decoded and then escaped again: a note that carries its
    // tags as literal text (`&lt;div&gt;`) stays text instead of becoming markup.
    if (text.trim()) blocks.push(`<p>${escapeHtml(decodeHtmlEntities(text))}</p>`);
  }
  return blocks.length > 0 ? blocks : ['<p></p>'];
}

