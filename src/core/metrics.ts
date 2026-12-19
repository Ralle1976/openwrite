import { collectFootnoteEntries } from './footnotes';
import { formatSignaturePlainText } from './signatureBlock';
import type { DocumentMetrics, OutlineItem, TipTapNode } from '../types/document';

const PARAGRAPH_BLOCK_TYPES = new Set(['paragraph', 'heading', 'codeBlock']);

interface PlainTextOptions {
  /**
   * Leave out the text of a tracked deletion. The status bar and the Markdown
   * export describe the document as it stands after every change is accepted;
   * the formats that carry the changes themselves (`.docx`, `.odt`, HTML)
   * read the marks on their own.
   */
  finalText?: boolean;
}

/** A paragraph or heading whose recorded break is on its way out of the document. */
function markDeletedParagraph(node: TipTapNode): boolean {
  return (
    (node.type === 'paragraph' || node.type === 'heading') &&
    node.attrs?.markChangeKind === 'deletion'
  );
}

/** True when the node's text carries a tracked deletion and is on its way out. */
export function isTrackedDeletion(node: TipTapNode): boolean {
  return Array.isArray(node.marks) && node.marks.some((mark) => mark.type === 'deletion');
}

/** Extract plain text recursively from a TipTap JSON node. */
export function extractPlainText(
  node: TipTapNode | undefined | null,
  options: PlainTextOptions = {},
): string {
  if (!node) return '';
  if (typeof node.text === 'string') {
    return options.finalText && isTrackedDeletion(node) ? '' : node.text;
  }
  if (node.type === 'citation') {
    const key = String(node.attrs?.citationKey ?? node.attrs?.label ?? 'ref').trim();
    return key ? `[${key}]` : '[ref]';
  }
  if (node.type === 'signatureBlock') {
    return formatSignaturePlainText(node.attrs);
  }
  if (!Array.isArray(node.content)) return '';

  const blockTypes = new Set([
    'paragraph',
    'heading',
    'blockquote',
    'codeBlock',
    'listItem',
    'taskItem',
    'tableRow',
  ]);

  const parts = node.content.map((child) => extractPlainText(child, options));
  const separator = blockTypes.has(node.type) ? '' : '\n';
  if (!options.finalText || separator === '') return parts.join(separator);

  // The final text has no break behind a block whose mark is a tracked
  // deletion: that block is on its way into the next one.
  const children: TipTapNode[] = node.content;
  let text = '';
  let previous: TipTapNode | null = null;
  children.forEach((child, index) => {
    if (previous && !markDeletedParagraph(previous)) text += separator;
    text += parts[index] ?? '';
    previous = child;
  });
  return text;
}

/** Count non-empty paragraph-level blocks recursively without double-counting containers. */
export function countParagraphs(
  node: TipTapNode | undefined | null,
  options: PlainTextOptions = {},
): number {
  if (!node) return 0;
  if (PARAGRAPH_BLOCK_TYPES.has(node.type)) {
    return extractPlainText(node, options).trim().length > 0 ? 1 : 0;
  }
  if (!Array.isArray(node.content)) return 0;

  let total = 0;
  const children = node.content;
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index]!;
    const own = countParagraphs(child, options);
    total += own;
    // The break behind a block with a tracked deletion is gone in the final
    // document: the block does not add a place of its own when one block
    // follows it to take its text in. A block that carries no text of its own
    // never had a place, so nothing is taken back from it.
    if (
      options.finalText &&
      own > 0 &&
      markDeletedParagraph(child) &&
      index + 1 < children.length &&
      PARAGRAPH_BLOCK_TYPES.has(children[index + 1]!.type)
    ) {
      total -= 1;
    }
  }
  return total;
}

/** Count structural elements and sentences for detailed reading statistics. */
function countStructure(doc: TipTapNode | undefined | null): {
  headings: number;
  tables: number;
  images: number;
  footnotes: number;
  signatures: number;
} {
  let headings = 0;
  let tables = 0;
  let images = 0;
  let footnotes = 0;
  let signatures = 0;
  const walk = (node: TipTapNode | undefined | null) => {
    if (!node) return;
    if (node.type === 'heading') headings += 1;
    else if (node.type === 'table') tables += 1;
    else if (node.type === 'image') images += 1;
    else if (node.type === 'footnoteReference') footnotes += 1;
    else if (node.type === 'signatureBlock') signatures += 1;
    if (Array.isArray(node.content)) {
      for (const child of node.content) walk(child);
    }
  };
  walk(doc);
  return { headings, tables, images, footnotes, signatures };
}

function estimateSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-zäöüß]/g, '');
  if (!clean) return 0;
  const groups = clean.match(/[aeiouyäöü]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

/** Compute word, character, paragraph, reading time, and page estimates from TipTap JSON. */
export function computeDocumentMetrics(doc: TipTapNode | undefined | null): DocumentMetrics {
  // The counts follow the final text: a word that carries a tracked deletion
  // is on its way out of the document and is not counted. A paragraph whose
  // only text is on its way out is not a paragraph of the final document.
  // The body reads without the notes list — the words of the notes join
  // below, exactly once.
  const bodyDoc: TipTapNode | undefined | null =
    doc && Array.isArray(doc.content)
      ? { ...doc, content: doc.content.filter((block) => block.type !== 'footnotesList') }
      : doc;
  const text = extractPlainText(bodyDoc, { finalText: true }).trim();
  const paragraphs = countParagraphs(bodyDoc, { finalText: true });
  const structure = countStructure(bodyDoc);

  // The words of the notes count with the document the way readers read them.
  const noteText = collectFootnoteEntries(doc)
    .map((note) => note.blocks.map((block) => extractPlainText(block, { finalText: true })).join(' '))
    .join(' ')
    .trim();

  if (!text && !noteText) {
    return {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      paragraphs,
      readingMinutes: 0,
      estimatedPages: 1,
      sentences: 0,
      speakingMinutes: 0,
      ...structure,
      readabilityScore: null,
    };
  }

  const wordsList = text ? text.split(/\s+/).filter(Boolean) : [];
  const noteWordsList = noteText ? noteText.split(/\s+/).filter(Boolean) : [];
  const allWords = [...wordsList, ...noteWordsList];
  const words = allWords.length;
  const fullText = [text, noteText].filter(Boolean).join(' ');
  const characters = fullText.length;
  const charactersNoSpaces = fullText.replace(/\s+/g, '').length;
  const readingMinutes = Math.max(1, Math.ceil(words / 220));
  const speakingMinutes = Math.max(1, Math.ceil(words / 130));
  const estimatedPages = Math.max(1, Math.ceil(words / 420));
  const sentenceMatches = fullText.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?\n]+$/g);
  const sentences = Math.max(words > 0 ? 1 : 0, sentenceMatches ? sentenceMatches.length : 0);
  const totalSyllables = allWords.reduce((sum, word) => sum + estimateSyllables(word), 0);
  const asl = sentences > 0 ? words / sentences : words;
  const asw = words > 0 ? totalSyllables / words : 1;
  // Amstad/Flesch-style readability score clamped to [0, 100].
  const rawScore = words >= 10 ? Math.round(180 - asl - 58.5 * asw) : null;
  const readabilityScore =
    rawScore !== null ? Math.min(100, Math.max(0, rawScore)) : null;

  return {
    words,
    characters,
    charactersNoSpaces,
    paragraphs,
    readingMinutes,
    estimatedPages,
    sentences,
    speakingMinutes,
    ...structure,
    readabilityScore,
  };
}

/** Extract H1-H3 outline items recursively from a TipTap document. */
export function extractOutline(doc: TipTapNode | undefined | null): OutlineItem[] {
  if (!doc) return [];

  const items: OutlineItem[] = [];
  let headingIndex = 0;

  const walk = (node: TipTapNode) => {
    if (node.type === 'heading') {
      const rawLevel = Number(node.attrs?.level ?? 1);
      if (rawLevel >= 1 && rawLevel <= 3) {
        const text = extractPlainText(node).trim() || 'Untitled Section';
        items.push({
          id: `heading-${headingIndex}`,
          level: rawLevel as 1 | 2 | 3,
          text,
          index: headingIndex,
        });
        headingIndex += 1;
      }
      return;
    }

    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
    }
  };

  walk(doc);
  return items;
}

export interface OutlineTraversableDoc {
  descendants(
    cb: (
      node: { type: { name: string }; attrs?: Record<string, unknown> },
      pos: number,
    ) => void | boolean,
  ): void;
}

/** Return the 0-based H1-H3 outline index active at a given ProseMirror selection position. */
export function findActiveHeadingIndexFromDoc(
  doc: OutlineTraversableDoc,
  selectionPos: number,
): number {
  let currentHeadingIdx = -1;
  let activeIdx = -1;

  doc.descendants((node, pos) => {
    if (node.type.name === 'heading') {
      const level = Number(node.attrs?.level ?? 1);
      if (level >= 1 && level <= 3) {
        currentHeadingIdx += 1;
        if (pos <= selectionPos) {
          activeIdx = currentHeadingIdx;
        }
      }
      return false;
    }
    return true;
  });

  return activeIdx;
}

/** Return the ProseMirror document position inside the Nth H1-H3 heading, or null if not found. */
export function findHeadingPositionInDoc(
  doc: OutlineTraversableDoc,
  targetIndex: number,
): number | null {
  let currentHeadingIdx = 0;
  let foundPos: number | null = null;

  doc.descendants((node, pos) => {
    if (foundPos !== null) return false;
    if (node.type.name === 'heading') {
      const level = Number(node.attrs?.level ?? 1);
      if (level >= 1 && level <= 3) {
        if (currentHeadingIdx === targetIndex) {
          foundPos = pos + 1;
          return false;
        }
        currentHeadingIdx += 1;
      }
      return false;
    }
    return true;
  });

  return foundPos;
}
