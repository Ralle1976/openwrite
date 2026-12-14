import React from 'react';
import { ChevronDown, ChevronUp, X, Search, Type } from 'lucide-react';

export type FindMode = 'plain' | 'regex' | 'word';

interface SuiteFindOptionsProps {
  matchCase: boolean;
  onMatchCaseChange: (matchCase: boolean) => void;
  findMode: FindMode;
  onFindModeChange?: (mode: FindMode) => void;
  regexError?: string | null;
  matchCount: number;
  activeMatch: number;
  onNext: () => void;
  onPrev: () => void;
  onReplace?: () => void;
  onReplaceAll?: () => void;
  matchCaseTitle?: string;
  previousTitle?: string;
  previousAriaLabel?: string;
  nextTitle?: string;
  nextAriaLabel?: string;
  regexTitle?: string;
  regexAriaLabel?: string;
  wordTitle?: string;
  wordAriaLabel?: string;
}

export const SuiteFindOptions: React.FC<SuiteFindOptionsProps> = ({
  matchCase,
  onMatchCaseChange,
  findMode,
  onFindModeChange,
  regexError = null,
  matchCount,
  activeMatch,
  onNext,
  onPrev,
  onReplace,
  onReplaceAll,
  matchCaseTitle = 'Match Case',
  previousTitle = 'Previous Match (Shift+Enter)',
  previousAriaLabel = 'Previous match',
  nextTitle = 'Next Match (Enter)',
  nextAriaLabel = 'Next match',
  regexTitle = 'Regular Expression',
  regexAriaLabel = 'Toggle regular expression search',
  wordTitle = 'Whole Word',
  wordAriaLabel = 'Toggle whole word search',
}) => {
  const safeMatch = matchCount <= 0 ? 0 : Math.min(Math.max(activeMatch, 0), matchCount - 1);

  return (
    <div className="ow-find-options-group">
      <div className="ow-find-options" role="group" aria-label="Find options">
        <button
          type="button"
          className={`ow-tool-btn ow-find-case-btn ${matchCase ? 'is-active' : ''}`}
          aria-pressed={matchCase}
          onClick={() => onMatchCaseChange(!matchCase)}
          title={matchCaseTitle}
        >
          Aa
        </button>
        {onFindModeChange && (
          <>
            <button
              type="button"
              className={`ow-tool-btn ow-find-mode-btn ${findMode === 'regex' ? 'is-active' : ''}`}
              aria-pressed={findMode === 'regex'}
              onClick={() => onFindModeChange(findMode === 'regex' ? 'plain' : 'regex')}
              title={regexTitle}
              aria-label={regexAriaLabel}
            >
              <Search size={14} />
            </button>
            <button
              type="button"
              className={`ow-tool-btn ow-find-mode-btn ${findMode === 'word' ? 'is-active' : ''}`}
              aria-pressed={findMode === 'word'}
              onClick={() => onFindModeChange(findMode === 'word' ? 'plain' : 'word')}
              title={wordTitle}
              aria-label={wordAriaLabel}
            >
              <Type size={14} />
            </button>
          </>
        )}
      </div>

      {regexError && (
        <span className="ow-find-error" role="alert" aria-live="polite">
          {regexError}
        </span>
      )}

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

      {onReplace && (
        <>
          <button
            type="button"
            className="ow-btn"
            disabled={matchCount <= 0}
            onClick={onReplace}
            aria-label="Replace current match"
          >
            Replace
          </button>
          {onReplaceAll && (
            <button
              type="button"
              className="ow-btn"
              disabled={matchCount <= 0}
              onClick={onReplaceAll}
              aria-label="Replace all matches"
            >
              All
            </button>
          )}
        </>
      )}

      <button
        type="button"
        className="ow-tool-btn"
        onClick={() => {}} // onClose handled by parent
        title="Close (Esc)"
        aria-label="Close find and replace"
      >
        <X size={14} />
      </button>
    </div>
  );
};