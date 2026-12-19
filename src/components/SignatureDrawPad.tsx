import React, { useCallback, useEffect, useRef } from 'react';
import { Eraser, Undo2 } from 'lucide-react';
import type { SignatureStroke } from '../core/signatureRasterizer';
import { useOptionalI18n } from '../i18n/context';

export const SIGNATURE_INK_COLORS: ReadonlyArray<{ hex: string; en: string; de: string }> = [
  { hex: '#14213d', en: 'Midnight Ink', de: 'Mitternachtstinte' },
  { hex: '#1c1917', en: 'Charcoal', de: 'Anthrazit' },
  { hex: '#1f5e4b', en: 'Forest Ink', de: 'Waldtinte' },
  { hex: '#1d4ed8', en: 'Royal Blue', de: 'Koenigsblau' },
];

export interface SignatureDrawPadProps {
  strokes: SignatureStroke[];
  onStrokesChange: (next: SignatureStroke[]) => void;
  inkColor: string;
  onInkColorChange: (color: string) => void;
  strokeWidth?: number;
  width?: number;
  height?: number;
}

/** Pointer- and touch-friendly freehand signature pad (`touch-action: none`). */
export const SignatureDrawPad: React.FC<SignatureDrawPadProps> = ({
  strokes,
  onStrokesChange,
  inkColor,
  onInkColorChange,
  strokeWidth = 2.6,
  width = 480,
  height = 160,
}) => {
  const i18n = useOptionalI18n();
  const locale = i18n?.locale ?? 'en';
  const tr = (key: Parameters<NonNullable<typeof i18n>['t']>[0], fallback: string): string =>
    i18n ? i18n.t(key) : fallback;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeStrokeRef = useRef<{ pointerId: number; points: Array<{ x: number; y: number; pressure?: number }> } | null>(null);
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;

  const paintCanvas = useCallback(
    (list: readonly SignatureStroke[]) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = inkColor;
      ctx.fillStyle = inkColor;
      ctx.lineWidth = strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const stroke of list) {
        const pts = stroke.points;
        if (pts.length === 0) continue;
        ctx.beginPath();
        if (pts.length === 1) {
          ctx.arc(pts[0].x, pts[0].y, strokeWidth * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        }
      }
    },
    [inkColor, strokeWidth],
  );

  useEffect(() => { paintCanvas(strokes); }, [strokes, paintCanvas]);

  const toPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return { x: 0, y: 0, pressure: e.pressure };
    const r = c.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(c.width, (e.clientX - r.left) * (r.width > 0 ? c.width / r.width : 1))),
      y: Math.max(0, Math.min(c.height, (e.clientY - r.top) * (r.height > 0 ? c.height / r.height : 1))),
      pressure: e.pressure,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const pt = toPoint(e);
    activeStrokeRef.current = { pointerId: e.pointerId, points: [pt] };
    onStrokesChange([...strokesRef.current, { points: [pt], width: strokeWidth }]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const current = activeStrokeRef.current;
    if (!current || current.pointerId !== e.pointerId) return;
    current.points = [...current.points, toPoint(e)];
    const next = [...strokesRef.current];
    if (next.length > 0) {
      next[next.length - 1] = { points: current.points, width: strokeWidth };
      onStrokesChange(next);
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeStrokeRef.current?.pointerId === e.pointerId) activeStrokeRef.current = null;
  };

  return (
    <div className="ow-signature-pad-wrap">
      <div className="ow-signature-pad-tools">
        <div className="ow-signature-ink-group" role="group" aria-label={tr('signature.inkColorLabel', 'Ink color')} style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
          {SIGNATURE_INK_COLORS.map((swatch) => {
            const active = inkColor.toLowerCase() === swatch.hex;
            return (
              <button
                key={swatch.hex}
                type="button"
                className={`ow-signature-ink-btn${active ? ' is-active' : ''}`}
                style={{ backgroundColor: swatch.hex }}
                aria-pressed={active}
                aria-label={locale === 'de' ? swatch.de : swatch.en}
                title={locale === 'de' ? swatch.de : swatch.en}
                onClick={() => onInkColorChange(swatch.hex)}
              />
            );
          })}
        </div>
        <div className="ow-signature-draw-actions" style={{ display: 'inline-flex', gap: '6px' }}>
          <button type="button" className="ow-btn ow-btn-compact" disabled={strokes.length === 0} onClick={() => onStrokesChange(strokes.slice(0, -1))} aria-label={tr('signature.undoStroke', 'Undo stroke')}>
            <Undo2 size={14} aria-hidden="true" />
            <span>{tr('signature.undoStroke', 'Undo stroke')}</span>
          </button>
          <button type="button" className="ow-btn ow-btn-compact" disabled={strokes.length === 0} onClick={() => onStrokesChange([])} aria-label={tr('signature.clearCanvas', 'Clear')}>
            <Eraser size={14} aria-hidden="true" />
            <span>{tr('signature.clearCanvas', 'Clear')}</span>
          </button>
        </div>
      </div>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className="ow-signature-canvas"
        aria-label={tr('signature.drawHint', 'Sign inside the box using mouse, touch, or pen.')}
        style={{ touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
      />
      {strokes.length === 0 && <p className="ow-setup-hint">{tr('signature.drawHint', 'Sign inside the box using mouse, touch, or pen.')}</p>}
    </div>
  );
};
