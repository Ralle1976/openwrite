import React from 'react';
import { bandCaretFromText, bandVariantOf, type BandTarget } from '../core/headerFooterEditing';
import { bandChunks } from '../core/bandChunks';
import { formatHeaderFooterText } from '../core/headerFooterTemplate';
import { useI18n } from '../i18n/context';
import { useBandName } from '../hooks/useBandName';
import { BandField } from './BandField';
import type { HeaderFooterContext } from '../core/headerFooterTemplate';
import type { BandVariant, HeaderFooterConfig } from '../types/document';
import type { BandSlot } from '../hooks/useBandEditing';

interface HeaderFooterBandProps {
  band: BandTarget['band'];
  /** The page the band sits on; left out in Write mode where the sheet shows page 1. */
  page?: number;
  /** True when the band belongs to the first page instead of running through the document. */
  firstPage?: boolean;
  /** True when the band belongs to an even page of a document printed on both sides. */
  evenPage?: boolean;
  config: HeaderFooterConfig;
  /**
   * The band's template while a merge record stands projected in `config`: at
   * rest the projection shows, the open fields edit the template.
   */
  template?: HeaderFooterConfig;
  /** The resolved halves this band shows when it is at rest. */
  resolved: { left: string; right: string } | null;
  /** The context the band's page is rendered with, for click-to-caret mapping. */
  context: HeaderFooterContext;
  /** Present when the band may open; the print-only stack leaves it out. */
  slot?: BandSlot | null;
  /** Only the first page's bands sit in the tab order; the rest stay clickable. */
  tabIndex?: number;
}

const SIDES: readonly BandTarget['side'][] = ['left', 'right'];

export const HeaderFooterBand: React.FC<HeaderFooterBandProps> = ({
  band,
  page,
  firstPage = false,
  evenPage = false,
  config,
  template,
  resolved,
  context,
  slot,
  tabIndex = 0,
}) => {
  const { t, tWith } = useI18n();
  // The variant decides which band of the page setup this one edits — and
  // which pages its name names. It is read before the early return, so the
  // hook count stays the same when a band is switched on while it shows.
  const variant: BandVariant = bandVariantOf({ firstPage, evenPage });
  const bandName = useBandName()(band, variant);
  if (!resolved) return null;
  // What the open fields edit and what a click maps onto: the template.
  const edited = template ?? config;

  const bandClass = band === 'header' ? 'ow-page-header ow-live-header' : 'ow-page-footer ow-live-footer';

  // A half with open changes shows its template with every change marked:
  // insertions underlined, deletions struck through. The halves without
  // records keep the accepted text they show.
  const atRest = (side: 'left' | 'right') => {
    const revisions = config.revisions?.[side];
    if (!revisions?.length) return resolved[side] || t('band.emptyValue');
    return bandChunks(config[side], revisions).map((chunk, index) => {
      const shown = formatHeaderFooterText(chunk.text, context);
      if (chunk.kind === 'plain') return <React.Fragment key={index}>{shown}</React.Fragment>;
      return (
        <span
          key={index}
          className={`ow-band-mark is-${chunk.kind}`}
          data-change-id={chunk.revision?.changeId}
        >
          {shown}
        </span>
      );
    });
  };

  // Without a slot the band is a plain running band, e.g. on a print-only
  // page: it shows the resolved halves and offers no editing.
  if (!slot) {
    return (
      <div className={`ow-band ${bandClass}`}>
        <span className="ow-band-half is-left">{resolved.left}</span>
        <span className="ow-band-half is-right">{resolved.right}</span>
      </div>
    );
  }

  const open =
    slot.openBand?.band === band &&
    slot.openBand?.page === page &&
    bandVariantOf(slot.openBand) === variant;
  const target = open ? slot.openBand : null;

  return (
    <div
      className={`ow-band ${bandClass}${open ? ' is-open' : ''}`}
      data-band={band}
      data-band-page={page ?? 1}
    >
      {open
        ? SIDES.map((side) => (
            <BandField
              key={side}
              band={band}
              side={side}
              value={edited[side]}
              target={target}
              variant={variant}
              slot={slot}
              bandName={bandName}
            />
          ))
        : SIDES.map((side) => (
            <span
              key={side}
              role="button"
              className={`ow-band-half is-${side}${resolved[side] ? '' : ' is-empty'}`}
              tabIndex={slot.openBand ? -1 : tabIndex}
              title={t('band.doubleClickHint')}
              aria-label={tWith('band.editAria', {
                band: bandName,
                side: tWith(side === 'left' ? 'band.sideLeft' : 'band.sideRight', {}),
              })}
              onPointerDown={(event) => {
                // The pointer's default action would focus the page body and
                // blur the field that opens in this handler; the band takes
                // the focus itself, so the first keystroke lands in the field.
                event.preventDefault();
                slot.openBandAt({
                  band,
                  side,
                  page,
                  firstPage,
                  evenPage,
                  caret: caretFromPointer(event.currentTarget, event.clientX, context, edited[side]),
                });
              }}
              onDoubleClick={(event) => {
                event.preventDefault();
                slot.openBandAt({
                  band,
                  side,
                  page,
                  firstPage,
                  evenPage,
                  caret: caretFromPointer(event.currentTarget, event.clientX, context, edited[side]),
                });
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                slot.openBandAt({ band, side, page, firstPage, evenPage });
              }}
            >
              {atRest(side)}
            </span>
          ))}
      {open && (
        <>
          {/* Print shows the finished band, never the fields. */}
          <span className="ow-band-print" aria-hidden="true">{resolved.left}</span>
          <span className="ow-band-print" aria-hidden="true">{resolved.right}</span>
        </>
      )}
    </div>
  );
};

/**
 * The caret a click into a half at rest opens the field with: the offset the
 * click hit in the shown text, mapped back onto the template. Without a hit
 * (Firefox, or a click on the padding) the caret goes to the end.
 */
function caretFromPointer(
  half: HTMLElement,
  clientX: number,
  context: HeaderFooterContext,
  template: string,
): number | undefined {
  const documentWithCaret = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  if (!documentWithCaret.caretRangeFromPoint) return undefined;
  const range = documentWithCaret.caretRangeFromPoint(clientX, half.getBoundingClientRect().top + half.getBoundingClientRect().height / 2);
  if (!range || !half.contains(range.startContainer) || range.startContainer.nodeType !== Node.TEXT_NODE) {
    return undefined;
  }
  return bandCaretFromText(template, range.startOffset, context);
}
