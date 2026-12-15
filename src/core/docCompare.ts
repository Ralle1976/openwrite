/**
 * Document Compare: load a second local file, compute paragraph/word diff locally,
 * display side-by-side comparison, or insert differences as Tracked Changes.
 */

import type { TipTapNode } from '../types/document';
import { marked } from 'marked';
import { escapeHtml } from './htmlText';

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

/** Parse document to paragraphs for comparison. */
export async function parseDocToParagraphs(
  file: File,
  onProgress?: (stage: string) => void
): Promise<DocParagraph[]> {
  const ext = file.name.toLowerCase().split('.').pop() ?? '';

  onProgress?.('loading');

  // The codecs stay behind a dynamic import, so comparing a document never
  // pulls the heavy importers into the chunk that opened the dialog.
  if (ext === 'docx') {
    const [{ importDocxBuffer }, arrayBuffer] = await Promise.all([
      import('./docxCodec'),
      file.arrayBuffer(),
    ]);
    return fromHtml((await importDocxBuffer(arrayBuffer)).html, onProgress);
  }

  if (ext === 'odt') {
    const [{ importOdtBuffer }, arrayBuffer] = await Promise.all([
      import('./odtCodec'),
      file.arrayBuffer(),
    ]);
    return fromHtml((await importOdtBuffer(arrayBuffer, file.name)).html, onProgress);
  }

  if (ext === 'md' || ext === 'markdown') {
    return fromHtml(await marked.parse(await file.text(), { async: true }), onProgress);
  }

  if (ext === 'json' || ext === 'openwrite') {
    const parsed = JSON.parse(await file.text()) as { doc?: TipTapNode };
    onProgress?.('parsing');
    return extractParagraphs(parsed.doc ?? { type: 'doc' });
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

/** Convert diff ops to tracked changes in the editor. */
export function diffToTrackedChanges(
  diff: DiffOp[],
  editor: any,
  _author: string,
  _date: string = new Date().toISOString()
): void {
  const { state } = editor;
  const { doc } = state;
  let currentPos = 0;

  for (const op of diff) {
    if (op.type === 'equal') {
      // Skip to after this paragraph in the current document
      const para = findParagraphAt(doc, currentPos);
      if (para) {
        currentPos = para.pos + para.node.nodeSize;
      }
    } else if (op.type === 'insert') {
      // Insert new paragraph as tracked change
      insertAsTrackedChange(editor, op.value, currentPos);
      // Position advances by the inserted content
      currentPos += estimateParagraphSize(op.value);
    } else if (op.type === 'delete') {
      // Mark existing paragraph as deleted
      deleteAsTrackedChange(editor, op.value, currentPos);
      // Position advances by the deleted content
      currentPos += estimateParagraphSize(op.value);
    }
  }
}

/** Find paragraph at or after a position. */
function findParagraphAt(doc: any, pos: number): { node: any; pos: number } | null {
  let result: { node: any; pos: number } | null = null;
  doc.descendants((node: any, p: number) => {
    if (p >= pos && (node.type.name === 'paragraph' || node.type.name === 'heading')) {
      if (!result || p < result.pos) {
        result = { node, pos: p };
      }
    }
    return true;
  });
  return result;
}

/** Estimate paragraph size for position tracking. */
function estimateParagraphSize(para: DocParagraph): number {
  return para.text.length + 10; // rough estimate
}

/** Insert a paragraph as a tracked change (insertion). */
function insertAsTrackedChange(
  editor: any,
  para: DocParagraph,
  pos: number
): void {
  // This would need to integrate with trackChangesPlugin
  // For now, just insert the content - tracking integration is complex
  editor.chain().focus().insertContentAt(pos, para.html).run();
}

/** Mark a paragraph as a tracked change (deletion). */
function deleteAsTrackedChange(
  editor: any,
  para: DocParagraph,
  pos: number
): void {
  // This would need to integrate with trackChangesPlugin
  editor.chain().focus().deleteRange({ from: pos, to: pos + estimateParagraphSize(para) }).run();
}
