import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export type SuiteModalSize = 'compact' | 'default' | 'wide' | 'small' | 'medium' | 'large';

export interface SuiteModalProps {
  title?: React.ReactNode;
  titleId?: string;
  ariaLabel?: string;
  closeLabel?: string;
  onClose: () => void;
  size?: SuiteModalSize;
  backdropClassName?: string;
  dialogClassName?: string;
  footer?: React.ReactNode;
  footerClassName?: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  children: React.ReactNode;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) =>
      !el.hasAttribute('disabled') &&
      el.getAttribute('aria-hidden') !== 'true' &&
      !el.closest('[hidden]'),
  );
}

/**
 * Shared modal primitive (`@open-suite/ui` preview) with:
 * - `role="dialog"` + `aria-modal="true"`
 * - `Escape` to close and backdrop click to close
 * - `Tab` / `Shift+Tab` focus-trap inside the dialog
 * - Focus restoration to the previously focused element on unmount
 */
export const SuiteModal: React.FC<SuiteModalProps> = ({
  title,
  titleId,
  ariaLabel,
  closeLabel,
  onClose,
  size = 'default',
  backdropClassName = '',
  dialogClassName = '',
  footer,
  footerClassName = '',
  initialFocusRef,
  onKeyDown,
  children,
}) => {
  const generatedTitleId = useId();
  const resolvedTitleId = title !== undefined ? (titleId ?? generatedTitleId) : undefined;
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialog = dialogRef.current;
    if (dialog) {
      const preferred = initialFocusRef?.current;
      if (preferred && dialog.contains(preferred)) {
        preferred.focus();
      } else {
        const focusables = getFocusableElements(dialog);
        if (focusables.length > 0) {
          focusables[0].focus();
        } else {
          dialog.focus();
        }
      }
    }

    return () => {
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected && typeof prev.focus === 'function') {
        prev.focus();
      }
    };
  }, [initialFocusRef]);

  useEffect(() => {
    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = getFocusableElements(dialog);
        if (focusables.length === 0) {
          e.preventDefault();
          dialog.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || !dialog.contains(active) || active === first) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || !dialog.contains(active) || active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown, true);
    return () => window.removeEventListener('keydown', handleWindowKeyDown, true);
  }, []);

  const sizeClass =
    size === 'compact'
      ? 'ow-modal-compact'
      : size === 'wide'
        ? 'ow-modal-wide'
        : '';

  const resolvedCloseLabel =
    closeLabel ?? (typeof title === 'string' ? `Close ${title}` : 'Close dialog');

  return (
    <div
      className={`ow-modal-backdrop ${backdropClassName}`.trim()}
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`ow-modal ${sizeClass} ${dialogClassName}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={resolvedTitleId}
        aria-label={resolvedTitleId ? undefined : ariaLabel}
        onKeyDown={onKeyDown}
      >
        {title !== undefined ? (
          <>
            <div className="ow-modal-header">
              <h2 id={resolvedTitleId} className="ow-modal-title">
                {title}
              </h2>
              <button
                type="button"
                className="ow-btn"
                onClick={onClose}
                aria-label={resolvedCloseLabel}
              >
                <X size={14} />
              </button>
            </div>
            <div className="ow-modal-body">{children}</div>
          </>
        ) : (
          children
        )}

        {footer !== undefined && (
          <div className={`ow-modal-footer ${footerClassName}`.trim()}>{footer}</div>
        )}
      </div>
    </div>
  );
};
