/**
 * The tracked changes of the bands at the level of the page setup.
 *
 * The engine in bandRevisions works on one half; these rules take the page
 * setup, find the half a variant and a band name, and put the result back —
 * so an edit, the review, and the resolve buttons share one path.
 */
import { bandsOfVariant } from './pageSetup';
import { withBandValue, type HeaderFooterBand, type HeaderFooterSide } from './headerFooterEditing';
import { sanitizeBandTemplate } from './headerFooterTemplate';
import { applyBandEdit, remapBandRevisions } from './bandRevisions';
import type {
  BandHalfRevisions,
  BandRevision,
  BandVariant,
  HeaderFooterConfig,
  PageSetup,
} from '../types/document';

/** Who an edit of a band half is recorded under. */
export interface BandEditOptions {
  /** False when the edit goes in without a record: records shift with the text. */
  tracking: boolean;
  author: string;
  /** ISO timestamp the edit carries. */
  date: string;
  /** A fresh id for a change that starts here. */
  newChangeId: () => string;
}

/**
 * The records of one half of the named band, replaced or cleared.
 *
 * The half keeps the records of its other half: a deletion on the left does
 * not touch the records of the right.
 */
function writeBandRevisions(
  setup: PageSetup,
  band: HeaderFooterBand,
  side: HeaderFooterSide,
  variant: BandVariant,
  revisions: BandRevision[],
): PageSetup {
  const config = bandsOfVariant(setup, variant)[band];
  if (!config) return setup;
  const rest: BandHalfRevisions = { ...config.revisions };
  if (revisions.length > 0) rest[side] = revisions;
  else delete rest[side];
  const nextConfig: HeaderFooterConfig = { ...config };
  if (rest.left?.length || rest.right?.length) nextConfig.revisions = rest;
  else delete nextConfig.revisions;
  if (variant === 'running') return { ...setup, [band]: nextConfig };
  const key = variant === 'first' ? 'firstPage' : 'evenPage';
  return { ...setup, [key]: { ...setup[key], [band]: nextConfig } };
}

/**
 * Record an edit of one half of a band into the page setup.
 *
 * With the recording on, text taken out stays in the half as a deletion and
 * text put in becomes an insertion; with it off, the records shift with the
 * text. A half that would grow past its limit leaves the setup unchanged.
 */
export function withBandEdit(
  setup: PageSetup,
  band: HeaderFooterBand,
  side: HeaderFooterSide,
  value: string,
  variant: BandVariant,
  options: BandEditOptions,
): PageSetup {
  const current = bandsOfVariant(setup, variant)[band] ?? setup[band];
  const template = current[side];
  const records = current.revisions?.[side] ?? [];
  const clean = sanitizeBandTemplate(value);

  if (!options.tracking) {
    return writeBandRevisions(
      withBandValue(setup, band, side, clean, variant),
      band,
      side,
      variant,
      remapBandRevisions(template, records, clean),
    );
  }

  const result = applyBandEdit(template, records, clean, options);
  if (!result.applied) return setup;
  return writeBandRevisions(
    withBandValue(setup, band, side, result.template, variant),
    band,
    side,
    variant,
    result.revisions,
  );
}

/** One open change of a band, as the review lists it. */
export interface BandChange {
  changeId: string;
  kind: 'insertion' | 'deletion';
  author: string;
  /** ISO timestamp of the change. */
  date: string;
  band: HeaderFooterBand;
  side: HeaderFooterSide;
  variant: BandVariant;
  start: number;
  end: number;
  /** The text the change covers, as the half keeps it. */
  text: string;
}

/**
 * Every open change of every band, in the order the bands show them.
 *
 * The running bands always list their changes; a variant with bands of its own
 * lists only those, so a fallback band never lists its changes twice.
 */
export function collectBandChanges(setup: PageSetup): BandChange[] {
  const changes: BandChange[] = [];
  for (const variant of ['running', 'first', 'even'] as const) {
    const bands = bandsOfVariant(setup, variant);
    for (const band of ['header', 'footer'] as const) {
      const config = bands[band];
      if (!config) continue;
      for (const side of ['left', 'right'] as const) {
        for (const revision of config.revisions?.[side] ?? []) {
          changes.push({
            changeId: revision.changeId,
            kind: revision.kind,
            author: revision.author,
            date: revision.date,
            band,
            side,
            variant,
            start: revision.start,
            end: revision.end,
            text: config[side].slice(revision.start, revision.end),
          });
        }
      }
    }
  }
  return changes;
}

/**
 * The half with one change resolved: the record goes, and where the decision
 * takes the text with it, the range is cut out and the other records shift.
 */
function resolveHalf(
  template: string,
  revisions: BandRevision[],
  changeId: string,
  decision: 'accept' | 'reject',
): { template: string; revisions: BandRevision[] } | null {
  const matching = revisions.filter((record) => record.changeId === changeId);
  if (matching.length === 0) return null;
  let nextTemplate = template;
  let rest = revisions;
  // Resolved from the back, so the ranges of the records still to resolve stay
  // where they point while the text behind them is cut.
  for (const record of [...matching].sort((a, b) => b.start - a.start)) {
    rest = rest.filter((candidate) => candidate !== record);
    // A deletion that is accepted and an insertion that is rejected take their
    // text with them; the other two decisions keep the text as it is.
    const removesText = record.kind === 'deletion' ? decision === 'accept' : decision === 'reject';
    if (!removesText) continue;
    const cut = nextTemplate.slice(0, record.start) + nextTemplate.slice(record.end);
    rest = remapBandRevisions(nextTemplate, rest, cut);
    nextTemplate = cut;
  }
  return { template: nextTemplate, revisions: rest };
}

/**
 * The page setup with one change resolved, wherever in the bands it sits.
 *
 * The change is found by its id in every half of every variant; the halves
 * without it stay as they are.
 */
export function resolveBandChange(
  setup: PageSetup,
  changeId: string,
  decision: 'accept' | 'reject',
): PageSetup {
  let next = setup;
  for (const variant of ['running', 'first', 'even'] as const) {
    for (const band of ['header', 'footer'] as const) {
      const config = bandsOfVariant(next, variant)[band];
      if (!config) continue;
      for (const side of ['left', 'right'] as const) {
        const records = config.revisions?.[side] ?? [];
        if (!records.some((record) => record.changeId === changeId)) continue;
        const half = resolveHalf(config[side], records, changeId, decision);
        if (!half) continue;
        next = withBandValue(next, band, side, half.template, variant);
        next = writeBandRevisions(next, band, side, variant, half.revisions);
      }
    }
  }
  return next;
}

/**
 * The page setup with every open change resolved at once, in the same sense.
 *
 * The ids are collected first and resolved one by one, so a resolution that
 * shifts the text cannot strand the records of the ones still to come.
 */
export function resolveAllBandChanges(
  setup: PageSetup,
  decision: 'accept' | 'reject',
): PageSetup {
  let next = setup;
  for (const changeId of new Set(collectBandChanges(setup).map((change) => change.changeId))) {
    next = resolveBandChange(next, changeId, decision);
  }
  return next;
}
