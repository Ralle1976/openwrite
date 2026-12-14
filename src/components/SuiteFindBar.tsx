import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';

export interface SuiteFindBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  matchCase: boolean;
  onMatchCaseChange: (matchCase: boolean) => void;
  replacement?: string;
  onReplacementChange?: (replacement: string) => void;
  matchCount: number;
  activeMatch: number;
  onNext: () => void;
  onPrev: () => void;
  onReplace?: () => void;
  onReplaceAll?: () => void;
  onClose: () => void;
  focusTick?: number;
  focusTarget?: 'find' | 'replace';
  showReplace?: boolean;
  findPlaceholder?: string;
  replacePlaceholder?: string;
  ariaLabel?: string;
  findAriaLabel?: string;
  replaceAriaLabel?: string;
  matchCaseTitle?: string;
  previousTitle?: string;
  previousAriaLabel?: string;
  nextTitle?: string;
  nextAriaLabel?: string;
  replaceLabel?: string;
  replaceCurrentAriaLabel?: string;
  replaceAllLabel?: string;
  replaceAllAriaLabel?: string;
  closeTitle?: string;
  closeAriaLabel?: string;
  className?: string;
}

/**
 * Shared find/replace bar shell (`@open-suite/ui` preview) with:
 * - Adapter callbacks (`onQueryChange`, `onNext`, `onPrev`, `onReplace`, `onReplaceAll`)
 * - Match counter (`active / total` with `aria-live="polite"`)
 * - Keyboard navigation (`Enter`/`F3`, `Shift+Enter`, `Escape`) and focus management
 */
export const SuiteFindBar: React.FC<SuiteFindBarProps> = ({
  query,
  onQueryChange,
  matchCase,
  onMatchCaseChange,
  replacement = '',
  onReplacementChange,
  matchCount,
  activeMatch,
  onNext,
  onPrev,
  onReplace,
  onReplaceAll,
  onClose,
  focusTick = 0,
  focusTarget = 'find',
  showReplace = true,
  findPlaceholder = 'Find...',
  replacePlaceholder = 'Replace with...',
  ariaLabel = 'Find and Replace',
  findAriaLabel = 'Find text',
  replaceAriaLabel = 'Replace text',
  matchCaseTitle = 'Match Case',
  previousTitle = 'Previous Match (Shift+Enter)',
  previousAriaLabel = 'Previous match',
  nextTitle = 'Next Match (Enter)',
  nextAriaLabel = 'Next match',
  replaceLabel = 'Replace',
  replaceCurrentAriaLabel = 'Replace current match',
  replaceAllLabel = 'All',
  replaceAllAriaLabel = 'Replace all matches',
  closeTitle = 'Close (Esc)',
  closeAriaLabel = 'Close find and replace',
  className = '',
}) => {
  const findInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const targetRef =
      showReplace && focusTarget === 'replace' ? replaceInputRef : findInputRef;
    targetRef.current?.focus();
    targetRef.current?.select();
  }, [focusTick, focusTarget, showReplace]);

  const safeMatch =
    matchCount <= 0 ? 0 : Math.min(Math.max(activeMatch, 0), matchCount - 1);

  const handleFindKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === 'F3') {
      e.preventDefault();
      if (e.shiftKey) {
        onPrev();
      } else {
        onNext();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const handleReplaceKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onReplace?.();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className={`ow-find-bar ${className}`.trim()} role="dialog" aria-label={ariaLabel}>
      <input
        ref={findInputRef}
        type="text"
        className="ow-find-input"
        placeholder={findPlaceholder}
        aria-label={findAriaLabel}
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={handleFindKeyDown}
      />
      <button
        type="button"
        className={`ow-tool-btn ow-find-case-btn ${matchCase ? 'is-active' : ''}`}
        aria-pressed={matchCase}
        onClick={() => onMatchCaseChange(!matchCase)}
        title={matchCaseTitle}
      >
        Aa
      </button>
      <span className="ow-find-count" aria-live="polite">
        {matchCount <= 0 ? '0 / 0' : `${safeMatch + 1} / ${matchCount}`}
      </span>
      <button
        type="button"
        className="ow-tool-btn"
        disabled={matchCount <= 0}
        onClick={onPrev}
        title={previousTitle}
        aria-label={previousAriaLabel}
      >
        <ChevronUp size={14} />
      </button>
      <button
        type="button"
        className="ow-tool-btn"
        disabled={matchCount <= 0}
        onClick={onNext}
        title={nextTitle}
        aria-label={nextAriaLabel}
      >
        <ChevronDown size={14} />
      </button>

      {showReplace && (
        <>
          <input
            ref={replaceInputRef}
            type="text"
            className="ow-find-input"
            placeholder={replacePlaceholder}
            aria-label={replaceAriaLabel}
            value={replacement}
            onChange={(e) => onReplacementChange?.(e.target.value)}
            onKeyDown={handleReplaceKeyDown}
          />
          <button
            type="button"
            className="ow-btn"
            disabled={matchCount <= 0 || !onReplace}
            onClick={onReplace}
            aria-label={replaceCurrentAriaLabel}
          >
            {replaceLabel}
          </button>
          <button
            type="button"
            className="ow-btn"
            disabled={matchCount <= 0 || !onReplaceAll}
            onClick={onReplaceAll}
            aria-label={replaceAllAriaLabel}
          >
            {replaceAllLabel}
          </button>
        </>
      )}

      <button
        type="button"
        className="ow-tool-btn"
        onClick={onClose}
        title={closeTitle}
        aria-label={closeAriaLabel}
      >
        <X size={14} />
      </button>
    </div>
  );
};
