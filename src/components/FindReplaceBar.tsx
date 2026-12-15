import React, { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  clampMatchIndex,
  findMatchesInDoc,
  findMatchesInDocWithError,
  replaceAllMatches,
  replaceSingleMatch,
  wrapMatchIndex,
  type TextMatch,
  type FindMode,
} from '../core/findReplace';
import { useI18n } from '../i18n/context';
import { SuiteFindBar } from './SuiteFindBar';

export { findMatchesInDoc, type TextMatch };

interface FindReplaceBarProps {
  editor: Editor | null;
  onClose: () => void;
  initialQuery?: string;
  focusTick?: number;
  focusTarget?: 'find' | 'replace';
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  editor,
  onClose,
  initialQuery = '',
  focusTick = 0,
  focusTarget = 'find',
}) => {
  const { t } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [findMode, setFindMode] = useState<FindMode>('plain');
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
    }
  }, [initialQuery]);

  // The error belongs to the query and the mode, so it is read with them
  // instead of being kept in a state of its own.
  const { matches, error } = editor && query
    ? findMatchesInDocWithError(editor.state.doc, query, matchCase, findMode)
    : { matches: [], error: undefined };
  const regexError = error ?? null;

  const safeIdx = clampMatchIndex(activeIdx, matches.length);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, matchCase, findMode]);

  useEffect(() => {
    if (!editor) return;
    if (!query) {
      editor.commands.clearSearchHighlight();
      return;
    }
    editor.commands.setSearchHighlight({
      query,
      matchCase,
      mode: findMode,
      activeIndex: safeIdx,
    });
  }, [editor, query, matchCase, findMode, safeIdx]);

  useEffect(() => {
    return () => {
      editor?.commands.clearSearchHighlight();
    };
  }, [editor]);

  const selectMatch = (index: number) => {
    if (!editor || matches.length === 0) return;
    const clamped = clampMatchIndex(index, matches.length);
    setActiveIdx(clamped);
    const target = matches[clamped];
    editor
      .chain()
      .focus()
      .setTextSelection({ from: target.from, to: target.to })
      .scrollIntoView()
      .run();
  };

  const jumpBy = (delta: number) => {
    if (!editor || matches.length === 0) return;
    const nextIdx = wrapMatchIndex(safeIdx, delta, matches.length);
    selectMatch(nextIdx);
  };

  const replaceCurrent = () => {
    if (!editor || matches.length === 0) return;
    const target = matches[safeIdx];
    const tr = editor.state.tr;
    replaceSingleMatch(tr, target, replacement);
    editor.view.dispatch(tr);
    setActiveIdx(clampMatchIndex(safeIdx, matches.length - 1));
  };

  const replaceAll = () => {
    if (!editor || matches.length === 0) return;
    const tr = editor.state.tr;
    replaceAllMatches(tr, matches, replacement);
    editor.view.dispatch(tr);
    setActiveIdx(0);
  };

  return (
    <SuiteFindBar
      query={query}
      onQueryChange={setQuery}
      matchCase={matchCase}
      onMatchCaseChange={setMatchCase}
      findMode={findMode}
      onFindModeChange={setFindMode}
      regexError={regexError}
      replacement={replacement}
      onReplacementChange={setReplacement}
      matchCount={matches.length}
      activeMatch={safeIdx}
      onNext={() => jumpBy(1)}
      onPrev={() => jumpBy(-1)}
      onReplace={replaceCurrent}
      onReplaceAll={replaceAll}
      onClose={onClose}
      focusTick={focusTick}
      focusTarget={focusTarget}
      findPlaceholder={t('find.findPlaceholder')}
      replacePlaceholder={t('find.replacePlaceholder')}
      ariaLabel={t('find.ariaLabel')}
      findAriaLabel={t('find.findAriaLabel')}
      replaceAriaLabel={t('find.replaceAriaLabel')}
      matchCaseTitle={t('find.matchCaseTitle')}
      previousTitle={t('find.previousTitle')}
      previousAriaLabel={t('find.previousAriaLabel')}
      nextTitle={t('find.nextTitle')}
      nextAriaLabel={t('find.nextAriaLabel')}
      replaceLabel={t('find.replace')}
      replaceCurrentAriaLabel={t('find.replaceCurrentAriaLabel')}
      replaceAllLabel={t('find.replaceAll')}
      replaceAllAriaLabel={t('find.replaceAllAriaLabel')}
      closeTitle={t('find.closeTitle')}
      closeAriaLabel={t('find.closeAriaLabel')}
      regexTitle={t('find.regexTitle')}
      regexAriaLabel={t('find.regexAriaLabel')}
      wordTitle={t('find.wordTitle')}
      wordAriaLabel={t('find.wordAriaLabel')}
    />
  );
};
