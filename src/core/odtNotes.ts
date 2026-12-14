/**
 * The notes of the .odt exporter.
 *
 * A reference in the body names its note, the first reference numbers it,
 * and the note rides inside its reference the way OpenDocument stores notes.
 * The bodies degrade to plain paragraphs.
 */
import type { TipTapNode } from '../types/document';
import { collectFootnoteEntries, type FootnoteKind } from './footnotes';
import { extractPlainText } from './metrics';
import { serializeInlineOdt, type OdtNoteRenderer } from './odtInline';
import { encodeOdfText } from './odtXml';
import type { InlineStyleRegistry } from './odtStyles';
import type { ChangeRegistry } from './odtChanges';

/**
 * The renderer of the notes of a document: a reference in the body names its
 * note, the first reference numbers it, a later one reuses its number, and
 * the note rides inside its reference the way OpenDocument stores notes.
 */
export function createOdtNoteRenderer(
  doc: TipTapNode,
  registry: InlineStyleRegistry,
  changes: ChangeRegistry,
): OdtNoteRenderer {
  const noteBodies = new Map(collectFootnoteEntries(doc).map((note) => [note.id, note]));
  const noteNumbers = new Map<string, number>();
  let footnoteCount = 0;
  let endnoteCount = 0;
  return (id: string, kind: FootnoteKind): string => {
    const note = noteBodies.get(id);
    if (!note) return '';
    let number = noteNumbers.get(id);
    if (number === undefined) {
      number = kind === 'endnote' ? ++endnoteCount : ++footnoteCount;
      noteNumbers.set(id, number);
    }
    const bodyBlocks = note.blocks
      .map((block) => {
        if (block.type === 'paragraph' || block.type === 'heading') {
          return `<text:p text:style-name="Footnote">${serializeInlineOdt(block.content, registry, changes)}</text:p>`;
        }
        const text = extractPlainText(block).trim();
        return text ? `<text:p text:style-name="Footnote">${encodeOdfText(text)}</text:p>` : '';
      })
      .join('');
    return (
      `<text:note text:id="ftn${number}" text:note-class="${kind}">` +
      `<text:note-citation>${number}</text:note-citation>` +
      `<text:note-body>${bodyBlocks || '<text:p text:style-name="Footnote"/>'}</text:note-body>` +
      `</text:note>`
    );
  };
}
