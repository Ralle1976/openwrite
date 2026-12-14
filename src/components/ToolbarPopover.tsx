import React, { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface ToolbarPopoverProps {
  open: boolean;
  /** The element the panel hangs under. */
  anchorRef: React.RefObject<HTMLElement | null>;
  /** The accessible name of the panel. */
  label: string;
  /** The side the panel is aligned to. */
  align?: 'left' | 'right';
  /** The width of the panel in pixels. */
  width?: number;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * A panel that hangs under a button of the formatting toolbar.
 *
 * The toolbar scrolls sideways, and a panel inside it would be cut off by
 * that scroll. The panel therefore lives in the body and is placed at the
 * position of its button.
 */
export const ToolbarPopover: React.FC<ToolbarPopoverProps> = ({
  open,
  anchorRef,
  label,
  align = 'left',
  width = 320,
  className,
  onClose,
  children,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);

  const place = () => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    const left =
      align === 'right'
        ? Math.min(Math.max(8, rect.right - width), maxLeft)
        : Math.min(Math.max(8, rect.left), maxLeft);
    // The panel keeps above the status bar, so on a phone its rows and its
    // input stay reachable instead of running under the bar.
    const statusTop =
      document.querySelector('.ow-statusbar')?.getBoundingClientRect().top ?? window.innerHeight;
    const top = rect.bottom + 6;
    setPosition({ top, left, maxHeight: Math.max(120, statusTop - top - 8) });
  };

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    place();
    const onViewportChange = () => place();
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, align, width]);

  // A click outside the button and outside the panel closes it.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, onClose, anchorRef]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={panelRef}
      className={className}
      role="dialog"
      aria-label={label}
      style={
        {
          position: 'fixed',
          top: position?.top ?? -9999,
          left: position?.left ?? -9999,
          width,
          // The stylesheets cap their panels with min(60vh, this var): on a
          // small screen the measured status bar boundary wins, on a desktop
          // the viewport budget stays in charge.
          '--ow-popover-max': position ? `${position.maxHeight}px` : undefined,
          visibility: position ? 'visible' : 'hidden',
        } as React.CSSProperties
      }
    >
      {children}
    </div>,
    document.body,
  );
};
