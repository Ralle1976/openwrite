/**
 * The tracked changes of a Word document.
 *
 * Word writes an inserted text as `w:ins` and a deleted text as `w:del`
 * around the runs it changed. Mammoth reads the text of an insertion but
 * drops the deleted text, so the file is prepared before it is read: every
 * change gets a character style of its own, the deleted text becomes ordinary
 * text again, and the styles carry the change into the HTML.
 */
import { loadDocumentArchive } from './zipGuards';
import { parseXmlAttrs } from './odtXml';
import { readDocxStyles } from './docxStyles';
import type { ChangeKind } from './trackChanges';

/** The styles that carry the changes into the HTML. */
interface ChangeStyle {
  /** The name of the style; it is its id in the Word file and the name the
   *  style map of the reader matches. */
  name: string;
  kind: ChangeKind;
  changeId: string;
  author: string;
  date: string;
  /** Run styles mark the changed runs; a paragraph style carries the break
   *  of a paragraph. */
  scope: 'run' | 'paragraph';
  /** The paragraph style the file gave the paragraph before the mark took
   *  over; the style map rebuilds the element this style maps to. */
  baseStyle?: string;
  /** The name the styles part gives that style. The reader matches the name
   *  of a style, not its id — Word names its built-in styles in English and
   *  keeps the id in the producer's language (a German heading is
   *  `berschrift1`, named `heading 1`). */
  baseStyleName?: string;
  /** The outline level the base style resolves to, when it carries one — the
   *  strongest signal for the element a marked paragraph maps to. */
  outlineLevel?: number | null;
}

/** The prepared file and the style map rules that belong to it. */
export interface PreparedDocxChanges {
  /** The archive that mammoth reads. */
  buffer: ArrayBuffer;
  /** The rules that map the character styles of the changes onto the HTML. */
  styleMap: string[];
  /** How many changes the file carries. */
  changeCount: number;
}

/** Escape a value for the style map of mammoth. */
function escapeStyleValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/** Add the character style of a change to the runs of a block. */
function markRuns(content: string, styleId: string): string {
  return content.replace(/<w:r(\s[^>]*)?>([\s\S]*?)<\/w:r>/g, (_full, attrs: string, inner: string) => {
    const open = `<w:r${attrs ?? ''}>`;
    if (inner.startsWith('<w:rPr>')) {
      // `w:rStyle` is the first element of the run properties.
      return `${open}<w:rPr><w:rStyle w:val="${styleId}"/>${inner.slice('<w:rPr>'.length)}</w:r>`;
    }
    return `${open}<w:rPr><w:rStyle w:val="${styleId}"/></w:rPr>${inner}</w:r>`;
  });
}

/**
 * Take the revisions of the paragraph marks out of a Word file and record
 * the paragraph styles that carry them into the HTML.
 *
 * A paragraph mark revision is a self-closing `w:ins`/`w:del` inside the
 * run properties of the paragraph properties. The reader below cannot tell
 * it from an inline change wrapper — it would read the self-closing element
 * as an opening tag and swallow the runs of the following change. Taking it
 * out first fixes that, and a paragraph style of its own carries the mark.
 *
 * The paragraph keeps its original style id in the recorded style: the rule
 * the reader gets must build the element the original style maps to, so a
 * heading stays a heading while its mark travels beside it.
 */
function takeParagraphMarkRevisions(
  documentXml: string,
  styles: ChangeStyle[],
  styleNames: Record<string, string>,
  outlineLevels: Map<string, number | null>,
): string {
  return documentXml.replace(/<w:pPr>([\s\S]*?)<\/w:pPr>/g, (pPr, inner: string) => {
    // Some producers write the revision expanded instead of self-closing.
    const normalized = inner.replace(/<w:(ins|del)(\b[^>]*?)?><\/w:\1>/g, '<w:$1$2/>');
    const revision = /<w:(ins|del)\b((?:[^>]*?)?)\/>/.exec(normalized);
    if (!revision) return pPr;
    const tag = revision[1];
    const attrs = parseXmlAttrs(revision[2] ?? '');
    const kind: ChangeKind = tag === 'ins' ? 'insertion' : 'deletion';
    const number = styles.length + 1;
    const infix = kind === 'insertion' ? 'ins' : 'del';
    const name = `ow_${infix}pm_${number}`;
    const baseStyle = /<w:pStyle\b[^>]*w:val="([^"]*)"/.exec(normalized)?.[1] ?? '';
    styles.push({
      name,
      kind,
      changeId: `w-${infix}pm-${number}`,
      author: attrs['w:author'] ?? '',
      date: attrs['w:date'] ?? '',
      scope: 'paragraph',
      baseStyle,
      baseStyleName: styleNames[baseStyle] ?? '',
      outlineLevel: outlineLevels.get(baseStyle) ?? null,
    });

    const withoutRevisions = normalized
      .replace(/<w:(ins|del)\b[^>]*?\/>/g, '')
      .replace(/<w:pStyle\b[^>]*\/>/, '')
      .replace(/<w:rPr><\/w:rPr>/g, '');
    // `w:pStyle` is the first element of the paragraph properties.
    return `<w:pPr><w:pStyle w:val="${name}"/>${withoutRevisions}</w:pPr>`;
  });
}

/** Map the style ids of the styles part onto the names they carry — the
 *  reader matches a style by its name, like mammoth does. */
function readStyleNames(stylesXml: string): Record<string, string> {
  const names: Record<string, string> = {};
  for (const style of stylesXml.matchAll(
    /<w:style\b[^>]*w:styleId="([^"]*)"[^>]*>([\s\S]*?)<\/w:style>/g,
  )) {
    // The first definition of an id wins, like the reader resolves a file.
    const id = style[1];
    if (names[id] !== undefined) continue;
    const name = /<w:name\b[^>]*w:val="([^"]*)"/.exec(style[2]);
    if (name) names[id] = name[1];
  }
  return names;
}

/** Read the styles of a Word file and add the ones of the changes. */
function addChangeStyles(stylesXml: string, styles: ChangeStyle[]): string {
  if (styles.length === 0) return stylesXml;
  const definitions = styles
    .map(
      (style) =>
        `<w:style w:type="${style.scope === 'paragraph' ? 'paragraph' : 'character'}" w:styleId="${style.name}"><w:name w:val="${escapeStyleValue(style.name)}"/></w:style>`,
    )
    .join('');
  if (!stylesXml) {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${definitions}</w:styles>`;
  }
  return stylesXml.replace('</w:styles>', `${definitions}</w:styles>`);
}

/** Register the styles part in the content types and in the relations. */
function registerStyles(
  contentTypes: string,
  relations: string,
): { contentTypes: string; relations: string } {
  const override =
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>';
  const relation =
    '<Relationship Id="rIdOpenWriteStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
  return {
    contentTypes: contentTypes.includes('/word/styles.xml')
      ? contentTypes
      : contentTypes.replace('</Types>', `${override}</Types>`),
    relations: relations.includes('Target="styles.xml"')
      ? relations
      : relations.replace('</Relationships>', `${relation}</Relationships>`),
  };
}

/** The attributes every paragraph-mark rule carries into the reader. */
function paragraphMarkRuleAttributes(style: ChangeStyle): string {
  return (
    `[data-mark-kind='${style.kind}']` +
    `[data-mark-change-id='${escapeStyleValue(style.changeId)}']` +
    `[data-mark-author='${escapeStyleValue(style.author)}']` +
    `[data-mark-date='${escapeStyleValue(style.date)}']`
  );
}

/**
 * The element a marked paragraph maps to, taken from the style it carried
 * before the mark took over.
 *
 * A heading must stay the heading its style names — the mark rides beside it
 * as data attributes. A quote maps into the blockquote with the mark on the
 * paragraph inside it. Every other style maps to the plain paragraph, the
 * element an unknown style maps to anyway.
 */
function markRule(style: ChangeStyle): string {
  const attrs = paragraphMarkRuleAttributes(style);
  // The outline level the base style resolves to is the strongest signal: a
  // heading in the file's own language is still a heading, whatever its name.
  if (style.outlineLevel !== null && style.outlineLevel !== undefined) {
    if (style.outlineLevel >= 0 && style.outlineLevel <= 5) {
      return `p[style-name='${style.name}'] => h${style.outlineLevel + 1}${attrs}:fresh`;
    }
  }
  // The name rules, then the id: the name is what the reader matches on its
  // own, and the id of a built-in style names the element even when the name
  // travels in the producer's language.
  const bases = [style.baseStyleName ?? '', style.baseStyle ?? ''].map((base) =>
    base.toLowerCase().replace(/[^a-z0-9]/g, ''),
  );
  for (const base of bases) {
    const heading = /^heading([1-6])$/.exec(base);
    if (heading) return `p[style-name='${style.name}'] => h${heading[1]}${attrs}:fresh`;
    if (base === 'heading') return `p[style-name='${style.name}'] => h1${attrs}:fresh`;
    if (base === 'quote' || base === 'blocktext') {
      return `p[style-name='${style.name}'] => blockquote > p${attrs}:fresh`;
    }
  }
  return `p[style-name='${style.name}'] => p${attrs}`;
}

/**
 * Prepare a Word file so that its tracked changes survive the import.
 *
 * Returns nothing when the file carries no change — the document is then read
 * unchanged.
 */
export async function prepareDocxChanges(
  arrayBuffer: ArrayBuffer,
): Promise<PreparedDocxChanges | null> {
  const zip = await loadDocumentArchive(arrayBuffer);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return null;

  const documentXml = await documentFile.async('string');
  if (!documentXml.includes('<w:ins') && !documentXml.includes('<w:del')) return null;

  const styles: ChangeStyle[] = [];
  const seen = new Set<string>();
  let counter = 0;

  // The styles part is read first: the names of the original styles tell the
  // mark rules which element a marked paragraph keeps.
  const stylesFile = zip.file('word/styles.xml');
  const stylesXml = stylesFile ? await stylesFile.async('string') : '';
  const styleNames = readStyleNames(stylesXml);

  // The outline levels come from the ORIGINAL file: the styles of the changes
  // are added to the archive below, and a level read from the prepared styles
  // would carry none of the names the file gave its headings.
  const styleTable = await readDocxStyles(arrayBuffer);
  const outlineLevels = new Map<string, number | null>();
  for (const [id, style] of styleTable.paragraphStyles) {
    outlineLevels.set(id, style.outlineLevel);
  }

  // The revisions of the paragraph marks go first: their self-closing
  // elements would be misread as opening tags by the inline pass below.
  const withoutMarkRevisions = takeParagraphMarkRevisions(
    documentXml,
    styles,
    styleNames,
    outlineLevels,
  );

  const preparedXml = withoutMarkRevisions.replace(
    /<w:(ins|del)(\s[^>]*)?>([\s\S]*?)<\/w:\1>/g,
    (full, tag: string, attrsRaw: string | undefined, content: string) => {
      const attrs = parseXmlAttrs(attrsRaw ?? '');
      const kind: ChangeKind = tag === 'ins' ? 'insertion' : 'deletion';
      const wordId = attrs['w:id'] ?? '';
      counter += 1;
      const key = wordId || `${kind}-${counter}`;
      if (seen.has(key)) return full;
      seen.add(key);

      const style: ChangeStyle = {
        name: `ow_${kind === 'insertion' ? 'ins' : 'del'}_${key.replace(/[^A-Za-z0-9_-]/g, '_')}`,
        kind,
        changeId: `w-${kind === 'insertion' ? 'ins' : 'del'}-${key.replace(/[^A-Za-z0-9_-]/g, '_')}`,
        author: attrs['w:author'] ?? '',
        date: attrs['w:date'] ?? '',
        scope: 'run',
      };
      styles.push(style);

      // The deleted text is ordinary text for the reader; the style says that
      // it is a deletion. The reader ignores a `w:del` element, so the
      // wrapper goes away.
      const readable =
        kind === 'deletion'
          ? content.replace(/<w:delText(\s[^>]*)?>/g, '<w:t$1>').replace(/<\/w:delText>/g, '</w:t>')
          : content;
      const marked = markRuns(readable, style.name);
      if (kind === 'deletion') return marked;
      const attributes = attrsRaw ?? '';
      return `<w:${tag}${attributes}>${marked}</w:${tag}>`;
    },
  );

  zip.file('word/styles.xml', addChangeStyles(stylesXml, styles));

  // A file without a styles part needs one — and the registration for it.
  if (!stylesFile) {
    const contentTypesFile = zip.file('[Content_Types].xml');
    const relationsFile = zip.file('word/_rels/document.xml.rels');
    if (contentTypesFile && relationsFile) {
      const registered = registerStyles(
        await contentTypesFile.async('string'),
        await relationsFile.async('string'),
      );
      zip.file('[Content_Types].xml', registered.contentTypes);
      zip.file('word/_rels/document.xml.rels', registered.relations);
    }
  }

  zip.file('word/document.xml', preparedXml);

  const styleMap = styles.map((style) =>
    style.scope === 'paragraph'
      ? markRule(style)
      : `r[style-name='${style.name}'] => ${style.kind === 'insertion' ? 'ins' : 'del'}` +
        `[data-change-id='${escapeStyleValue(style.changeId)}']` +
        `[data-author='${escapeStyleValue(style.author)}']` +
        `[data-date='${escapeStyleValue(style.date)}']`,
  );

  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;

  return { buffer, styleMap, changeCount: styles.length };
}
