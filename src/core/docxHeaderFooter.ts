/**
 * The running head and foot of a Word document, and the bands of the pages
 * that carry their own — the first page and the even pages.
 *
 * Word keeps them in their own part of the file, referenced from the section
 * properties. The left half of a band is followed by a tab, so the right half
 * lands on the tab stop at the right margin; the page number and the page
 * count become real fields, so the exported file shows the page it is on, and
 * the author becomes the author field, which shows the author the document
 * names.
 */
import {
  DeletedTextRun,
  Footer,
  Header,
  InsertedTextRun,
  PageNumber,
  Paragraph,
  Tab,
  TabStopType,
  TextRun,
} from 'docx';
import type { HeaderFooterConfig, PageSetup } from '../types/document';
import { watermarkParagraph } from './docxPageLayout';
import {
  findHeaderFooterTokens,
  headerFooterTokenText,
  resolveHeaderFooterSegments,
  type HeaderFooterContext,
  type HeaderFooterSegment,
} from './headerFooterTemplate';
import { bandChunks, type BandChunk } from './bandChunks';
import { changeIdToNumber } from './trackChanges';
import { bandsOfVariant } from './pageSetup';
import { authorField } from './docxAuthorField';

/** Typography of the running head and foot. */
const HEADER_FOOTER_RUN = { size: 18, color: '6B655E' } as const;

/** Build the runs of one band half. */
function buildRuns(parts: HeaderFooterSegment[]): TextRun[] {
  const runs: TextRun[] = [];

  for (const part of parts) {
    if (part.kind === 'text') {
      if (part.text) runs.push(new TextRun({ text: part.text, ...HEADER_FOOTER_RUN }));
    } else if (part.kind === 'page') {
      runs.push(new TextRun({ children: [PageNumber.CURRENT], ...HEADER_FOOTER_RUN }));
    } else if (part.kind === 'total') {
      runs.push(new TextRun({ children: [PageNumber.TOTAL_PAGES], ...HEADER_FOOTER_RUN }));
    } else {
      runs.push(new TextRun({ children: authorField(part.name, false), ...HEADER_FOOTER_RUN }));
    }
  }

  return runs;
}

/**
 * Build the paragraph of a running head or foot.
 *
 * Returns null when the band carries no content at all, so the export does
 * not write an empty header part.
 */
export function buildHeaderFooterParagraph(
  segments: { left: HeaderFooterSegment[]; right: HeaderFooterSegment[] },
  textWidthTwips: number,
): Paragraph | null {
  const runs = buildRuns(segments.left);

  if (segments.right.length > 0) {
    runs.push(new TextRun({ children: [new Tab()], ...HEADER_FOOTER_RUN }));
    runs.push(...buildRuns(segments.right));
  }

  if (runs.length === 0) return null;

  return new Paragraph({
    tabStops: [{ type: TabStopType.RIGHT, position: textWidthTwips }],
    children: runs,
  });
}

/** The band parts of a Word section, named by the kind of page that shows them. */
export interface WordBandParts {
  headers: { default?: Header; first?: Header; even?: Header };
  footers: { default?: Footer; first?: Footer; even?: Footer };
  /** Word shows the parts of the first page only when the section has a title page. */
  titlePage: boolean;
}

/**
 * Build the band parts of a section from the page setup.
 *
 * A page with bands of its own gets a part for every band it names, an empty
 * one when the band is switched off: a part that is missing would make Word
 * show the running band on that page instead.
 */
export function buildBandParts(
  setup: PageSetup,
  ctx: HeaderFooterContext,
  textWidthTwips: number,
): WordBandParts {
  const paragraphOf = (config: HeaderFooterConfig): Paragraph | null =>
    buildBandParagraph(config, ctx, textWidthTwips);
  const ownParagraph = (variant: 'first' | 'even', band: 'header' | 'footer'): Paragraph | null => {
    if (!(variant === 'first' ? setup.firstPage : setup.evenPage)) return null;
    const paragraph = paragraphOf(bandsOfVariant(setup, variant)[band] ?? setup[band]);
    return paragraph ?? new Paragraph({ children: [] });
  };

  const runningHeader = paragraphOf(setup.header);
  const runningFooter = paragraphOf(setup.footer);
  const firstHeader = ownParagraph('first', 'header');
  const firstFooter = ownParagraph('first', 'footer');
  const evenHeader = ownParagraph('even', 'header');
  const evenFooter = ownParagraph('even', 'footer');
  const watermarkOf = () => (setup.watermark ? watermarkParagraph(setup.watermark) : null);
  const defaultHeaderChildren = [runningHeader, watermarkOf()].filter((p): p is Paragraph => Boolean(p));
  const titlePage = Boolean(firstHeader || firstFooter);
  const firstWatermark = titlePage ? watermarkOf() : null;
  const firstHeaderChildren = [firstHeader, firstWatermark].filter((p): p is Paragraph => Boolean(p));
  const evenWatermark = setup.evenPage ? watermarkOf() : null;
  const evenHeaderChildren = [evenHeader, evenWatermark].filter((p): p is Paragraph => Boolean(p));

  return {
    headers: {
      ...(defaultHeaderChildren.length > 0 ? { default: new Header({ children: defaultHeaderChildren }) } : {}),
      ...(firstHeaderChildren.length > 0 ? { first: new Header({ children: firstHeaderChildren }) } : {}),
      ...(evenHeaderChildren.length > 0 ? { even: new Header({ children: evenHeaderChildren }) } : {}),
    },
    footers: {
      ...(runningFooter ? { default: new Footer({ children: [runningFooter] }) } : {}),
      ...(firstFooter ? { first: new Footer({ children: [firstFooter] }) } : {}),
      ...(evenFooter ? { even: new Footer({ children: [evenFooter] }) } : {}),
    },
    titlePage: Boolean(firstHeader || firstFooter),
  };
}

/**
 * The parts of one chunk of a band half: the literal text and the live parts,
 * resolved like every format writer resolves the fixed tokens.
 */
type MarkedSegment = { kind: 'text' | 'page' | 'total' | 'author'; text?: string };

function splitRawSegments(text: string, ctx: HeaderFooterContext): MarkedSegment[] {
  const segments: MarkedSegment[] = [];
  let lastIndex = 0;

  for (const { start, end, token } of findHeaderFooterTokens(text)) {
    if (start > lastIndex) segments.push({ kind: 'text', text: text.slice(lastIndex, start) });
    if (token === 'page') segments.push({ kind: 'page' });
    else if (token === 'total') segments.push({ kind: 'total' });
    else if (token === 'author') {
      segments.push({ kind: 'author', text: headerFooterTokenText(token, ctx) });
    } else segments.push({ kind: 'text', text: headerFooterTokenText(token, ctx) });
    lastIndex = end;
  }

  if (lastIndex < text.length) segments.push({ kind: 'text', text: text.slice(lastIndex) });
  return segments;
}

/**
 * The runs of one half of a band: a chunk a change covers becomes a tracked
 * run of Word, carrying the author and the date of the change, the rest stays
 * an ordinary run. A live part inside a change stays a field.
 */
function markedRuns(
  chunks: BandChunk[],
  ctx: HeaderFooterContext,
): Array<TextRun | InsertedTextRun | DeletedTextRun> {
  const runs: Array<TextRun | InsertedTextRun | DeletedTextRun> = [];

  for (const chunk of chunks) {
    const deleted = chunk.kind === 'deletion';
    for (const segment of splitRawSegments(chunk.text, ctx)) {
      const children =
        segment.kind === 'page'
          ? [PageNumber.CURRENT]
          : segment.kind === 'total'
            ? [PageNumber.TOTAL_PAGES]
            : segment.kind === 'author'
              ? authorField(segment.text ?? '', deleted)
              : undefined;

      if (chunk.kind === 'plain') {
        runs.push(
          children
            ? new TextRun({ children, ...HEADER_FOOTER_RUN })
            : new TextRun({ text: segment.text ?? '', ...HEADER_FOOTER_RUN }),
        );
        continue;
      }

      const record = chunk.revision!;
      const tracked = {
        id: changeIdToNumber(record.changeId),
        author: record.author,
        date: record.date,
        ...HEADER_FOOTER_RUN,
      };
      if (chunk.kind === 'insertion') {
        runs.push(
          children
            ? new InsertedTextRun({ ...tracked, children })
            : new InsertedTextRun({ ...tracked, text: segment.text ?? '' }),
        );
      } else {
        runs.push(
          children
            ? new DeletedTextRun({ ...tracked, children })
            : new DeletedTextRun({ ...tracked, text: segment.text ?? '' }),
        );
      }
    }
  }

  return runs;
}

/**
 * The paragraph of a band that carries tracked changes: the halves are chunked
 * by their records instead of resolved, so the export keeps every change
 * marked the way the band shows it.
 */
export function buildBandParagraph(
  config: HeaderFooterConfig,
  ctx: HeaderFooterContext,
  textWidthTwips: number,
): Paragraph | null {
  if (!config.enabled) return null;
  const tracked = Boolean(config.revisions?.left || config.revisions?.right);
  const leftRuns = tracked
    ? markedRuns(bandChunks(config.left, config.revisions?.left), ctx)
    : buildRuns(resolveHeaderFooterSegments(config, ctx)?.left ?? []);
  const rightRuns = tracked
    ? markedRuns(bandChunks(config.right, config.revisions?.right), ctx)
    : buildRuns(resolveHeaderFooterSegments(config, ctx)?.right ?? []);
  const runs: Array<TextRun | InsertedTextRun | DeletedTextRun> = [...leftRuns];
  if (rightRuns.length > 0) {
    runs.push(new TextRun({ children: [new Tab()], ...HEADER_FOOTER_RUN }));
    runs.push(...rightRuns);
  }
  if (runs.length === 0) return null;
  return new Paragraph({
    tabStops: [{ type: TabStopType.RIGHT, position: textWidthTwips }],
    children: runs,
  });
}
