import React, { useEffect, useRef } from 'react';
import { SuiteFindOptions, type FindMode } from './SuiteFindOptions';

export interface SuiteFindBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  matchCase: boolean;
  onMatchCaseChange: (matchCase: boolean) => void;
  findMode?: FindMode;
  onFindModeChange?: (mode: FindMode) => void;
  regexError?: string | null;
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
  regexTitle?: string;
  regexAriaLabel?: string;
  wordTitle?: string;
  wordAriaLabel?: string;
  className?: string;
}

/**
 * Shared find/replace bar shell with:
 * - Adapter callbacks
 * - Match counter
 * - Keyboard navigation and focus management
 * - Regex and whole-word search modes
 */
export const SuiteFindBar: React.FC<SuiteFindBarProps> = ({
  query,
  onQueryChange,
  matchCase,
  onMatchCaseChange,
  findMode = 'plain',
  onFindModeChange,
  regexError = null,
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
  regexTitle = 'Regular Expression',
  regexAriaLabel = 'Toggle regular expression search',
  wordTitle = 'Whole Word',
  wordAriaLabel = 'Toggle whole word search',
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
      <div className="ow-find-input-group">
        <input
          ref={findInputRef}
          type="text"
          className="ow-find-input"
          placeholder={findPlaceholder}
          aria-label={findAriaLabel}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={handleFindKeyDown}
          aria-invalid={Boolean(regexError)}
        />
      </div>

      <SuiteFindOptions
        matchCase={matchCase}
        onMatchCaseChange={onMatchCaseChange}
        findMode={findMode}
        onFindModeChange={onFindModeChange}
        regexError={regexError}
        matchCount={matchCount}
        activeMatch={activeMatch}
        onNext={onNext}
        onPrev={onPrev}
        onReplace={onReplace}
        onReplaceAll={onReplaceAll}
        matchCaseTitle={matchCaseTitle}
        previousTitle={previousTitle}
        previousAriaLabel={previousAriaLabel}
        nextTitle={nextTitle}
        nextAriaLabel={nextAriaLabel}
        regexTitle={regexTitle}
        regexAriaLabel={regexAriaLabel}
        wordTitle={wordTitle}
        wordAriaLabel={wordAriaLabel}
      />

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
        <span className="ow-icon-close">✕</span>
      </button>
    </div>
  );
};