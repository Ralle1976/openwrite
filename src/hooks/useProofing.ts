/**
 * Schreibprüfung — the state of the proofing and everything the panel needs.
 *
 * The hook owns the persisted state (the chosen language and the words the
 * writer ignored), hands it to the editor plugin that draws the marks, and
 * keeps the language attribute of the editor surface in step: the browser
 * checks the words against the dictionary of that language, so a document that
 * is written in German must not be checked against English.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { MAX_PROOF_ISSUES, issuesFromRuns, textOfRuns } from '../core/proofing/check';
import { engineIssues, loadSpellEngine } from '../core/proofing/engine';
import type { SpellEngine } from '../core/proofing/engine';
import {
  MAX_DICTIONARY_WORDS,
  parseDictionary,
  serializeDictionary,
  withDictionaryWord,
  withoutDictionaryWord,
} from '../core/proofing/dictionary';
import {
  DEFAULT_PROOFING_STATE,
  normalizeProofingState,
  resolveProofLanguage,
  withIgnoredWord,
} from '../core/proofing/state';
import { collectProofRuns } from '../core/proofing/words';
import { useI18n } from '../i18n/context';
import type {
  ProofIssue,
  ProofLanguage,
  ProofLanguageSetting,
  ProofingState,
} from '../core/proofing/types';
import { PROOFING_KEY } from '../core/sessionKeys';
import { createLocalSessionStore } from '../core/sessionStore';
import type { TipTapNode } from '../types/document';

/** Where the dictionary tier of the panel stands. */
export type ProofingEngineStatus = 'idle' | 'loading' | 'ready' | 'none';

export interface ProofingController {
  state: ProofingState;
  /** The language the rules run in; `null` while the proofing is off. */
  language: ProofLanguage | null;
  issues: ProofIssue[];
  /** Whether the dictionary tier is loaded, on its way, or out of reach. */
  engineStatus: ProofingEngineStatus;
  open: boolean;
  openPanel: () => void;
  closePanel: () => void;
  setSetting: (setting: ProofLanguageSetting) => void;
  ignore: (key: string) => void;
  resetIgnored: () => void;
  /**
   * Clear All: the words of the writer go with the stored state the sweep took
   * and the panel closes. Nothing is written and no status is set.
   */
  resetAll: () => void;
  addWord: (word: string) => void;
  removeWord: (word: string) => void;
  /** The words of a dictionary file, merged in; returns how many are new. */
  importWords: (raw: string) => number;
  /** The dictionary as the text of its file. */
  exportWords: () => string;
  applyFix: (issue: ProofIssue) => void;
}

interface UseProofingArgs {
  editor: Editor | null;
  /** The document snapshot; it rebuilds the findings with every edit. */
  docSnapshot: TipTapNode;
  /**
   * Whether the stored session is loaded.
   *
   * The session rebuilds the state of the editor, so the state of the plugin
   * starts empty again — the words the writer ignored would be marked once
   * more until the plugin is told about them again.
   */
  sessionReady: boolean;
  /**
   * Whether the session is kept in this browser.
   *
   * It re-runs the save effect when the switch is thrown: turning the
   * keeping on writes the dictionary of the moment at once.
   */
  keeping: boolean;
  /** Announce changes to the live region. */
  setStatusMessage: (msg: string) => void;
}

export function useProofing({
  editor,
  docSnapshot,
  sessionReady,
  keeping,
  setStatusMessage,
}: UseProofingArgs): ProofingController {
  const { locale, t, tWith } = useI18n();
  const fallback: ProofLanguage = locale === 'de' ? 'de' : 'en';

  const store = useMemo(
    () =>
      createLocalSessionStore<ProofingState>({
        key: PROOFING_KEY,
        fallback: DEFAULT_PROOFING_STATE,
        normalize: normalizeProofingState,
      }),
    [],
  );

  const [state, setState] = useState<ProofingState>(() =>
    normalizeProofingState(store.readSync()),
  );
  const [open, setOpen] = useState(false);
  const [engine, setEngine] = useState<SpellEngine | null>(null);
  const [engineStatus, setEngineStatus] = useState<ProofingEngineStatus>('idle');
  // Nothing is written before the stored state has been read, or the default
  // would overwrite it.
  const loadedRef = useRef(false);
  // Set by Clear All: a load still on its way must not bring the swept words
  // back into the state.
  const forgottenRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void store.load().then((result) => {
      if (cancelled) return;
      if (!forgottenRef.current) setState(normalizeProofingState(result.value));
      loadedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [store]);

  // `keeping` re-runs this effect when the switch is thrown: turning the
  // keeping on writes the dictionary of the moment at once.
  useEffect(() => {
    if (!loadedRef.current) return;
    void store.save(state);
  }, [state, store, keeping]);

  const language = useMemo(() => {
    if (!editor) return resolveProofLanguage(state.setting, '', fallback);
    return resolveProofLanguage(
      state.setting,
      textOfRuns(collectProofRuns(editor.state.doc)),
      fallback,
    );
    // The snapshot changes with every edit, which is what the detection reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, docSnapshot, state.setting, fallback]);

  // The dictionary words count as spelled correctly, like the words of the
  // session do — both halves are one list for the rules.
  const leftAlone = useMemo(
    () => [...state.ignored, ...state.dictionary],
    [state.ignored, state.dictionary],
  );

  const issues = useMemo(() => {
    if (!editor || !language) return [];
    const runs = collectProofRuns(editor.state.doc);
    const curated = issuesFromRuns(runs, {
      language,
      ignored: new Set(leftAlone),
    });
    if (!engine) return curated;
    const set = new Set(leftAlone);
    return [...curated, ...engineIssues(runs, { engine, leftAlone: set, covered: curated })]
      .sort((a, b) => a.from - b.from)
      .slice(0, MAX_PROOF_ISSUES);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, docSnapshot, language, leftAlone, engine]);

  // The plugin draws the marks; it is told the same values the panel shows.
  useEffect(() => {
    if (!editor) return;
    editor.commands.setProofingState({
      setting: state.setting,
      ignored: leftAlone,
      fallback,
    });
  }, [editor, state.setting, leftAlone, fallback, sessionReady]);

  // The browser dictionary follows the language of the document.
  useEffect(() => {
    const surface = editor?.view.dom;
    if (!surface) return;
    if (language) {
      surface.setAttribute('lang', language);
      surface.setAttribute('spellcheck', 'true');
    } else {
      surface.setAttribute('spellcheck', 'false');
    }
  }, [editor, language]);

  // The dictionary tier loads on the first use of the panel and follows the
  // language again while the panel stands open; the cache of the module keeps
  // one load per language, and a language that changes while the panel is
  // closed drops the engine of the old one.
  useEffect(() => {
    setEngine(null);
    setEngineStatus('idle');
    if (!open || !language) return;
    let cancelled = false;
    setEngineStatus('loading');
    void loadSpellEngine(language).then((result) => {
      if (cancelled) return;
      setEngine(result);
      setEngineStatus(result ? 'ready' : 'none');
    });
    return () => {
      cancelled = true;
    };
  }, [open, language]);

  // The panel announces its findings once they stand, and once per opening.
  // The dictionary tier loads with the panel and can add findings to the
  // curated ones, so a count read on the click that opens the panel is too
  // small. With the proofing off there is nothing left to wait for.
  const toAnnounce = useRef(false);
  useEffect(() => {
    if (!open) {
      toAnnounce.current = true;
      return;
    }
    if (!toAnnounce.current) return;
    if (language && (engineStatus === 'idle' || engineStatus === 'loading')) return;
    toAnnounce.current = false;
    const count = issues.length;
    if (count === 0) {
      setStatusMessage(t('status.proofingNoIssues'));
    } else {
      setStatusMessage(
        tWith(count === 1 ? 'status.proofingIssueOne' : 'status.proofingIssueMany', {
          count: String(count),
        }),
      );
    }
  }, [open, engineStatus, issues, language, setStatusMessage, t, tWith]);

  const openPanel = useCallback(() => {
    setOpen(true);
  }, []);
  const closePanel = useCallback(() => setOpen(false), []);

  const setSetting = useCallback((setting: ProofLanguageSetting) => {
    setState((current) => ({ ...current, setting }));
  }, []);

  const ignore = useCallback((key: string) => {
    setState((current) => withIgnoredWord(current, key));
  }, []);

  const resetIgnored = useCallback(() => {
    setState((current) => ({ ...current, ignored: [] }));
  }, []);

  const resetAll = useCallback(() => {
    forgottenRef.current = true;
    setState({ ...DEFAULT_PROOFING_STATE });
    setOpen(false);
  }, []);

  const addWord = useCallback((word: string) => {
    setState((current) => ({
      ...current,
      dictionary: withDictionaryWord(current.dictionary, word),
    }));
  }, []);

  const removeWord = useCallback((word: string) => {
    setState((current) => ({
      ...current,
      dictionary: withoutDictionaryWord(current.dictionary, word),
    }));
  }, []);

  const importWords = useCallback(
    (raw: string): number => {
      const words = parseDictionary(raw);
      // Counted against the state in hand, not inside the updater: an updater
      // runs twice in development, and a counter in it would count twice.
      const known = new Set(state.dictionary);
      const added = words.filter((word) => !known.has(word)).length;
      setState((current) => {
        const merged = current.dictionary;
        const seen = new Set(merged);
        const fresh = words.filter((word) => !seen.has(word));
        if (fresh.length === 0) return current;
        return {
          ...current,
          dictionary: [...merged, ...fresh].slice(-MAX_DICTIONARY_WORDS),
        };
      });
      return added;
    },
    [state.dictionary],
  );

  const exportWords = useCallback(
    () => serializeDictionary(state.dictionary),
    [state.dictionary],
  );

  const applyFix = useCallback(
    (issue: ProofIssue) => {
      if (!editor) return;
      editor.commands.applyProofFix({
        from: issue.from,
        to: issue.to,
        replacement: issue.replacement,
      });
    },
    [editor],
  );

  return {
    state,
    language,
    issues,
    engineStatus,
    open,
    openPanel,
    closePanel,
    setSetting,
    ignore,
    resetIgnored,
    resetAll,
    addWord,
    removeWord,
    importWords,
    exportWords,
    applyFix,
  };
}
