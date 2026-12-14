/**
 * The rules of reading a running header or a footer out of an imported file.
 *
 * Word and OpenDocument keep a band as one paragraph with a tab between the
 * text on the left and the text on the right. OpenWrite holds the two halves
 * apart, so an imported paragraph is split at its first tab and both halves go
 * through the band rules of `headerFooterTemplate.ts`.
 */
import { MAX_HEADER_FOOTER_LENGTH, toBandLine } from './headerFooterTemplate';
import { remapBandRevisions } from './bandRevisions';
import type { DocxBandPart } from './docxBandText';
import type {
  BandHalfRevisions,
  BandRevision,
  HeaderFooterConfig,
} from '../types/document';

/** The two halves of an imported band. */
export interface BandHalves {
  left: string;
  right: string;
}

/**
 * Split an imported band at its first tab.
 *
 * The first tab is the border between the halves. Every further tab becomes a
 * space: a band with three parts keeps its words apart instead of gluing them
 * together when the control character goes.
 */
export function splitBandHalves(text: string): BandHalves {
  const tab = text.indexOf('\t');
  const left = tab < 0 ? text : text.slice(0, tab);
  const right = tab < 0 ? '' : text.slice(tab + 1);
  return { left: left.replace(/\t/g, ' '), right: right.replace(/\t/g, ' ') };
}

/**
 * Cut one half of an imported band to the length a band may have.
 *
 * The cut never falls into a token: a half that ended in "{pag" would show
 * the broken token as text, so the cut goes back to the start of the token.
 */
export function cutImportedBand(raw: string): string {
  const line = toBandLine(raw);
  const characters = Array.from(line);
  if (characters.length <= MAX_HEADER_FOOTER_LENGTH) return line;

  let cut = MAX_HEADER_FOOTER_LENGTH;
  const open = line.lastIndexOf('{', cut - 1);
  if (open >= 0 && line.indexOf('}', open) > cut) cut = open;
  return characters.slice(0, cut).join('');
}

/**
 * The band token a field of an imported file becomes.
 *
 * Only the fields that mean the same thing in OpenWrite become a token. Every
 * other field brings its own text with it, so nothing of the file is lost.
 */
export function bandTokenForField(field: string): string | null {
  switch (field.trim().toUpperCase()) {
    case 'PAGE':
      return '{page}';
    case 'NUMPAGES':
    case 'SECTIONPAGES':
      return '{total}';
    case 'DATE':
      return '{date}';
    case 'TITLE':
      return '{title}';
    case 'AUTHOR':
      return '{author}';
    default:
      return null;
  }
}

/**
 * Build the band of an imported file.
 *
 * A band that carries no text is switched off: the file has no band, and the
 * default band of the editor would claim one that the file never had.
 */
export function importedBand(text: string | undefined): HeaderFooterConfig {
  if (text === undefined) return { enabled: false, left: '', right: '' };

  const { left, right } = splitBandHalves(text);
  const enabled = left.trim().length > 0 || right.trim().length > 0;

  return {
    enabled,
    left: enabled ? cutImportedBand(left) : '',
    right: enabled ? cutImportedBand(right) : '',
  };
}

/** The parts of an imported band, split at the tab between the halves. */
export interface BandHalvesParts {
  left: DocxBandPart[];
  right: DocxBandPart[];
}

/**
 * Split the parts of an imported band at its first tab.
 *
 * Like the text rules, the first tab is the border between the halves and
 * every further tab becomes a space. A part that sits inside a change keeps
 * its change across the border.
 */
export function splitBandParts(parts: DocxBandPart[]): BandHalvesParts {
  const left: DocxBandPart[] = [];
  const right: DocxBandPart[] = [];
  let seenTab = false;

  for (const part of parts) {
    if (seenTab) {
      right.push({ ...part, text: part.text.replace(/\t/g, ' ') });
      continue;
    }
    const tab = part.text.indexOf('\t');
    if (tab < 0) {
      left.push(part);
      continue;
    }
    seenTab = true;
    if (tab > 0) left.push({ ...part, text: part.text.slice(0, tab) });
    right.push({ ...part, text: part.text.slice(tab + 1).replace(/\t/g, ' ') });
  }

  return { left, right };
}

/**
 * The change ids of the parts of one band: parts of the same Word change carry
 * the same id, and a producer that reuses an id for another change is given a
 * fresh one, so two changes never resolve as one.
 */
function bandChangeIdOf(
  ids: Map<string, string>,
  identities: Map<string, string>,
  counter: { value: number },
  part: DocxBandPart,
): string {
  const wordId = part.wordId || `${part.kind}:${++counter.value}`;
  const identity = `${part.author}|${part.date}`;
  const known = ids.get(wordId);
  if (known === undefined) {
    ids.set(wordId, wordId);
    identities.set(wordId, identity);
    return wordId;
  }
  if (identities.get(wordId) === identity) return known;
  counter.value += 1;
  const fresh = `${wordId}-${counter.value}`;
  ids.set(wordId, fresh);
  identities.set(wordId, identity);
  return fresh;
}

/** The template and the records of one half, read from the parts of the file. */
function bandHalfOfParts(
  halfParts: DocxBandPart[],
  ids: Map<string, string>,
  identities: Map<string, string>,
  counter: { value: number },
): { template: string; revisions: BandRevision[] } {
  let template = '';
  const revisions: BandRevision[] = [];

  for (const part of halfParts) {
    if (part.kind === 'text') {
      template += part.text;
      continue;
    }
    const changeId = bandChangeIdOf(ids, identities, counter, part);
    const start = template.length;
    const end = start + part.text.length;
    template += part.text;
    // Parts of one change that touch are one record, like the engine keeps
    // one change one range wherever it can.
    const last = revisions[revisions.length - 1];
    if (last && last.changeId === changeId && last.end === start) {
      last.end = end;
      continue;
    }
    revisions.push({
      kind: part.kind,
      changeId,
      author: part.author ?? '',
      date: part.date ?? '',
      start,
      end,
    });
  }

  return { template, revisions };
}

/**
 * Build the band of an imported file out of the parts the reader marked.
 *
 * The halves go through the same rules as the text rules: the cut respects the
 * length limit and the records shift with the cut. A band the file does not
 * carry comes back as nothing, so the page keeps the band it runs with; a band
 * that carries no text is switched off, and a switched-off band keeps no
 * records.
 */
export function importedBandFromParts(parts: DocxBandPart[] | undefined): HeaderFooterConfig | undefined {
  if (parts === undefined) return undefined;
  const halves = splitBandParts(parts);
  const ids = new Map<string, string>();
  const identities = new Map<string, string>();
  const counter = { value: 0 };

  const left = bandHalfOfParts(halves.left, ids, identities, counter);
  const right = bandHalfOfParts(halves.right, ids, identities, counter);
  const leftTemplate = cutImportedBand(left.template);
  const rightTemplate = cutImportedBand(right.template);
  const leftRevisions = remapBandRevisions(left.template, left.revisions, leftTemplate);
  const rightRevisions = remapBandRevisions(right.template, right.revisions, rightTemplate);

  const enabled = leftTemplate.trim().length > 0 || rightTemplate.trim().length > 0;
  if (!enabled) return { enabled: false, left: '', right: '' };

  const revisions: BandHalfRevisions = {};
  if (leftRevisions.length > 0) revisions.left = leftRevisions;
  if (rightRevisions.length > 0) revisions.right = rightRevisions;
  const carriesRevisions = Boolean(revisions.left || revisions.right);

  return {
    enabled: true,
    left: leftTemplate,
    right: rightTemplate,
    ...(carriesRevisions ? { revisions } : {}),
  };
}
