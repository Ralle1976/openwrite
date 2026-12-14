import React, { useEffect, useRef } from 'react';
import {
  bandDeletionRange,
  fitBandText,
  moveBandCaret,
  snapBandSelection,
  type BandTarget,
} from '../core/headerFooterEditing';
import { findHeaderFooterTokens } from '../core/headerFooterTemplate';
import { useI18n } from '../i18n/context';
import type { BandVariant } from '../types/document';
import type { BandSlot } from '../hooks/useBandEditing';

interface BandFieldProps {
  band: BandTarget['band'];
  side: BandTarget['side'];
  value: string;
  target: BandTarget | null;
  slot: BandSlot;
  bandName: string;
  variant: BandVariant;
}

/**
 * One half of an open band: an input that edits the half's template in place.
 *
 * The typing rules live in `headerFooterEditing`; this field only turns DOM
 * events into calls there, so the caret never sits inside a token and a token
 * is deleted, stepped over and inserted whole.
 */
export const BandField: React.FC<BandFieldProps> = ({
  band,
  side,
  value,
  target,
  slot,
  bandName,
  variant,
}) => {
  const { tWith } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const appliedNonce = useRef(0);

  // The clicked half takes the caret where the click landed; a half that is a
  // single token opens with that token selected, so typing replaces it.
  useEffect(() => {
    const element = inputRef.current;
    if (!element || target?.side !== side) return;
    element.focus();
    if (target.caret !== undefined) {
      element.setSelectionRange(target.caret, target.caret);
      return;
    }
    const tokens = findHeaderFooterTokens(element.value);
    const singleToken =
      tokens.length === 1 && tokens[0].start === 0 && tokens[0].end === element.value.length;
    if (singleToken) {
      element.setSelectionRange(tokens[0].start, tokens[0].end);
    }
  }, [side, target]);

  // Caret moves queued by token insertion or a whole-token deletion.
  useEffect(() => {
    const signal = slot.caretSignal;
    const element = inputRef.current;
    if (!element || !signal || signal.side !== side || signal.nonce === appliedNonce.current) {
      return;
    }
    appliedNonce.current = signal.nonce;
    element.setSelectionRange(signal.start, signal.end);
  }, [side, slot.caretSignal]);

  const replaceRange = (start: number, end: number, text: string, caret: number) => {
    slot.setHalfValue(
      band,
      side,
      value.slice(0, start) + text + value.slice(end),
      variant,
    );
    slot.queueCaret(side, caret, caret);
  };

  return (
    <input
      ref={(element) => {
        inputRef.current = element;
        slot.registerBandField(side, element);
      }}
      className="ow-band-field"
      type="text"
      value={value}
      aria-label={tWith('band.fieldAria', { band: bandName, side: side === 'left' ? tWith('band.sideLeft', {}) : tWith('band.sideRight', {}) })}
      onFocus={() => slot.markActiveField(side)}
      onChange={(event) => slot.setHalfValue(band, side, event.target.value, variant)}
      onKeyDown={(event) => {
        const element = event.currentTarget;
        if (event.key === 'Enter' || event.key === 'Escape') {
          // Escape belongs to the band; the find bar must not close with it.
          event.stopPropagation();
          event.preventDefault();
          slot.closeBand();
          return;
        }
        const start = element.selectionStart ?? value.length;
        const end = element.selectionEnd ?? value.length;
        if (event.key === 'Backspace' || event.key === 'Delete') {
          const direction = event.key === 'Backspace' ? -1 : 1;
          const unit = event.ctrlKey || event.altKey ? 'word' : 'character';
          const range = bandDeletionRange(value, { start, end }, unit, direction);
          if (!range) return;
          event.preventDefault();
          replaceRange(range.start, range.end, '', range.start);
          return;
        }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          if (start !== end) return;
          const direction = event.key === 'ArrowLeft' ? -1 : 1;
          const next = moveBandCaret(value, start, direction);
          if (next === start) {
            event.preventDefault();
          } else {
            const stepped = Math.max(0, Math.min(value.length, start + direction));
            if (next !== stepped) {
              event.preventDefault();
              element.setSelectionRange(next, next);
            }
          }
        }
      }}
      onSelect={(event) => {
        const element = event.currentTarget;
        const start = element.selectionStart ?? 0;
        const end = element.selectionEnd ?? 0;
        if (start === end) {
          const snapped = snapBandSelection(value, start, end);
          if (snapped.start !== start || snapped.end !== end) {
            element.setSelectionRange(snapped.start, snapped.end);
          }
          return;
        }
        const grown = snapBandSelection(value, start, end);
        if (grown.start !== start || grown.end !== end) {
          element.setSelectionRange(grown.start, grown.end);
        }
      }}
      onPaste={(event) => {
        event.preventDefault();
        const text = event.clipboardData.getData('text/plain');
        const start = event.currentTarget.selectionStart ?? value.length;
        const end = event.currentTarget.selectionEnd ?? value.length;
        const fitted = fitBandText(value, { start, end }, text);
        replaceRange(start, end, fitted.text, start + fitted.text.length);
      }}
      onDrop={(event) => {
        event.preventDefault();
        const text = event.dataTransfer.getData('text/plain');
        const start = event.currentTarget.selectionStart ?? value.length;
        const end = event.currentTarget.selectionEnd ?? value.length;
        const fitted = fitBandText(value, { start, end }, text);
        replaceRange(start, end, fitted.text, start + fitted.text.length);
      }}
    />
  );
};
