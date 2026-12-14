/**
 * The author field of a Word running header or footer.
 *
 * The `{author}` token of a band becomes the `AUTHOR` field of Word, which
 * shows the author the document names in its properties. The document library
 * has elements for the page fields only, so the parts of this one are built
 * by hand.
 */
import { ImportedXmlComponent, type IRunOptions } from 'docx';

type RunChildren = NonNullable<IRunOptions['children']>;

/**
 * The begin, the instruction, the shown text and the end of the field, in the
 * order a run carries them.
 *
 * A field inside a change is written the way Word writes it — in the runs of
 * the change, a deletion with the deleted instruction and the deleted text —
 * because a field may not sit in a change as a whole. The shown text is the
 * name the field falls back on until a reader updates its fields; an author
 * that is not set shows nothing.
 */
export function authorField(name: string, deleted: boolean): RunChildren {
  const instruction = new ImportedXmlComponent(deleted ? 'w:delInstrText' : 'w:instrText', {
    'xml:space': 'preserve',
  });
  instruction.push(' AUTHOR ');
  const parts: ImportedXmlComponent[] = [
    new ImportedXmlComponent('w:fldChar', { 'w:fldCharType': 'begin' }),
    instruction,
    new ImportedXmlComponent('w:fldChar', { 'w:fldCharType': 'separate' }),
  ];
  if (name) {
    const shown = new ImportedXmlComponent(deleted ? 'w:delText' : 'w:t', {
      'xml:space': 'preserve',
    });
    shown.push(name);
    parts.push(shown);
  }
  parts.push(new ImportedXmlComponent('w:fldChar', { 'w:fldCharType': 'end' }));
  // The library takes any element here; its type only names the ones it has.
  return parts as unknown as RunChildren;
}
