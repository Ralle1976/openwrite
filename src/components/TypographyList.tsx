import React from 'react';
import type { ReactNode } from 'react';

interface TypographyListProps {
  id: string;
  label: ReactNode;
  /** The value the list shows. */
  value: string | number;
  /** Shown instead of the value when the selection carries more than one. */
  mixedLabel?: string;
  defaultLabel: string;
  options: ReadonlyArray<string | number>;
  disabled?: boolean;
  /** Called with the picked value — `''` for the default entry — and whether the list was opened with the pointer. */
  onPick: (value: string, viaPointer: boolean) => void;
}

/**
 * A labelled list of values with the default entry on top.
 *
 * A list served with the keyboard keeps the focus, so the arrow keys go on
 * picking values. One opened with the pointer hands the focus back, so typing
 * goes on in the document.
 */
export const TypographyList: React.FC<TypographyListProps> = ({
  id,
  label,
  value,
  mixedLabel,
  defaultLabel,
  options,
  disabled,
  onPick,
}) => {
  const openedWithPointer = React.useRef(false);

  return (
    <label className="ow-typography-field" htmlFor={id}>
      <span className="ow-typography-label">{label}</span>
      <select
        id={id}
        className="ow-typography-select"
        disabled={disabled}
        value={mixedLabel ? 'mixed' : value}
        onPointerDown={() => {
          openedWithPointer.current = true;
        }}
        onBlur={() => {
          openedWithPointer.current = false;
        }}
        onChange={(event) => {
          const viaPointer = openedWithPointer.current;
          openedWithPointer.current = false;
          onPick(event.target.value, viaPointer);
        }}
      >
        <option value="">{defaultLabel}</option>
        {mixedLabel && (
          <option value="mixed" disabled>
            {mixedLabel}
          </option>
        )}
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
};
