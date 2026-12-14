import React from 'react';
import type { ReactNode } from 'react';
import { Eraser } from 'lucide-react';

interface TypographyColourFieldProps {
  id: string;
  label: string;
  icon: ReactNode;
  /** Value the field holds where the text carries no colour. */
  fallbackColour: string;
  /** Colour the text carries at the start of the selection, `null` where it carries none. */
  colour: string | null;
  /** Whether the selection carries more than one colour. */
  mixed: boolean;
  mixedLabel: string;
  defaultLabel: string;
  resetLabel: string;
  disabled?: boolean;
  /** Whether the selection carries a colour that can be removed. */
  canReset: boolean;
  onPick: (colour: string) => void;
  onReset: () => void;
  /** Called when the colour dialog is closed. */
  onDialogClosed: () => void;
}

/**
 * A colour field: the strip under the icon shows the colour in use, hatched
 * when the selection carries more than one, with an eraser next to it.
 *
 * The colour dialog reports every move live and closes with a change event:
 * the document follows at once, and gets the focus back once the dialog is
 * closed.
 */
export const TypographyColourField: React.FC<TypographyColourFieldProps> = ({
  id,
  label,
  icon,
  fallbackColour,
  colour,
  mixed,
  mixedLabel,
  defaultLabel,
  resetLabel,
  disabled,
  canReset,
  onPick,
  onReset,
  onDialogClosed,
}) => {
  const input = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const element = input.current;
    if (!element) return;
    element.addEventListener('change', onDialogClosed);
    return () => element.removeEventListener('change', onDialogClosed);
  }, [onDialogClosed]);

  const name = `${label}: ${mixed ? mixedLabel : (colour ?? defaultLabel)}`;
  const indicator = mixed
    ? `repeating-linear-gradient(135deg, ${colour ?? 'var(--ow-text-muted)'} 0 3px, var(--ow-border) 3px 6px)`
    : (colour ?? undefined);

  return (
    <>
      <label className="ow-color-field" htmlFor={id} title={name}>
        <span className="ow-color-swatch" aria-hidden="true">
          {icon}
          <span className="ow-color-indicator" style={{ background: indicator }} />
        </span>
        <input
          ref={input}
          id={id}
          type="color"
          aria-label={name}
          className="ow-color-input"
          disabled={disabled}
          value={colour ?? fallbackColour}
          onChange={(event) => onPick(event.target.value)}
        />
      </label>
      <button
        type="button"
        className="ow-tool-btn ow-tool-btn-text"
        disabled={disabled || !canReset}
        onClick={onReset}
        title={resetLabel}
      >
        <Eraser size={13} />
      </button>
    </>
  );
};
