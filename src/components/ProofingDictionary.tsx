/**
 * Schreibprüfung — the personal dictionary inside the proofing panel.
 *
 * The writer owns words that count as spelled correctly in every session.
 * The list lives in the browser alone; an export carries it to another
 * machine, an import merges the words of such a file back in.
 */
import React, { useRef, useState } from 'react';
import { downloadBlob } from '../core/sessionStore';
import { DICTIONARY_FILENAME, suggestCorrections } from '../core/proofing/dictionary';
import { useI18n } from '../i18n/context';
import type { ProofingController } from '../hooks/useProofing';

interface ProofingDictionaryProps {
  proofing: ProofingController;
}

export const ProofingDictionary: React.FC<ProofingDictionaryProps> = ({ proofing }) => {
  const { t, tWith } = useI18n();
  const [draft, setDraft] = useState('');
  const [brokenFile, setBrokenFile] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { state, addWord, removeWord, importWords, exportWords } = proofing;

  const submit = () => {
    if (!draft.trim()) return;
    addWord(draft);
    setDraft('');
  };

  // A word the list does not carry yet may still be a slip of a word it does;
  // the near words are named before the writer adds a second spelling.
  const draftWord = draft.trim().toLowerCase();
  const suggestions =
    !draftWord || state.dictionary.includes(draftWord)
      ? []
      : suggestCorrections(state.dictionary, draftWord);

  const onFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      importWords(await file.text());
      setBrokenFile(false);
    } catch {
      setBrokenFile(true);
    }
  };

  const exportFile = () => {
    downloadBlob(
      new Blob([exportWords()], { type: 'application/json' }),
      DICTIONARY_FILENAME,
    );
  };

  return (
    <section className="ow-dict" aria-label={t('proofing.dictionary')}>
      <div className="ow-dict-header">
        <span className="ow-dict-title">{t('proofing.dictionary')}</span>
        <span className="ow-dict-count">
          {state.dictionary.length === 1
            ? tWith('proofing.dictionaryOne', { count: String(state.dictionary.length) })
            : tWith('proofing.dictionaryMany', { count: String(state.dictionary.length) })}
        </span>
      </div>
      <p className="ow-dict-hint">{t('proofing.dictionaryHint')}</p>

      {state.dictionary.length > 0 ? (
        <ul className="ow-dict-chips">
          {state.dictionary.map((word) => (
            <li key={word} className="ow-dict-chip">
              {word}
              <button
                type="button"
                className="ow-dict-remove"
                onClick={() => removeWord(word)}
                aria-label={`${t('proofing.removeWord')}: ${word}`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="ow-dict-add">
        <input
          type="text"
          value={draft}
          placeholder={t('proofing.wordPlaceholder')}
          aria-label={t('proofing.wordPlaceholder')}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit();
          }}
        />
        <button type="button" className="ow-btn ow-btn-compact" onClick={submit}>
          {t('proofing.addWord')}
        </button>
      </div>

      {suggestions.length > 0 && (
        <div className="ow-dict-suggest" aria-live="polite">
          <span>{t('proofing.didYouMean')}</span>
          {suggestions.map((word) => (
            <button
              key={word}
              type="button"
              className="ow-dict-suggest-chip"
              onClick={() => setDraft(word)}
            >
              {word}
            </button>
          ))}
        </div>
      )}

      <div className="ow-dict-files">
        <button type="button" className="ow-btn ow-btn-compact" onClick={exportFile}>
          {t('proofing.exportWords')}
        </button>
        <button
          type="button"
          className="ow-btn ow-btn-compact"
          onClick={() => fileRef.current?.click()}
        >
          {t('proofing.importWords')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={onFile}
        />
      </div>
      {brokenFile && <p className="ow-dict-error">{t('proofing.importInvalid')}</p>}
    </section>
  );
};
