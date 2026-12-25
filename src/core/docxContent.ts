import {
  AlignmentType,
  CommentRangeEnd,
  CommentRangeStart,
  CommentReference,
  DeletedTextRun,
  ExternalHyperlink,
  FootnoteReferenceRun,
  HeadingLevel,
  InsertedTextRun,
  LineRuleType,
  PageBreak,
  Paragraph,
  TextRun,
  UnderlineType,
  type IRunOptions,
} from 'docx';
import type { TipTapMark, TipTapNode } from '../types/document';
import type { DocxCommentContext } from './docxComments';
import { sanitizeHtmlUrl } from './htmlCodec';
import { formatInlineCitationText } from './sources';
import { normalizeLineHeight, normalizeTextAlign, readTextStyle } from './typography';
import { docxColorValue, docxFontSizeHalfPoints, docxLineSpacing } from './typographyFormats';
import {
  BULLET_NUMBERING,
  ORDERED_NUMBERING,
  TASK_DONE_NUMBERING,
  TASK_OPEN_NUMBERING,
  WORD_LIST_LEVELS,
} from './docxNumbering';
import { changeIdToNumber, readChangeMark } from './trackChanges';

type DocxAlignment = (typeof AlignmentType)[keyof typeof AlignmentType];
type DocxLineRule = (typeof LineRuleType)[keyof typeof LineRuleType];

/** A paragraph that carries nothing but a manual page break. */
export function pageBreakParagraph(): Paragraph {
  return new Paragraph({ children: [new PageBreak()] });
}

export function mapHeadingLevel(level: number) {
  switch (level) {
    case 1:
      return HeadingLevel.HEADING_1;
    case 2:
      return HeadingLevel.HEADING_2;
    case 3:
      return HeadingLevel.HEADING_3;
    case 4:
      return HeadingLevel.HEADING_4;
    case 5:
      return HeadingLevel.HEADING_5;
    default:
      return HeadingLevel.HEADING_6;
  }
}

export function hasMark(marks: TipTapMark[] | undefined, type: string): boolean {
  return Boolean(marks?.some((m) => m.type === type));
}

/** Word paragraph alignment for a document node. */
export function docxAlignment(node: TipTapNode): DocxAlignment | undefined {
  switch (normalizeTextAlign(node.attrs?.textAlign)) {
    case 'center':
      return AlignmentType.CENTER;
    case 'right':
      return AlignmentType.RIGHT;
    case 'justify':
      return AlignmentType.JUSTIFIED;
    case 'left':
      return AlignmentType.LEFT;
    default:
      return undefined;
  }
}

/** Word line spacing, written in 240ths of a line. */
export function docxLineSpacingAttr(node: TipTapNode): { line: number; lineRule: DocxLineRule } | undefined {
  const lineHeight = normalizeLineHeight(node.attrs?.lineHeight);
  if (!lineHeight) return undefined;
  return { line: docxLineSpacing(lineHeight), lineRule: LineRuleType.AUTO };
}

/** Word paragraph before/after spacing in twips (1pt = 20 twips). */
export function docxParagraphSpacingAttr(node: TipTapNode): { before?: number; after?: number } {
  const before = typeof node.attrs?.spaceBefore === 'number' ? Math.round(node.attrs.spaceBefore * 20) : undefined;
  const after = typeof node.attrs?.spaceAfter === 'number' ? Math.round(node.attrs.spaceAfter * 20) : undefined;
  return {
    ...(before !== undefined && before >= 0 ? { before } : {}),
    ...(after !== undefined && after >= 0 ? { after } : {}),
  };
}

/** Word paragraph first-line / hanging indent in twips from millimetres. */
export function docxParagraphIndentAttr(
  node: TipTapNode,
): { firstLine?: number; hanging?: number; left?: number } | undefined {
  const first = typeof node.attrs?.firstLineIndent === 'number' ? node.attrs.firstLineIndent : null;
  const hanging = typeof node.attrs?.hangingIndent === 'number' ? node.attrs.hangingIndent : null;
  if (hanging !== null && hanging > 0) {
    const tw = mmToTwips(hanging);
    return { left: tw, hanging: tw };
  }
  if (first !== null && first !== 0) {
    return first > 0 ? { firstLine: mmToTwips(first) } : { hanging: mmToTwips(-first) };
  }
  return undefined;
}

/**
 * The numbers the references carry, per kind. The body runs name their
 * references through it: a footnote reference becomes a real
 * `FootnoteReferenceRun`, an endnote reference rides as the text marker the
 * XML pass after the packaging turns into `w:endnoteReference`.
 */
export interface DocxNoteContext {
  footnoteNumber: Map<string, number>;
  endnoteNumber: Map<string, number>;
}

/** The ids of the comment marks a node carries, as the file numbers them. */
export function buildTextRuns(
  nodes?: TipTapNode[],
  notes?: DocxNoteContext,
  comments?: DocxCommentContext,
): Array<
  TextRun | ExternalHyperlink | InsertedTextRun | DeletedTextRun | CommentRangeStart | CommentRangeEnd | CommentReference
> {
  if (!nodes || nodes.length === 0) return [new TextRun('')];
  const runs: Array<
    TextRun | ExternalHyperlink | InsertedTextRun | DeletedTextRun | CommentRangeStart | CommentRangeEnd | CommentReference
  > = [];

  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]!;
    if (node.type === 'text') {
      const marks = node.marks;
      const isCode = hasMark(marks, 'code');
      const linkMark = marks?.find((m) => m.type === 'link');
      const safeHref = linkMark ? sanitizeHtmlUrl(String(linkMark.attrs?.href ?? '')) : '';
      const style = readTextStyle(marks);
      const runOptions: IRunOptions = {
        text: node.text ?? '',
        // A style decides the weight and the slant of a run that carries
        // neither: writing `false` would override the style of the paragraph.
        bold: hasMark(marks, 'bold') || undefined,
        italics: hasMark(marks, 'italic') || undefined,
        strike: hasMark(marks, 'strike') || undefined,
        subScript: hasMark(marks, 'subscript') || undefined,
        superScript: hasMark(marks, 'superscript') || undefined,
        underline:
          hasMark(marks, 'underline') || safeHref ? { type: UnderlineType.SINGLE } : undefined,
        color: style.color
          ? docxColorValue(style.color)
          : safeHref
            ? '1F5E4B'
            : undefined,
        font: style.fontFamily ?? (isCode ? 'Consolas' : undefined),
        size: style.fontSize ? docxFontSizeHalfPoints(style.fontSize) : undefined,
        shading: style.backgroundColor
          ? { fill: docxColorValue(style.backgroundColor) }
          : undefined,
      };
      const run = new TextRun(runOptions);

      // A tracked change becomes a run of its own: Word keeps the author and
      // the date of the change with it.
      const change = readChangeMark(marks);
      const changedRun = change
        ? change.kind === 'insertion'
          ? new InsertedTextRun({
              ...runOptions,
              id: changeIdToNumber(change.changeId),
              author: change.author,
              date: change.date,
            })
          : new DeletedTextRun({
              ...runOptions,
              id: changeIdToNumber(change.changeId),
              author: change.author,
              date: change.date,
            })
        : null;

      // The first run a comment marks opens its range, the last one closes
      // it; the anchors the walk precomputed name the runs, so a comment
      // opens once and closes once even when its range spans paragraphs.
      const core: typeof runs = [];
      for (const id of comments?.opensByNode.get(node) ?? []) {
        core.push(new CommentRangeStart(id));
      }
      if (changedRun) {
        core.push(changedRun);
      } else if (safeHref) {
        core.push(
          new ExternalHyperlink({
            link: safeHref,
            children: [run],
          }),
        );
      } else {
        core.push(run);
      }
      for (const id of comments?.closesByNode.get(node) ?? []) {
        core.push(new CommentRangeEnd(id), new CommentReference(id));
      }
      runs.push(...core);
    } else if (node.type === 'hardBreak') {
      // A break carries a change the way a text does, so Word shows the
      // deletion of a break as the tracked change it is.
      const change = readChangeMark(node.marks);
      const breakOptions: IRunOptions = { break: 1 };
      runs.push(
        change?.kind === 'insertion'
          ? new InsertedTextRun({
              ...breakOptions,
              id: changeIdToNumber(change.changeId),
              author: change.author,
              date: change.date,
            })
          : change?.kind === 'deletion'
            ? new DeletedTextRun({
                ...breakOptions,
                id: changeIdToNumber(change.changeId),
                author: change.author,
                date: change.date,
              })
            : new TextRun(breakOptions),
      );
    } else if (node.type === 'citation') {
      const key = String(node.attrs?.citationKey ?? node.attrs?.label ?? 'ref');
      runs.push(
        new TextRun({
          text: formatInlineCitationText(key),
          bold: true,
          color: '1F5E4B',
        }),
      );
    } else if (node.type === 'footnoteReference') {
      const id = String(node.attrs?.footnoteId ?? '');
      const fn = notes?.footnoteNumber.get(id);
      if (fn !== undefined) {
        runs.push(new FootnoteReferenceRun(fn));
      } else {
        const en = notes?.endnoteNumber.get(id);
        if (en !== undefined) {
          runs.push(new TextRun({ text: `[[OW-EN:${en}]]` }));
        }
      }
    } else if (Array.isArray(node.content)) {
      runs.push(...buildTextRuns(node.content, notes, comments));
    }
  }

  return runs.length > 0 ? runs : [new TextRun('')];
}

/**
 * The list items of a node as Word paragraphs.
 *
 * `instance` tells Word which list of the ordered reference the items belong
 * to: the items of one list share it, and the next list gets the next one.
 */
export function convertListToParagraphs(
  node: TipTapNode,
  ordered: boolean,
  task: boolean,
  level = 0,
  instance = 0,
  notes?: DocxNoteContext,
  comments?: DocxCommentContext,
): Paragraph[] {
  const out: Paragraph[] = [];
  const items = node.content ?? [];

  items.forEach((item) => {
    const checked = Boolean(item.attrs?.checked);
    const children = item.content ?? [];

    children.forEach((child) => {
      if (child.type === 'paragraph') {
        const runs = buildTextRuns(child.content, notes, comments);
        const alignment = docxAlignment(child);
        const lineSpacing = docxLineSpacingAttr(child);
        if (task) {
          // The checkbox is the marker of the list item, so the text of the
          // item carries only the words of the writer.
          out.push(
            new Paragraph({
              children: runs,
              alignment,
              numbering: {
                reference: checked ? TASK_DONE_NUMBERING : TASK_OPEN_NUMBERING,
                level: Math.min(WORD_LIST_LEVELS - 1, level),
              },
              spacing: { after: 80, ...lineSpacing },
            }),
          );
        } else if (ordered) {
          out.push(
            new Paragraph({
              children: runs,
              alignment,
              numbering: {
                reference: ORDERED_NUMBERING,
                level: Math.min(WORD_LIST_LEVELS - 1, level),
                instance,
              },
              spacing: { after: 80, ...lineSpacing },
            }),
          );
        } else {
          out.push(
            new Paragraph({
              children: runs,
              alignment,
              numbering: {
                reference: BULLET_NUMBERING,
                level: Math.min(WORD_LIST_LEVELS - 1, level),
              },
              spacing: { after: 80, ...lineSpacing },
            }),
          );
        }
      } else if (child.type === 'bulletList') {
        out.push(...convertListToParagraphs(child, false, false, level + 1, instance, notes, comments));
      } else if (child.type === 'orderedList') {
        out.push(...convertListToParagraphs(child, true, false, level + 1, instance, notes, comments));
      } else if (child.type === 'taskList') {
        out.push(...convertListToParagraphs(child, false, true, level + 1, instance, notes, comments));
      } else if (child.type === 'pageBreak') {
        out.push(pageBreakParagraph());
      }
    });
  });

  return out;
}

export const TWIPS_PER_MM = 1440 / 25.4;

export function mmToTwips(mm: number): number {
  return Math.round(mm * TWIPS_PER_MM);
}
