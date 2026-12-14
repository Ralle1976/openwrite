import React, { useMemo, useRef, useState } from 'react';
import { MAX_MARGIN_MM, MIN_MARGIN_MM } from '../core/pageSetup';
import { useI18n } from '../i18n/context';

export interface HorizontalRulerProps {
  /** Total page width in millimeters (e.g. 210 for A4 portrait). */
  widthMm: number;
  /** Left margin in millimeters. */
  leftMarginMm: number;
  /** Right margin in millimeters. */
  rightMarginMm: number;
  /** Rendered pixel width to align 1:1 with the scaled paper sheet (0 = fluid 100%). */
  renderedWidthPx?: number;
  /** Double-clicking the ruler opens Page Setup, matching Word / LibreOffice Writer. */
  onOpenPageSetup?: () => void;
  /** Called when the writer drags or nudges the left/right margin handles. */
  onMarginsChange?: (leftMm: number, rightMm: number) => void;
}

const MIN_WRITABLE_MM = 60;

interface RulerTick {
  key: string;
  leftPct: number;
  kind: 'major' | 'half' | 'quarter';
  label?: string;
}

/**
 * Horizontal centimeter margin ruler positioned directly above the paper sheet.
 *
 * `0` aligns to the left text margin: ticks to the left sit inside the shaded
 * left margin zone, ticks across the white track measure the writable text
 * column in centimeters, and the right margin zone is shaded to the page edge.
 */
export const HorizontalRuler: React.FC<HorizontalRulerProps> = ({
  widthMm,
  leftMarginMm,
  rightMarginMm,
  renderedWidthPx = 0,
  onOpenPageSetup,
  onMarginsChange,
}) => {
  const { t, tWith } = useI18n();
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragTip, setDragTip] = useState<{ mm: number; pct: number } | null>(null);

  const clampLeft = (candidate: number, currentRight: number) =>
    Math.min(
      MAX_MARGIN_MM,
      Math.max(MIN_MARGIN_MM, Math.min(Math.floor(widthMm - currentRight - MIN_WRITABLE_MM), Math.round(candidate))),
    );

  const clampRight = (candidate: number, currentLeft: number) =>
    Math.min(
      MAX_MARGIN_MM,
      Math.max(MIN_MARGIN_MM, Math.min(Math.floor(widthMm - currentLeft - MIN_WRITABLE_MM), Math.round(candidate))),
    );

  const ticks = useMemo<RulerTick[]>(() => {
    if (widthMm <= 0) return [];
    const items: RulerTick[] = [];
    // Quarter-centimeter resolution (2.5 mm) keeps the DOM light (~84 ticks for A4)
    // while giving crisp, unmistakable ruler precision.
    const minStep = -Math.floor((leftMarginMm - 2.5) / 2.5);
    const maxStep = Math.floor((widthMm - leftMarginMm - 2.5) / 2.5);
    for (let step = minStep; step <= maxStep; step += 1) {
      const mm = leftMarginMm + step * 2.5;
      if (mm <= 1 || mm >= widthMm - 1) continue;
      const leftPct = (mm / widthMm) * 100;
      const mod4 = ((step % 4) + 4) % 4;
      if (mod4 === 0) {
        const cm = Math.round(step / 4);
        // Only label positive text-column centimeters clear of the right margin handle and "cm" unit badge.
        const showLabel = cm >= 1 && mm < widthMm - rightMarginMm - 4 && mm < widthMm - 12;
        items.push({
          key: `m-${step}`,
          leftPct,
          kind: 'major',
          label: showLabel ? String(cm) : undefined,
        });
      } else if (mod4 === 2) {
        items.push({ key: `h-${step}`, leftPct, kind: 'half' });
      } else {
        items.push({ key: `q-${step}`, leftPct, kind: 'quarter' });
      }
    }
    return items;
  }, [widthMm, leftMarginMm, rightMarginMm]);

  const leftPct = widthMm > 0 ? Math.min(45, Math.max(0, (leftMarginMm / widthMm) * 100)) : 0;
  const rightPct = widthMm > 0 ? Math.min(45, Math.max(0, (rightMarginMm / widthMm) * 100)) : 0;

  const startHandleDrag = (side: 'left' | 'right') => (event: React.PointerEvent<HTMLSpanElement>) => {
    if (!onMarginsChange || !trackRef.current || widthMm <= 0) return;
    event.preventDefault();
    event.stopPropagation();

    const track = trackRef.current;
    const updateFromClientX = (clientX: number) => {
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pointerMm = ((clientX - rect.left) / rect.width) * widthMm;
      if (side === 'left') {
        const nextLeft = clampLeft(pointerMm, rightMarginMm);
        setDragTip({ mm: nextLeft, pct: (nextLeft / widthMm) * 100 });
        onMarginsChange(nextLeft, rightMarginMm);
      } else {
        const nextRight = clampRight(widthMm - pointerMm, leftMarginMm);
        setDragTip({ mm: nextRight, pct: ((widthMm - nextRight) / widthMm) * 100 });
        onMarginsChange(leftMarginMm, nextRight);
      }
    };

    updateFromClientX(event.clientX);
    const onMove = (moveEvent: PointerEvent) => updateFromClientX(moveEvent.clientX);
    const onUp = () => {
      setDragTip(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleKeyAdjust = (side: 'left' | 'right') => (event: React.KeyboardEvent<HTMLSpanElement>) => {
    if (!onMarginsChange) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const delta = (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 5 : 1);
    if (side === 'left') {
      onMarginsChange(clampLeft(leftMarginMm + delta, rightMarginMm), rightMarginMm);
    } else {
      onMarginsChange(leftMarginMm, clampRight(rightMarginMm - delta, leftMarginMm));
    }
  };

  return (
    <div
      className="ow-ruler-wrap"
      style={{ width: renderedWidthPx > 0 ? `${renderedWidthPx}px` : undefined }}
      aria-label={t('ruler.ariaLabel')}
      onDoubleClick={onOpenPageSetup}
    >
      <div className="ow-ruler" ref={trackRef} role="presentation">
        <div
          className="ow-ruler-margin is-left"
          style={{ width: `${leftPct}%` }}
          title={tWith('ruler.leftMarginTitle', { mm: leftMarginMm })}
        />
        <div
          className="ow-ruler-margin is-right"
          style={{ width: `${rightPct}%` }}
          title={tWith('ruler.rightMarginTitle', { mm: rightMarginMm })}
        />

        <span
          className={`ow-ruler-handle is-left${onMarginsChange ? ' is-interactive' : ''}`}
          style={{ left: `${leftPct}%` }}
          title={tWith('ruler.leftMarginTitle', { mm: leftMarginMm })}
          role={onMarginsChange ? 'slider' : undefined}
          tabIndex={onMarginsChange ? 0 : undefined}
          aria-label={onMarginsChange ? tWith('ruler.leftMarginTitle', { mm: leftMarginMm }) : undefined}
          aria-valuemin={onMarginsChange ? MIN_MARGIN_MM : undefined}
          aria-valuemax={onMarginsChange ? MAX_MARGIN_MM : undefined}
          aria-valuenow={onMarginsChange ? leftMarginMm : undefined}
          onPointerDown={startHandleDrag('left')}
          onKeyDown={handleKeyAdjust('left')}
          aria-hidden={onMarginsChange ? undefined : true}
        />
        <span
          className={`ow-ruler-handle is-right${onMarginsChange ? ' is-interactive' : ''}`}
          style={{ left: `${100 - rightPct}%` }}
          title={tWith('ruler.rightMarginTitle', { mm: rightMarginMm })}
          role={onMarginsChange ? 'slider' : undefined}
          tabIndex={onMarginsChange ? 0 : undefined}
          aria-label={onMarginsChange ? tWith('ruler.rightMarginTitle', { mm: rightMarginMm }) : undefined}
          aria-valuemin={onMarginsChange ? MIN_MARGIN_MM : undefined}
          aria-valuemax={onMarginsChange ? MAX_MARGIN_MM : undefined}
          aria-valuenow={onMarginsChange ? rightMarginMm : undefined}
          onPointerDown={startHandleDrag('right')}
          onKeyDown={handleKeyAdjust('right')}
          aria-hidden={onMarginsChange ? undefined : true}
        />

        {dragTip && (
          <span className="ow-ruler-drag-tip" style={{ left: `${dragTip.pct}%` }}>
            {dragTip.mm} mm
          </span>
        )}

        {ticks.map((tick) => (
          <span
            key={tick.key}
            className={`ow-ruler-tick is-${tick.kind}`}
            style={{ left: `${tick.leftPct}%` }}
          >
            {tick.label && <span className="ow-ruler-num">{tick.label}</span>}
          </span>
        ))}

        <span className="ow-ruler-unit" aria-hidden="true">
          {t('ruler.unitCm')}
        </span>
      </div>
    </div>
  );
};
