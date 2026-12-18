import React, { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { SlidersVertical } from 'lucide-react';
import { useI18n } from '../../i18n/context';

interface ParagraphSpacingPopoverProps {
  editor: Editor;
  disabled?: boolean;
}

/**
 * Compact Paragraph Spacing & Indentation popover mounted in the Home/Layout ribbon.
 * Reads and updates `spaceBefore`, `spaceAfter`, `firstLineIndent`, and `hangingIndent`
 * on the ParagraphWithSpacing / HeadingWithSpacing nodes.
 */
export const ParagraphSpacingPopover: React.FC<ParagraphSpacingPopoverProps> = ({
  editor,
  disabled,
}) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (hostRef.current && !hostRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const attrs = editor.state.selection.$from.parent.attrs as Record<string, unknown>;
  const spaceBefore = typeof attrs.spaceBefore === 'number' ? attrs.spaceBefore : 0;
  const spaceAfter = typeof attrs.spaceAfter === 'number' ? attrs.spaceAfter : 0;
  const firstLineIndent = typeof attrs.firstLineIndent === 'number' ? attrs.firstLineIndent : 0;
  const hangingIndent = typeof attrs.hangingIndent === 'number' ? attrs.hangingIndent : 0;

  const updateSpacing = (before: number | null, after: number | null) => {
    editor.chain().focus().setParagraphSpacing(before, after).run();
  };

  const updateIndent = (firstLine: number | null, hanging: number | null) => {
    editor.chain().focus().setParagraphIndent(firstLine, hanging).run();
  };

  const hasCustom = spaceBefore > 0 || spaceAfter > 0 || firstLineIndent !== 0 || hangingIndent > 0;

  return (
    <div className="ow-tool-dropdown" ref={hostRef}>
      <button
        type="button"
        className={`ow-tool-btn ow-ribbon-text-btn ${open || hasCustom ? 'is-active' : ''}`}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={t('ribbon.spacingTitle')}
        onClick={() => setOpen((prev) => !prev)}
        title={t('ribbon.spacingTitle')}
      >
        <SlidersVertical size={13} />
        <span>{t('ribbon.spacing')}</span>
      </button>

      {open && (
        <div
          className="ow-spacing-popover"
          role="dialog"
          aria-label={t('ribbon.spacingTitle')}
        >
          <label className="ow-spacing-field">
            <span>{t('ribbon.spaceBefore')}</span>
            <input
              type="number"
              min={0}
              max={120}
              step={2}
              value={spaceBefore}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateSpacing(Number.isFinite(v) ? v : null, spaceAfter || null);
              }}
            />
          </label>
          <label className="ow-spacing-field">
            <span>{t('ribbon.spaceAfter')}</span>
            <input
              type="number"
              min={0}
              max={120}
              step={2}
              value={spaceAfter}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateSpacing(spaceBefore || null, Number.isFinite(v) ? v : null);
              }}
            />
          </label>
          <label className="ow-spacing-field">
            <span>{t('ribbon.firstLineIndent')}</span>
            <input
              type="number"
              min={-50}
              max={50}
              step={2.5}
              value={firstLineIndent}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateIndent(Number.isFinite(v) ? v : null, null);
              }}
            />
          </label>
          <label className="ow-spacing-field">
            <span>{t('ribbon.hangingIndent')}</span>
            <input
              type="number"
              min={0}
              max={50}
              step={2.5}
              value={hangingIndent}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateIndent(null, Number.isFinite(v) && v > 0 ? v : null);
              }}
            />
          </label>
          <button
            type="button"
            className="ow-btn ow-spacing-reset"
            onClick={() => {
              updateSpacing(null, null);
              updateIndent(null, null);
              setOpen(false);
            }}
          >
            {t('ribbon.resetSpacing')}
          </button>
        </div>
      )}
    </div>
  );
};
