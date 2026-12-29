/**
 * Document Compare: load a second local file, compute paragraph/word diff locally,
 * display side-by-side comparison, or insert differences as Tracked Changes.
 */

import type { TipTapNode } from '../types/document';
import { marked } from 'marked';
import { importHtmlDocument, sanitizeImportedHtml } from './htmlCodec';
import { escapeHtml } from './htmlText';
import { isImportableSidecarDoc, sanitizeSidecarDoc } from './importGuards';
import { readFrontMatter } from './markdownEscape';
import { MAX_IMPORT_BYTES, decodeTextPayload } from './textPayload';

export interface DocParagraph {
  index: number;
  text: string;
  html: string;
  nodeType: string;
  attrs?: Record<string, unknown>;
}

export interface DiffOp {
  type: 'equal' | 'insert' | 'delete';
  value: DocParagraph;
  index?: number; // For equal ops, index in original
}

/** The blocks a comparison shows. */
const BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, blockquote';

export type CompareErrorKey =
  | 'status.importFileTooLarge'
  | 'status.importInvalidJson'
  | 'status.importUnsupportedFile'
  | 'status.importFailed';

/** Map a `parseDocToParagraphs` error to its i18n status key. */
export function compareErrorKey(err: unknown): CompareErrorKey {
  const msg = err instanceof Error ? err.message : '';
  if (msg === 'File too large') return 'status.importFileTooLarge';
  if (msg === 'Invalid OpenWrite JSON') return 'status.importInvalidJson';
  if (msg === 'Unsupported file format for comparison' || msg === 'Unsupported file type') {
    return 'status.importUnsupportedFile';
  }
  return 'status.importFailed';
}

async function readValidatedText(file: File): Promise<string> {
  const text = decodeTextPayload(new Uint8Array(await file.arrayBuffer()));
  if (text === null) throw new Error('Unsupported file format for comparison');
  return text;
}

/** Parse document to paragraphs for comparison. */
export async function parseDocToParagraphs(
  file: File,
  onProgress?: (stage: string) => void,
): Promise<DocParagraph[]> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('File too large');
  const lower = file.name.trim().toLowerCase();
  onProgress?.('loading');

  // The codecs stay behind a dynamic import so comparing never pulls heavy importers into the modal chunk.
  if (lower.endsWith('.docx')) {
    const [{ importDocxBuffer }, buf] = await Promise.all([import('./docxCodec'), file.arrayBuffer()]);
    return fromHtml((await importDocxBuffer(buf)).html, onProgress);
  }
  if (lower.endsWith('.odt')) {
    const [{ importOdtBuffer }, buf] = await Promise.all([import('./odtCodec'), file.arrayBuffer()]);
    return fromHtml((await importOdtBuffer(buf, file.name)).html, onProgress);
  }
  if (lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.txt')) {
    const { body } = readFrontMatter(await readValidatedText(file));
    return fromHtml(sanitizeImportedHtml(await marked.parse(body, { async: true })), onProgress);
  }
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    return fromHtml(importHtmlDocument(await readValidatedText(file), file.name).html, onProgress);
  }
  if (lower.endsWith('.json') || lower.endsWith('.owrite') || lower.endsWith('.openwrite')) {
    const text = await readValidatedText(file);
    let parsed: { doc?: unknown };
    try {
      parsed = JSON.parse(text) as { doc?: unknown };
    } catch {
      throw new Error('Invalid OpenWrite JSON');
    }
    if (!isImportableSidecarDoc(parsed?.doc)) throw new Error('Invalid OpenWrite JSON');
    let safeDoc: TipTapNode;
    try {
      safeDoc = sanitizeSidecarDoc(parsed.doc as TipTapNode);
    } catch {
      throw new Error('Invalid OpenWrite JSON');
    }
    onProgress?.('parsing');
    return extractParagraphs(safeDoc);
  }

  throw new Error('Unsupported file format for comparison');
}

/** Read the blocks of an imported HTML document for diffing. */
function fromHtml(html: string, onProgress?: (stage: string) => void): DocParagraph[] {
  onProgress?.('parsing');

  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const paragraphs: DocParagraph[] = [];
  let index = 0;

  for (const element of parsed.body.querySelectorAll(BLOCK_SELECTOR)) {
    const tag = element.tagName;
    const nodeType = tag === 'BLOCKQUOTE' ? 'blockquote' : tag === 'P' ? 'paragraph' : 'heading';
    const text = element.textContent ?? '';
    if (!text.trim() && nodeType !== 'heading') continue;
    paragraphs.push({
      index: index++,
      text,
      html: element.outerHTML,
      nodeType,
      ...(nodeType === 'heading' ? { attrs: { level: Number(tag.slice(1)) } } : {}),
    });
  }

  return paragraphs;
}

/** Extract paragraphs from TipTap document for diffing. */
export function extractParagraphs(doc: TipTapNode): DocParagraph[] {
  const paragraphs: DocParagraph[] = [];
  let index = 0;

  function walk(node: TipTapNode, depth: number = 0) {
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'blockquote') {
      const text = getTextContent(node) ?? '';
      const html = nodeToHtml(node);
      if (text.trim() || node.type === 'heading') {
        paragraphs.push({
          index: index++,
          text,
          html,
          nodeType: node.type,
          attrs: node.attrs,
        });
      }
    }

    if (node.content) {
      for (const child of node.content) {
        walk(child, depth + 1);
      }
    }
  }

  walk(doc);
  return paragraphs;
}

/** Get text content from a TipTap node recursively. */
function getTextContent(node: TipTapNode): string {
  if (node.text) return node.text;
  if (node.content) {
    return node.content.map(getTextContent).join('');
  }
  return '';
}

/** The marks a comparison shows, as the tags they stand for. */
const MARK_TAGS: Record<string, string> = {
  bold: 'strong',
  italic: 'em',
  underline: 'u',
  strike: 's',
  code: 'code',
};

/** Simple node to HTML conversion for comparison display. */
function nodeToHtml(node: TipTapNode): string {
  if (node.type === 'text') {
    // The text of a stored document is escaped: the comparison renders it.
    const text = escapeHtml(node.text ?? '');
    return (node.marks ?? []).reduce(
      (html, mark) => (MARK_TAGS[mark.type] ? `<${MARK_TAGS[mark.type]}>${html}</${MARK_TAGS[mark.type]}>` : html),
      text,
    );
  }

  const tag = node.type === 'heading' ? `h${node.attrs?.level ?? 1}` : node.type === 'blockquote' ? 'blockquote' : 'p';
  const content = (node.content ?? []).map(nodeToHtml).join('');
  return `<${tag}>${content}</${tag}>`;
}

/** Compute diff between two paragraph arrays using LCS (Longest Common Subsequence). */
export function computeDiff(oldParas: DocParagraph[], newParas: DocParagraph[]): DiffOp[] {
  // Build LCS table
  const m = oldParas.length;
  const n = newParas.length;
  const dp: number[][] = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (paragraphsEqual(oldParas[i - 1], newParas[j - 1])) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  // Reconstruct diff
  const ops: DiffOp[] = [];
  let i = m, j = n;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && paragraphsEqual(oldParas[i - 1], newParas[j - 1])) {
      ops.unshift({ type: 'equal', value: oldParas[i - 1], index: i - 1 });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      ops.unshift({ type: 'insert', value: newParas[j - 1] });
      j--;
    } else if (i > 0) {
      ops.unshift({ type: 'delete', value: oldParas[i - 1] });
      i--;
    }
  }

  return ops;
}

/** Check if two paragraphs are equal (for LCS). */
function paragraphsEqual(a: DocParagraph, b: DocParagraph): boolean {
  // Compare normalized text content
  return a.text.trim() === b.text.trim() && a.nodeType === b.nodeType;
}

/** Convert diff ops to tracked changes in the editor in one atomic transaction. */
export function diffToTrackedChanges(
  diff: DiffOp[],
  editor: any,
  author: string,
  date: string = new Date().toISOString(),
): void {
  const { state } = editor;
  const { schema } = state;
  const insMarkType = schema.marks.insertion;
  const delMarkType = schema.marks.deletion;

  // Map existing top-level comparable blocks (matching extractParagraphs order)
  const docBlocks: Array<{ node: any; pos: number }> = [];
  state.doc.descendants((node: any, pos: number) => {
    if (node.type.name === 'paragraph' || node.type.name === 'heading' || node.type.name === 'blockquote') {
      const text = node.textContent ?? '';
      if (text.trim() || node.type.name === 'heading') {
        docBlocks.push({ node, pos });
      }
    }
    return true;
  });

  type PlannedEdit =
    | { kind: 'markDelete'; pos: number; node: any; changeId: string }
    | { kind: 'insertBlock'; pos: number; para: DocParagraph; changeId: string };

  const edits: PlannedEdit[] = [];
  let blockCursor = 0;
  const seed = Date.now();
  let seq = 0;

  for (const op of diff) {
    if (op.type === 'equal') {
      blockCursor += 1;
    } else if (op.type === 'delete') {
      const existing = docBlocks[blockCursor];
      if (existing) {
        edits.push({
          kind: 'markDelete',
          pos: existing.pos,
          node: existing.node,
          changeId: `cmp-${seed}-${++seq}`,
        });
        blockCursor += 1;
      }
    } else if (op.type === 'insert') {
      const anchor = docBlocks[blockCursor];
      const insertPos = anchor ? anchor.pos : state.doc.content.size;
      edits.push({
        kind: 'insertBlock',
        pos: insertPos,
        para: op.value,
        changeId: `cmp-${seed}-${++seq}`,
      });
    }
  }

  if (edits.length === 0) return;

  const tr = state.tr;
  // Apply from highest document offset down so earlier positions remain stable.
  for (let idx = edits.length - 1; idx >= 0; idx -= 1) {
    const edit = edits[idx]!;
    if (edit.kind === 'markDelete') {
      const from = edit.pos + 1;
      const to = edit.pos + edit.node.nodeSize - 1;
      if (delMarkType && to > from) {
        tr.addMark(
          from,
          to,
          delMarkType.create({ changeId: edit.changeId, author, date }),
        );
      } else if (!delMarkType) {
        tr.delete(edit.pos, edit.pos + edit.node.nodeSize);
      }
    } else {
      const node = buildComparedBlockNode(schema, edit.para, insMarkType, edit.changeId, author, date);
      if (node) tr.insert(edit.pos, node);
    }
  }
  editor.view.dispatch(tr);
}

function buildComparedBlockNode(
  schema: any,
  para: DocParagraph,
  insMarkType: any,
  changeId: string,
  author: string,
  date: string,
): any | null {
  const mark = insMarkType ? [insMarkType.create({ changeId, author, date })] : [];
  const textNode = para.text ? schema.text(para.text, mark) : null;
  const content = textNode ? [textNode] : [];

  if (para.nodeType === 'heading' && schema.nodes.heading) {
    const level = Math.min(6, Math.max(1, Number(para.attrs?.level ?? 1)));
    return schema.nodes.heading.create({ level }, content);
  }
  if (para.nodeType === 'blockquote' && schema.nodes.blockquote && schema.nodes.paragraph) {
    return schema.nodes.blockquote.create(null, [schema.nodes.paragraph.create(null, content)]);
  }
  if (schema.nodes.paragraph) {
    return schema.nodes.paragraph.create(null, content);
  }
  return null;
}
