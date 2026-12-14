import React, { useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/react';
import { SpellCheck } from 'lucide-react';
import { useI18n } from '../i18n/context';
import type { ProofingController } from '../hooks/useProofing';
import { suggestionChips } from '../core/proofing/engine';
import type { ProofIssue, ProofIssueKind, ProofLanguageSetting } from '../core/proofing/types';
import type { TranslationKey } from '../i18n/types';
import { ToolbarPopover } from './ToolbarPopover';
import { ProofingDictionary } from './ProofingDictionary';

interface ProofingPanelProps {
  editor: Editor | null;
  proofing: ProofingController;
  disabled?: boolean;
}

const SETTINGS: ProofLanguageSetting[] = ['auto', 'en', 'de', 'off'];

function kindLabel(kind: ProofIssueKind, t: (key: TranslationKey) => string): string {
  if (kind === 'repeated') return t('proofing.kindRepeated');
  if (kind === 'phrase') return t('proofing.kindPhrase');
  if (kind === 'confusable') return t('proofing.kindConfusable');
  return t('proofing.kindMisspelling');
}

/**
 * The proofing panel of the formatting toolbar.
 *
 * The button opens the list of the findings; every finding can be replaced by
 * its correction or ignored. A finding of the dictionary tier also names its
 * near spellings as chips under the "Did you mean" caption. The language of
 * the check is chosen here, and the panel says which language the automatic
 * detection picked.
 */
export const ProofingPanel: React.FC<ProofingPanelProps> = ({ editor, proofing, disabled }) => {
  const { t, tWith } = useI18n();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { issues, open, openPanel, closePanel, setSetting, ignore, resetIgnored, applyFix } =
    proofing;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePanel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, closePanel]);

  // Every close returns the focus to the button that opened the panel —
  // Escape, the click outside and the toggle alike.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      return;
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      buttonRef.current?.focus();
    }
  }, [open]);

  // A chip replaces its finding, and with it the button that was focused —
  // the focus would fall out of the panel onto the body. The row of the
  // fixed finding is noted here; the render after the fix, the one without
  // that row, moves the focus to the finding that now stands in its place,
  // or to the language select when the list ran empty. The panel stays open,
  // so the close logic above stays out of it.
  const focusRow = useRef<number | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const row = focusRow.current;
    if (row === null) return;
    focusRow.current = null;
    const rows = listRef.current ? [...listRef.current.children] : [];
    const next = rows[Math.min(row, rows.length - 1)] as HTMLElement | undefined;
    const button = next?.querySelector('button');
    if (button instanceof HTMLButtonElement) button.focus();
    else selectRef.current?.focus();
  }, [issues]);

  if (!editor) return null;

  const jumpTo = (issue: ProofIssue) => {
    editor.chain().focus().setTextSelection({ from: issue.from, to: issue.to }).run();
  };

  const settingLabel = (setting: ProofLanguageSetting): string => {
    if (setting === 'en') return t('proofing.languageEn');
    if (setting === 'de') return t('proofing.languageDe');
    if (setting === 'off') return t('proofing.languageOff');
    return t('proofing.languageAuto');
  };

  return (
    <div className="ow-proofing">
      <button
        ref={buttonRef}
        type="button"
        className="ow-tool-btn ow-proofing-open"
        disabled={disabled}
        onClick={() => (open ? closePanel() : openPanel())}
        title={t('toolbar.proofing')}
        aria-label={t('toolbar.proofing')}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <SpellCheck size={14} />
        {issues.length > 0 && (
          <span className="ow-proofing-count" aria-hidden="true">
            {issues.length}
          </span>
        )}
      </button>

      <ToolbarPopover
        open={open}
        anchorRef={buttonRef}
        label={t('proofing.panelLabel')}
        align="right"
        width={340}
        className="ow-proofing-panel"
        onClose={closePanel}
      >
        <div className="ow-proofing-header">
          <span className="ow-proofing-title">{t('proofing.title')}</span>
          <span className="ow-proofing-subtitle">
            {issues.length === 1
              ? tWith('proofing.issueOne', { count: String(issues.length) })
              : tWith('proofing.issueMany', { count: String(issues.length) })}
          </span>
        </div>

        <label className="ow-proofing-language">
          <span>{t('proofing.language')}</span>
          <select
            ref={selectRef}
            value={proofing.state.setting}
            aria-label={t('proofing.language')}
            onChange={(event) => setSetting(event.target.value as ProofLanguageSetting)}
          >
            {SETTINGS.map((setting) => (
              <option key={setting} value={setting}>
                {settingLabel(setting)}
              </option>
            ))}
          </select>
        </label>

        {proofing.state.setting === 'auto' && proofing.language && (
          <p className="ow-proofing-detected">
            {tWith('proofing.detected', { language: settingLabel(proofing.language) })}
          </p>
        )}

        <p className="ow-proofing-hint">{t('proofing.browserHint')}</p>

        {proofing.engineStatus === 'none' && (
          <p className="ow-proofing-hint">{t('proofing.engineUnavailable')}</p>
        )}

        {!proofing.language ? (
          <p className="ow-proofing-empty">{t('proofing.emptyOff')}</p>
        ) : issues.length === 0 ? (
          <p className="ow-proofing-empty">{t('proofing.empty')}</p>
        ) : (
          <ul className="ow-proofing-list" ref={listRef}>
            {issues.map((issue, index) => {
              // Only the dictionary tier names spellings, and only the
              // spellings a click can write — every other finding takes the
              // Replace button of its own correction.
              const chips = suggestionChips(issue);
              return (
                <li
                  key={`${issue.kind}-${issue.from}-${issue.to}`}
                  className={`ow-proof is-${issue.kind}`}
                >
                  <button
                    type="button"
                    className="ow-proof-text"
                    onClick={() => jumpTo(issue)}
                    title={t('proofing.jumpToIssue')}
                  >
                    <span className="ow-proof-kind">{kindLabel(issue.kind, t)}</span>
                    <span className="ow-proof-excerpt">
                      {issue.text} → {issue.replacement}
                    </span>
                  </button>
                  <span className="ow-proof-actions">
                    {chips.length > 0 ? (
                      <span
                        className="ow-proof-suggestions"
                        role="group"
                        aria-label={t('proofing.didYouMean')}
                      >
                        {/* The group is named by its label; the caption is the
                            same words for the eye, so it stays out of the name
                            lest a screen reader reads it twice. */}
                        <span className="ow-proof-suggestions-caption" aria-hidden="true">
                          {t('proofing.didYouMean')}
                        </span>
                        {chips.map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            className="ow-btn ow-btn-compact"
                            onClick={() => {
                              focusRow.current = index;
                              applyFix({ ...issue, replacement: suggestion });
                            }}
                          >
                            {suggestion}
                          </button>
                        ))}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="ow-btn ow-btn-compact"
                        onClick={() => applyFix(issue)}
                        title={`${t('proofing.replace')} ${issue.replacement}`}
                      >
                        {t('proofing.replace')}
                      </button>
                    )}
                    <button
                      type="button"
                      className="ow-btn ow-btn-compact"
                      onClick={() => ignore(issue.key)}
                    >
                      {t('proofing.ignore')}
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {proofing.state.ignored.length > 0 && (
          <div className="ow-proofing-footer">
            <span className="ow-proofing-ignored">
              {tWith('proofing.ignoredCount', {
                count: String(proofing.state.ignored.length),
              })}
            </span>
            <button type="button" className="ow-btn ow-btn-compact" onClick={resetIgnored}>
              {t('proofing.resetIgnored')}
            </button>
          </div>
        )}

        <ProofingDictionary proofing={proofing} />
      </ToolbarPopover>
    </div>
  );
};
