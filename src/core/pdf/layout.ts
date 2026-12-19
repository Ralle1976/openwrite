/**
 * Turn a TipTap document into the blocks of a paginated PDF.
 *
 * The document is broken into blocks — paragraph lines, tables, images, rules
 * and page breaks. `pagination.ts` then places the blocks on the pages.
 */
import type { TipTapNode } from '../../types/document';
import { mergeDeletedBreakParagraphs } from '../finalText';
import { extractTocHeadings } from '../toc';
import { normalizeLineHeight, normalizeTextAlign } from '../typography';
import type { PdfFontFamily } from './fonts';
import { inlineSegments } from './inline';
import { layoutTable, type LaidTable } from './tableLayout';
import { layoutSignatureBlock, type LaidSignature } from './draw/signatureBlock';
import {
  breakIntoLines,
  type Line,
  type PdfAlign,
  type Segment,
  type TextStyleSpec,
} from './textLayout';

export interface LaidImage {
  /** The `src` of the image node, used to name the PDF resource. */
  src: string;
  /** The encoded image, or null when it could not be embedded. */
  data: { bytes: Uint8Array; width: number; height: number; isJpeg: boolean } | null;
  width: number;
  height: number;
  alt: string;
  caption: string;
  align: PdfAlign;
}

export interface LaidTocRow {
  headingIndex: number;
  level: 1 | 2 | 3;
  title: string;
  /** 1-based resolved page number, or 0 before resolution. */
  pageNumber: number;
  /** 0-based PDF target page index for internal GoTo links. */
  targetPage?: number;
  targetLeft?: number;
  targetTop?: number;
  height: number;
}

export type LaidBlock =
  | {
      kind: 'text';
      lines: Line[];
      align: PdfAlign;
      spaceBefore: number;
      spaceAfter: number;
      indent: number;
      firstLineIndent?: number;
      hangingIndent?: number;
      /** The level of the heading the block lays out, for the outline of the PDF. */
      headingLevel?: number;
      /** 0-based reading-order index across H1-H3 headings for TOC page resolution. */
      headingIndex?: number;
    }
  | {
      kind: 'toc';
      title: string;
      rows: LaidTocRow[];
      leadHeight: number;
      spaceBefore: number;
      spaceAfter: number;
    }
  | { kind: 'table'; table: LaidTable; spaceBefore: number; spaceAfter: number }
  | { kind: 'image'; image: LaidImage; spaceBefore: number; spaceAfter: number }
  | { kind: 'signature'; signature: LaidSignature; spaceBefore: number; spaceAfter: number }
  | { kind: 'rule'; spaceBefore: number; spaceAfter: number }
  | { kind: 'pageBreak' };

const DEFAULT_FONT_SIZE = 11;
const DEFAULT_LINE_HEIGHT = 1.35;
const MM_TO_PT = 72 / 25.4;

function readParagraphMetrics(node: TipTapNode, defaultBefore: number, defaultAfter: number) {
  const spaceBefore = typeof node.attrs?.spaceBefore === 'number' ? node.attrs.spaceBefore : defaultBefore;
  const spaceAfter = typeof node.attrs?.spaceAfter === 'number' ? node.attrs.spaceAfter : defaultAfter;
  const firstLineIndent = typeof node.attrs?.firstLineIndent === 'number' ? node.attrs.firstLineIndent * MM_TO_PT : 0;
  const hangingIndent = typeof node.attrs?.hangingIndent === 'number' ? node.attrs.hangingIndent * MM_TO_PT : 0;
  return { spaceBefore, spaceAfter, firstLineIndent, hangingIndent };
}

const HEADING_SIZES: Record<number, number> = { 1: 24, 2: 18, 3: 15, 4: 13, 5: 12, 6: 11 };

function lineHeightFactor(node: TipTapNode): number {
  return normalizeLineHeight(node.attrs?.lineHeight) ?? DEFAULT_LINE_HEIGHT;
}

function plainStyle(size: number, family: PdfFontFamily = 'sans'): TextStyleSpec {
  return {
    font: { family, bold: false, italic: false },
    size,
    color: '#1C1917',
    underline: false,
    strike: false,
  };
}

function withRoleDefaults(segments: Segment[], role: unknown): Segment[] {
  if (role !== 'title' && role !== 'subtitle') return segments;
  return segments.map((seg) => {
    if (role === 'title') {
      return {
        ...seg,
        style: {
          ...seg.style,
          size: seg.style.size === 24 ? 24 : seg.style.size,
          font: { ...seg.style.font, family: 'serif', bold: true },
        },
      };
    }
    return {
      ...seg,
      style: {
        ...seg.style,
        font: { ...seg.style.font, italic: true },
        color: seg.style.color === '#1C1917' ? '#525866' : seg.style.color,
      },
    };
  });
}

function pushListBlocks(
  listNode: TipTapNode,
  depth: number,
  contentWidth: number,
  blocks: LaidBlock[],
  footnoteNumbers?: Map<string, number>,
): void {
  const indent = 18 * (depth + 1);
  const avail = Math.max(80, contentWidth - indent);
  const isOrdered = listNode.type === 'orderedList';
  const isTask = listNode.type === 'taskList';
  let index = 1;

  for (const item of listNode.content ?? []) {
    const marker = isOrdered
      ? `${index}. `
      : isTask
        ? item.attrs?.checked
          ? '[x] '
          : '[ ] '
        : '• ';
    index += 1;

    const children = item.content ?? [];
    const inlineParts: TipTapNode[] = [];
    const nestedLists: TipTapNode[] = [];
    for (const child of children) {
      if (child.type === 'bulletList' || child.type === 'orderedList' || child.type === 'taskList') {
        nestedLists.push(child);
      } else if (child.type === 'paragraph' && Array.isArray(child.content)) {
        if (inlineParts.length > 0) inlineParts.push({ type: 'hardBreak' });
        inlineParts.push(...child.content);
      } else {
        inlineParts.push(child);
      }
    }

    const marked: Segment[] = [
      { text: marker, style: plainStyle(DEFAULT_FONT_SIZE, isTask ? 'mono' : 'sans') },
      ...inlineSegments(inlineParts, DEFAULT_FONT_SIZE, footnoteNumbers),
    ];
    blocks.push({
      kind: 'text',
      lines: breakIntoLines(marked, avail, DEFAULT_LINE_HEIGHT),
      align: 'left',
      spaceBefore: 0,
      spaceAfter: 3,
      indent,
    });

    for (const nested of nestedLists) {
      pushListBlocks(nested, depth + 1, contentWidth, blocks, footnoteNumbers);
    }
  }
}

export interface TocTargetLocation {
  page: number;
  left: number;
  top: number;
}

/** The blocks of the document, before they are placed on pages. */
export function layoutBlocks(
  doc: TipTapNode,
  contentWidth: number,
  images: Map<string, LaidImage>,
  footnoteNumbers?: Map<string, number>,
  tocTargets?: Map<number, TocTargetLocation>,
): LaidBlock[] {
  const blocks: LaidBlock[] = [];
  let nextHeadingIndex = 0;

  for (const node of mergeDeletedBreakParagraphs(doc.content ?? [])) {
    switch (node.type) {
      case 'heading': {
        const level = Number(node.attrs?.level ?? 1);
        const size = HEADING_SIZES[level] ?? DEFAULT_FONT_SIZE;
        const headingIndex = level >= 1 && level <= 3 ? nextHeadingIndex++ : undefined;
        const pm = readParagraphMetrics(node, 14, 6);
        blocks.push({
          kind: 'text',
          lines: breakIntoLines(
            inlineSegments(node.content, size, footnoteNumbers),
            contentWidth,
            lineHeightFactor(node),
            pm.firstLineIndent,
            pm.hangingIndent,
          ),
          align: normalizeTextAlign(node.attrs?.textAlign) ?? 'left',
          spaceBefore: pm.spaceBefore,
          spaceAfter: pm.spaceAfter,
          indent: 0,
          ...(pm.firstLineIndent > 0 ? { firstLineIndent: pm.firstLineIndent } : {}),
          ...(pm.hangingIndent > 0 ? { hangingIndent: pm.hangingIndent } : {}),
          headingLevel: level,
          headingIndex,
        });
        break;
      }
      case 'paragraph': {
        const role = node.attrs?.styleRole;
        const baseSize = role === 'title' ? 24 : role === 'subtitle' ? 13 : DEFAULT_FONT_SIZE;
        const segments = withRoleDefaults(
          inlineSegments(node.content, baseSize, footnoteNumbers),
          role,
        );
        const pm = readParagraphMetrics(node, role === 'title' ? 10 : 0, role === 'title' ? 8 : role === 'subtitle' ? 10 : 6);
        blocks.push({
          kind: 'text',
          lines: breakIntoLines(segments, contentWidth, lineHeightFactor(node), pm.firstLineIndent, pm.hangingIndent),
          align: normalizeTextAlign(node.attrs?.textAlign) ?? 'left',
          spaceBefore: pm.spaceBefore,
          spaceAfter: pm.spaceAfter,
          indent: 0,
          ...(pm.firstLineIndent > 0 ? { firstLineIndent: pm.firstLineIndent } : {}),
          ...(pm.hangingIndent > 0 ? { hangingIndent: pm.hangingIndent } : {}),
        });
        break;
      }
      case 'blockquote':
        blocks.push({
          kind: 'text',
          lines: breakIntoLines(
            inlineSegments(node.content, DEFAULT_FONT_SIZE, footnoteNumbers),
            contentWidth - 18,
            DEFAULT_LINE_HEIGHT,
          ),
          align: 'left',
          spaceBefore: 6,
          spaceAfter: 6,
          indent: 18,
        });
        break;
      case 'codeBlock': {
        const text = (node.content ?? []).map((child) => child.text ?? '').join('');
        const lines: Line[] = text.split('\n').map((lineText) => ({
          segments: [{ text: lineText, style: plainStyle(DEFAULT_FONT_SIZE, 'mono') }],
          width: 0,
          height: DEFAULT_FONT_SIZE * 1.3,
          wrapped: false,
        }));
        blocks.push({
          kind: 'text',
          lines,
          align: 'left',
          spaceBefore: 6,
          spaceAfter: 6,
          indent: 12,
        });
        break;
      }
      case 'bulletList':
      case 'orderedList':
      case 'taskList':
        pushListBlocks(node, 0, contentWidth, blocks, footnoteNumbers);
        break;
      case 'horizontalRule':
        blocks.push({ kind: 'rule', spaceBefore: 8, spaceAfter: 8 });
        break;
      case 'pageBreak':
        blocks.push({ kind: 'pageBreak' });
        break;
      case 'image': {
        const image = images.get(String(node.attrs?.src ?? ''));
        if (image) blocks.push({ kind: 'image', image, spaceBefore: 8, spaceAfter: 8 });
        break;
      }
      case 'signatureBlock': blocks.push(layoutSignatureBlock(node, contentWidth, images)); break;
      case 'table':
        blocks.push({
          kind: 'table',
          table: layoutTable(node, contentWidth),
          spaceBefore: 8,
          spaceAfter: 8,
        });
        break;
      case 'tableOfContents': {
        const maxLevel = Number(node.attrs?.maxLevel ?? 3);
        const title = String(node.attrs?.title ?? 'Inhaltsverzeichnis').trim() || 'Inhaltsverzeichnis';
        const headings = extractTocHeadings(doc, maxLevel);
        const rows: LaidTocRow[] = headings.map((entry) => {
          const target = tocTargets?.get(entry.index);
          return {
            headingIndex: entry.index,
            level: entry.level,
            title: entry.text,
            pageNumber: target ? target.page + 1 : 0,
            targetPage: target?.page,
            targetLeft: target?.left,
            targetTop: target?.top,
            height: entry.level === 1 ? 18 : 16,
          };
        });
        if (rows.length === 0) {
          rows.push({
            headingIndex: -1,
            level: 1,
            title: '(Keine Ueberschriften H1-H3)',
            pageNumber: 0,
            height: 16,
          });
        }
        blocks.push({
          kind: 'toc',
          title,
          rows,
          leadHeight: 26,
          spaceBefore: 8,
          spaceAfter: 12,
        });
        break;
      }
      default:
        break;
    }
  }

  return blocks;
}
