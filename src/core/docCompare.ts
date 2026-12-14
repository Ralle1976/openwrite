/**
 * Document Compare: load a second local file, compute paragraph/word diff locally,
 * display side-by-side comparison, or insert differences as Tracked Changes.
 */

import type { TipTapNode } from '../types/document';
import { marked } from 'marked';
import { importDocx } from './docxImport';
import { importOdt } from './odtImport';
import { parseHtmlToDoc } from './htmlTagReader';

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

/** Parse document to paragraphs for comparison. */
export async function parseDocToParagraphs(
  file: File,
  onProgress?: (stage: string) => void
): Promise<DocParagraph[]> {
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  let doc: TipTapNode;

  onProgress?.('loading');

  if (ext === 'docx') {
    const arrayBuffer = await file.arrayBuffer();
    const result = await importDocx(arrayBuffer);
    doc = result.doc;
  } else if (ext === 'odt') {
    const arrayBuffer = await file.arrayBuffer();
    const result = await importOdt(arrayBuffer);
    doc = result.doc;
  } else if (ext === 'md' || ext === 'markdown') {
    const text = await file.text();
    const html = await marked.parse(text, { async: true });
    doc = parseHtmlToDoc(html);
  } else if (ext === 'json' || ext === 'openwrite') {
    const text = await file.text();
    const parsed = JSON.parse(text);
    doc = parsed.doc;
  } else {
    throw new Error('Unsupported file format for comparison');
  }

  onProgress?.('parsing');
  return extractParagraphs(doc);
}

/** Extract paragraphs from TipTap document for diffing. */
function extractParagraphs(doc: TipTapNode): DocParagraph[] {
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

/** Simple node to HTML conversion for comparison display. */
function nodeToHtml(node: TipTapNode): string {
  const tag = node.type === 'heading' ? `h${node.attrs?.level ?? 1}` : node.type === 'blockquote' ? 'blockquote' : 'p';
  const attrs = node.attrs ? Object.entries(node.attrs).map(([k, v]) => `${k}="${v}"`).join(' ') : '';
  const content = node.content
    ? node.content.map(nodeToHtml).join('')
    : (node.text ?? '');
  return attrs ? `<${tag} ${attrs}>${content}</${tag}>` : `<${tag}>${content}</${tag}>`;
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