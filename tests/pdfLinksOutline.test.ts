/**
 * What an exported PDF carries beside its pages: a link annotation over every
 * hyperlink, and an outline that mirrors the headings of the document.
 */
import { describe, expect, it } from 'vitest';
import { exportPdfBytes } from '../src/core/pdf/exportPdf';
import { layoutBlocks } from '../src/core/pdf/layout';
import { outlineEntries } from '../src/core/pdf/outlines';
import { paginate, type PdfPageGeometry } from '../src/core/pdf/pagination';
import type { DocumentComment, PageSetup, TipTapNode } from '../src/types/document';

const text = (value: string): TipTapNode => ({ type: 'text', text: value });
const link = (value: string, href: string): TipTapNode => ({
  type: 'text',
  text: value,
  marks: [{ type: 'link', attrs: { href } }],
});
const paragraph = (...content: TipTapNode[]): TipTapNode => ({ type: 'paragraph', content });
const heading = (level: number, value: string): TipTapNode => ({
  type: 'heading',
  attrs: { level },
  content: [text(value)],
});

/** A4 with 20 mm on every side and a head and a foot on every page. */
const SETUP: PageSetup = {
  pageSize: 'A4',
  orientation: 'portrait',
  marginsMm: { top: 20, right: 20, bottom: 20, left: 20 },
  header: { enabled: true, left: 'Kopf links', right: '' },
  footer: { enabled: true, left: '', right: 'Fuss rechts' },
};
const PAGE_HEIGHT = 841.89;
const MARGIN = (20 * 72) / 25.4;
/** The height of the running head. */
const HEAD = 18;
/** The room a heading of the first level keeps above it. */
const HEADING_SPACE = 14;
/** The font size of the text, for the room a link rectangle keeps around its text. */
const TEXT_SIZE = 11;

/** The file of a document, decoded so that every byte is one character. */
function exportDoc(
  content: TipTapNode[],
  title = 'Bericht',
  comments: DocumentComment[] = [],
): Promise<string> {
  return exportPdfBytes(title, { type: 'doc', content }, comments, SETUP).then((bytes) =>
    new TextDecoder('latin1').decode(bytes),
  );
}

interface Annotation {
  rect: number[];
  uri: string;
}

/** The link annotations of a file, in the order of its pages. */
function annotations(pdf: string): Annotation[] {
  const pattern = /\/Subtype \/Link \/Rect \[([^\]]+)\] \/Border \[0 0 0\] \/A << \/S \/URI \/URI \((.*?)\) >> >>/g;
  return [...pdf.matchAll(pattern)].map((match) => ({
    rect: match[1].split(' ').map(Number),
    uri: match[2],
  }));
}

interface OutlineItemFound {
  number: number;
  title: string;
  parent: number;
  /** The other entries of the item, as the file writes them. */
  entries: string;
}

/** The outline items in the order the file writes them. */
function outlineItems(pdf: string): OutlineItemFound[] {
  const pattern = /(\d+) 0 obj\n<< \/Title (\(.*\)|<[^>]*>) \/Parent (\d+) 0 R (.*) >>endobj/g;
  return [...pdf.matchAll(pattern)].map((match) => ({
    number: Number(match[1]),
    title: match[2],
    parent: Number(match[3]),
    entries: match[4],
  }));
}

/** The objects of the pages, in the order the document reads them. */
function pageNumbers(pdf: string): number[] {
  return [...pdf.matchAll(/(\d+) 0 obj\n<< \/Type \/Page \/Parent/g)].map((match) => Number(match[1]));
}

/** A number the way the file writes it. */
const written = (value: number): string => (Math.round(value * 100) / 100).toString();

describe('the links of an exported PDF', () => {
  it('turns a hyperlink into an annotation over the text it is drawn on', async () => {
    const pdf = await exportDoc([
      paragraph(text('Vor '), link('einem Link', 'https://example.com/page'), text(' nach')),
    ]);

    const found = annotations(pdf);
    expect(found).toHaveLength(1);
    expect(found[0].uri).toBe('https://example.com/page');

    const drawn = /1 0 0 1 ([\d.-]+) ([\d.-]+) Tm \(einem Link\) Tj/.exec(pdf);
    if (!drawn) throw new Error('the link is not drawn');
    const [left, baseline] = [Number(drawn[1]), Number(drawn[2])];
    expect(found[0].rect[0]).toBeCloseTo(left, 1);
    expect(found[0].rect[3]).toBeCloseTo(baseline + TEXT_SIZE * 0.8, 1);
    expect(found[0].rect[1]).toBeCloseTo(baseline - TEXT_SIZE * 0.22, 1);
    expect(found[0].rect[2]).toBeGreaterThan(found[0].rect[0]);
  });

  it('writes one annotation per line when a link breaks across lines', async () => {
    const words = Array.from({ length: 40 }, (_, index) => `Wort${index + 1}`).join(' ');
    const pdf = await exportDoc([paragraph(link(words, 'https://example.com/long'))]);

    const found = annotations(pdf);
    expect(found.length).toBeGreaterThan(1);
    const tops = found.map((annotation) => annotation.rect[3]);
    expect(new Set(tops).size).toBe(tops.length);
    found.forEach((annotation) => {
      expect(annotation.rect[0]).toBeGreaterThanOrEqual(56.69);
      expect(annotation.rect[2]).toBeLessThanOrEqual(538.59);
    });
  });

  it('keeps the links the link panel allows and drops the others', async () => {
    const pdf = await exportDoc([
      paragraph(
        link('Seite', 'https://example.com/page'),
        text(', '),
        link('Mail', 'mailto:buero@example.com'),
        text(', '),
        link('Skript', 'javascript:alert(1)'),
        text(', '),
        link('Sprung', '#kapitel-zwei'),
        text('.'),
      ),
    ]);

    expect(annotations(pdf).map((annotation) => annotation.uri)).toEqual([
      'https://example.com/page',
      'mailto:buero@example.com',
    ]);
    expect(pdf).not.toContain('javascript:');
    expect(pdf).not.toContain('#kapitel-zwei');
  });

  it('encodes what a URI action cannot carry and escapes what a string cannot', async () => {
    const pdf = await exportDoc([paragraph(link('Adresse', 'https://example.com/ein Pfad für (zwei)'))]);

    expect(annotations(pdf)[0].uri).toBe('https://example.com/ein%20Pfad%20f%c3%bcr%20\\(zwei\\)');
  });
});

describe('the outline of an exported PDF', () => {
  it('mirrors the order and the nesting of the headings up to the third level', async () => {
    const pdf = await exportDoc([
      heading(1, 'Erster Teil'),
      heading(2, 'Erster Abschnitt'),
      heading(3, 'Ein Punkt'),
      heading(2, 'Zweiter Abschnitt'),
      heading(1, 'Zweiter Teil (Fortsetzung)'),
      heading(2, 'Grüße'),
      heading(4, 'Kein Lesezeichen'),
    ]);

    expect(pdf).toMatch(/\/Type \/Catalog \/Pages \d+ 0 R \/Outlines \d+ 0 R >>/);

    const items = outlineItems(pdf);
    expect(items.map((item) => item.title)).toEqual([
      '(Erster Teil)',
      '(Erster Abschnitt)',
      '(Ein Punkt)',
      '(Zweiter Abschnitt)',
      '(Zweiter Teil \\(Fortsetzung\\))',
      '<FEFF0047007200fc00df0065>',
    ]);
    const [first, second, third, fourth, fifth, sixth] = items;
    const root = Number(/\/Outlines (\d+) 0 R >>/.exec(pdf)?.[1]);

    expect([first.parent, fifth.parent]).toEqual([root, root]);
    expect([second.parent, third.parent, fourth.parent, sixth.parent]).toEqual([
      first.number,
      second.number,
      first.number,
      fifth.number,
    ]);

    expect(pdf).toContain(
      `<< /Type /Outlines /First ${first.number} 0 R /Last ${fifth.number} 0 R /Count 6 >>`,
    );
    expect(first.entries).toContain(`/Next ${fifth.number} 0 R`);
    expect(first.entries).toContain(`/First ${second.number} 0 R /Last ${fourth.number} 0 R /Count 3`);
    expect(second.entries).toContain(`/First ${third.number} 0 R /Last ${third.number} 0 R /Count 1`);
    expect(fifth.entries).toContain(`/Prev ${first.number} 0 R`);
    expect(fifth.entries).toContain(`/First ${sixth.number} 0 R /Last ${sixth.number} 0 R /Count 1`);
    expect(sixth.entries).not.toContain('/Next');
    expect(sixth.entries).not.toContain('/First');
  });

  it('points an entry at the page its heading lies on', async () => {
    const pdf = await exportDoc([
      heading(1, 'Erster Teil'),
      { type: 'pageBreak' },
      heading(1, 'Zweiter Teil'),
    ]);

    const pages = pageNumbers(pdf);
    expect(pages).toHaveLength(2);
    const [first, second] = outlineItems(pdf);
    const top = written(PAGE_HEIGHT - MARGIN - HEAD - HEADING_SPACE);
    expect(first.entries).toContain(`/Dest [${pages[0]} 0 R /XYZ ${written(MARGIN)} ${top} null]`);
    expect(second.entries).toContain(`/Dest [${pages[1]} 0 R /XYZ `);
  });

  it('enters a heading that is split over two pages on the page it starts', () => {
    const title = 'Ein Titel, der über mehrere Zeilen läuft und deshalb geteilt wird';
    const block = layoutBlocks({ type: 'doc', content: [heading(1, title)] }, 140, new Map())[0];
    // A page holds the heading with one line of it.
    const geometry: PdfPageGeometry = {
      width: 200,
      height: 400,
      marginTop: 20,
      marginRight: 20,
      marginBottom: 20,
      marginLeft: 20,
      contentWidth: 140,
      contentHeight: 60,
      headerHeight: 0,
      footerHeight: 0,
    };
    const pages = paginate([block], geometry);

    expect(pages.length).toBeGreaterThan(1);
    const entries = outlineEntries(pages, geometry);
    expect(entries.map((entry) => entry.page)).toEqual([0]);
    expect(entries[0].title).toBe(title);
  });

  it('leaves the outline out of a document without a heading', async () => {
    const pdf = await exportDoc([paragraph(text('Keine Überschrift'))]);

    expect(pdf).not.toContain('/Outlines');
    expect(pdf).not.toContain('/Type /Outlines');
  });

  it('keeps the appendix of the margin notes out of the outline', async () => {
    const pdf = await exportDoc([heading(1, 'Bericht')], 'Bericht', [
      {
        id: 'c1',
        author: 'Ralle',
        text: 'Zahl prüfen.',
        quote: 'Bericht',
        createdAt: '2026-01-01T00:00:00.000Z',
        resolved: false,
      },
    ]);

    expect(pdf).toContain('(Margin Notes) Tj');
    expect(outlineItems(pdf).map((item) => item.title)).toEqual(['(Bericht)']);
  });
});
